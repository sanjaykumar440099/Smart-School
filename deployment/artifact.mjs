import { createHash } from "node:crypto";
import fs from "node:fs";
import { createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";
import { build, hash, snapshot } from "./build.mjs";
import { integration } from "./stage.mjs";
import { assert, docker, remote, name, json, command } from "./lib.mjs";
export const digest = (x) => hash(JSON.stringify(x));
async function checksum(file) {
  const h = createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest("hex");
}
export async function artifact(c, approved) {
  const source = snapshot(c.INCLUDE_INDEX === "true");
  if(!approved&&process.env.DEPLOY_STAGED_TAG){
    const staged=json('deployment/reports/staging.json');
    const tag=name(process.env.DEPLOY_STAGED_TAG);
    assert(staged.tag===tag && staged.checksum && staged.image && source.tree===source.revision,'Expected a verified staging build from HEAD');
    const folder='deployment/temporary/'+tag;
    const fd=fs.openSync(folder+'.tar','r');
    try{assert(command('git',['get-tar-commit-id'],fd)===source.revision,'Staged source is stale')}finally{fs.closeSync(fd)}
    assert(hash(fs.readFileSync(folder+'/Dockerfile'))===source.files.Dockerfile,'Build recipe changed');
    approved={source,tag,image:staged.image,checksum:staged.checksum};
  }
  if (approved)
    assert(
      digest(source) === digest(approved.source),
      "Revision or build manifest changed",
    );
  const tag = name(
    approved?.tag ?? "erp-" + Date.now() + "-" + source.revision.slice(0, 10),
  );
  const file = "deployment/temporary/" + tag + ".tar.gz";
  if (!approved) {
    build(source, tag);
    await integration(tag + "-compile");
    docker(["save", "-o", file + ".raw", tag + "-runtime"]);
    await pipeline(
      fs.createReadStream(file + ".raw"),
      createGzip({ level: 3 }),
      fs.createWriteStream(file, { flags: "wx" }),
    );
    fs.unlinkSync(file + ".raw");
  }
  const image = docker(["image", "inspect", "-f", "{{.Id}}", tag + "-runtime"]);
  const result = { source, tag, image, checksum: await checksum(file) };
  if (approved)
    assert(
      digest(result) === digest(approved),
      "Artifact differs from approval",
    );
  return result;
}
export function upload(c, a, rid) {
  const fd = fs.openSync("deployment/temporary/" + a.tag + ".tar.gz", "r");
  try {
    remote(
      c,
      `dir=deployment-state/${rid}
mkdir "$dir"
trap 'unlink "$dir/image.gz"' EXIT
cat > "$dir/image.gz"
echo '${a.checksum}  deployment-state/${rid}/image.gz' | sha256sum -c -
tar -tzf "$dir/image.gz" | awk '/^\\// || /(^|\\/)\\.\\.(\\/|$)/ {bad=1} END {exit bad}'
docker image load -i "$dir/image.gz" >/dev/null
test "$(docker image inspect -f '{{.Id}}' ${a.tag}-runtime)" = '${a.image}'
docker image tag ${a.tag}-runtime erp-${rid}
docker image rm ${a.tag}-runtime >/dev/null`,
      fd,
    );
  } finally {
    fs.closeSync(fd);
  }
}
export function fileDiff(old, files) {
  return {
    added: Object.keys(files).filter((k) => !old[k]),
    modified: Object.keys(files).filter((k) => old[k] && old[k] !== files[k]),
    obsolete: Object.keys(old).filter((k) => !files[k]),
  };
}
