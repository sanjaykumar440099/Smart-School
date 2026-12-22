import fs from "node:fs";
import os from "node:os";
import { hash } from "./build.mjs";
import {
  assert,
  command,
  config,
  json,
  name,
  quote,
  remote,
  save,
} from "./lib.mjs";
import { connections, inspect } from "./plan.mjs";
import { artifact, digest, fileDiff, upload } from "./artifact.mjs";

const action = process.argv[2],
  start = Date.now(),
  rid = start + "-" + command("git", ["rev-parse", "--short=10", "HEAD"]);
const reports = "deployment/reports/",
  preview = reports + "deployment-preview.json",
  history = reports + "deployment-history.json";
const result = {
  id: rid,
  date: new Date().toISOString(),
  operator: os.userInfo().username,
  action,
  strategy: "Atomic Docker",
  status: "FAILED",
};
function report(key, record) {
  const md =
    "# School ERP — " +
    key.replaceAll("-", " ") +
    "\n\n" +
    Object.entries(record)
      .map(
        ([k, v]) =>
          "## " + k + "\n\n~~~json\n" + JSON.stringify(v, null, 2) + "\n~~~",
      )
      .join("\n\n");
  for (const prefix of [reports, reports + rid + "/"]) {
    save(prefix + key + ".json", record);
    save(prefix + key + ".md", md);
  }
}
function script(c) {
  return (
    Object.entries({
      rid,
      checks: json("deployment/config/health-checks.json").map(name).join(" "),
      origin: c.PROD_API_URL,
      include: c.PROD_NGINX_INCLUDE,
      backup: c.PROD_BACKUP_PATH,
      key: c.BACKUP_KEY_FILE,
      db: name(c.PROD_DB_CONTAINER),
      dbuser: name(c.PROD_DB_USER),
      space: c.MIN_FREE_MB,
      smokes: c.SMOKE_DIRECTORY ?? "",
      tries: c.HEALTH_CHECK_RETRIES,
      delay: c.HEALTH_CHECK_INTERVAL_SECONDS,
    })
      .map(([k, v]) => k + "=" + quote(v))
      .join("\n") +
    "\n" +
    fs.readFileSync("deployment/server.sh", "utf8") +
    "\n"
  );
}
function migrationWorker(c,pair,image){
 const mode=image?'apply':'inspect';
 const cmd=image?
  `docker compose -f docker-compose.prod.yml -f deployment-state/${rid}/migration.yaml run --no-deps --rm --pull never -T --entrypoint node worker`:
  'if test -f deployment-state/current; then read -r api worker port < deployment-state/current; else worker=$(docker compose -f docker-compose.prod.yml ps -q worker); fi; docker exec -i "$worker" node';
 const args=[mode,pair.dst.db,pair.id??''].map(quote).join(' ');
 const output=remote(c,cmd+' --input-type=module - '+args,fs.readFileSync('deployment/worker-migration.mjs','utf8'));
 assert(output.endsWith('verified '+pair.kind),'Migration access verification failed');
}
const activateNeeded = (target) =>
  ["production", "initial", "backend", "rollback"].includes(target);
async function run() {
  if (action === "init") {
    const path = "deployment/config/deployment.env";
    if (!fs.existsSync(path))
      fs.copyFileSync(
        "deployment/config/deployment.example.env",
        path,
        fs.constants.COPYFILE_EXCL,
      );
    console.log("Fill in " + path + " and run pnpm deploy:check");
    return;
  }
  if (action === "history") {
    console.log(fs.existsSync(history) ? json(history) : []);
    return;
  }
  const c = config(),
    shell = script(c);
  const invoke = (s, input) => remote(c, shell + s, input);
  const current = invoke("preflight");
  result.preflight = "verified";
  result.current = current.split("\n")[0];
  result.host = c.PROD_SERVER_HOST;
  const pairs = connections(c);
  if (["status", "check", "verify"].includes(action)) {
    result.databases = pairs.map(({ dst, src }) => {
      const db = dst.inventory();
      if (action === "check")
        assert(db.cluster !== src.inventory().cluster, "Same database cluster");
      return {
        name: dst.db,
        migrations: db.history.length,
        unfinished: db.history.filter((f) => !f.ok).length,
        ddl: db.ddl,
      };
    });
    if (action === "verify") {
      invoke("vault_ready");
      assert(
        result.databases.every((db) => db.unfinished === 0),
        "Unfinished migrations",
      );
      invoke("smoke");
      result.smoke = "passed";
    }
    console.log(result.current, result.databases);
    return;
  }
  const target =
    action === "preview" ? process.env.DEPLOY_ACTION || "production" : action;
  assert(
    [
      "production",
      "initial",
      "backend",
      "schema",
      "data",
      "backup",
      "cleanup",
      "rollback",
    ].includes(target),
    "Invalid action",
  );
  const writing = action !== "preview";
  const approved = writing ? json(preview) : null;
  if (writing) {
    assert(
      c.DRY_RUN === "false" &&
        process.env.DEPLOY_APPROVAL === digest(approved) &&
        approved.target === target,
      "Dry run enabled or approval mismatch",
    );
    assert(!approved.blocked.length, "Resolve plan blockers first");
    invoke('mkdir "$state/lock"; echo "$rid" > "$state/lock/owner"');
  }
  try {
    const a = await artifact(c, approved?.artifact);
    const { plans, tasks, blocked } = await inspect(c, pairs, a, target);
    if(activateNeeded(target)||["schema","data"].includes(target)){
      try{invoke("smoke")}catch{blocked.push("Production smoke check failed")}
      try{invoke("vault_ready");for(const pair of pairs) migrationWorker(c,pair,false)}
      catch{blocked.push("OpenBao unavailable or migration access unverified")}
    }
    const prior = invoke(
      'if test -f "$state/files.json"; then cat "$state/files.json"; fi',
    );
    const files = prior
      ? fileDiff(JSON.parse(prior), a.source.files)
      : { unmanaged: true, inputs: Object.keys(a.source.files) };
    const { DRY_RUN, ...safe } = c;
    const implementation = fs
      .readdirSync("deployment")
      .filter((n) => n.endsWith(".mjs"))
      .sort()
      .map((n) => hash(fs.readFileSync("deployment/" + n)));
    const plan = {
      target,
      implementation,
      protected: json("deployment/config/protected-paths.json"),
      checks: json("deployment/config/health-checks.json"),
      host: c.PROD_SERVER_HOST,
      current,
      configuration: digest(safe),
      recipe: hash(fs.readFileSync("deployment/server.sh")),
      policy: digest(json("deployment/config/table-sync-policy.json")),
      files,
      artifact: a,
      plans,
      blocked,
    };
    const approval = digest(plan);
    Object.assign(result, {
      approval,
      source: a.source.revision,
      checksum: a.checksum,
      build: "verified",
      blocked,
    });
    report(
      "schema-diff",
      Object.fromEntries(plans.map((p) => [p.database, p.diff])),
    );
    report(
      "data-sync-summary",
      Object.fromEntries(plans.map((p) => [p.database, p.sync])),
    );
    if (!writing) {
      report("deployment-preview", plan);
      console.log(
        "Review",
        preview,
        "Approval digest",
        approval,
        "Blockers",
        blocked,
      );
      return;
    }
    assert(
      digest(approved) === approval && current === invoke("preflight"),
      "Plan changed. Preview again.",
    );
    if (target === "cleanup") {
      result.cleanup = invoke("cleanup");
      return;
    }
    if (activateNeeded(target) || ["schema", "data"].includes(target))
      invoke("smoke");
    invoke("backups " + pairs.map((p) => p.dst.db).join(" "));
    result.backup = "verified";
    invoke('cat > "$backup/$rid/plan.json"', JSON.stringify(plan));
    if (target === "backup") return;
    if (target === "rollback") {
      invoke("restore_image");
      result.rollback = "verified";
      result.previous = result.current;
      result.current = invoke("preflight").split("\n")[0];
      report("rollback-report", { ...result, status: "SUCCESS" });
      return;
    }
    const activate = ["production", "initial", "backend"].includes(target);
    if (activate || target === "schema") {
      upload(c, a, rid);
      result.upload = "verified";
    }
    if(plans.some(p=>p.diff.pending.length))invoke('printf "services:\n  worker:\n    image: erp-%s\n" "$rid" > "$state/$rid/migration.yaml"');
    result.applied = [];
    for (const [i, p] of plans.entries()) {
      if (p.diff.pending.length) {
        assert(activate || target === "schema", "Cannot apply schema");
        migrationWorker(c,pairs[i],true);
        const after = pairs[i].dst.inventory();
        assert(
          after.ddl === p.diff.source &&
            after.history.every((m) => m.ok) && p.diff.pending.every(f=>after.history.some(m=>m.name===f.name && f.variants.includes(m.checksum))) &&
            after.history.length === p.diff.requiredHistory,
          "Migration verification failed",
        );
        result.applied.push([p.database, p.diff.pending.map((f) => f.name)]);
      }
    }
    for (const task of tasks) task();
    result.sync = tasks.length ? plans.map((p) => [p.database, p.sync]) : [];
    if (activate) {
      try {
        invoke("launch erp-" + rid);
      } catch (e) {
        const state = invoke('cat "$state/$rid.result" 2>/dev/null || true');
        if (state === "rolled-back") {
          result.status = "ROLLED BACK";
          result.rollback = "verified";
        }
        if (state === "healthy") result.status = "PARTIAL";
        report("rollback-report", result);
        throw e;
      }
      result.activation = "verified";
      result.previous = result.current;
      result.current = invoke("preflight").split("\n")[0];
      result.smoke = "passed";
      invoke(
        'cat > "$state/files.new"; mv -T "$state/files.new" "$state/files.json"',
        JSON.stringify(a.source.files),
      );
      try {
        result.cleanup = invoke("cleanup") || "No eligible releases";
      } catch {
        result.status = "PARTIAL";
        result.cleanup = "Failed, active release preserved";
        process.exitCode = 2;
      }
    } else invoke("preflight >/dev/null; smoke");
  } finally {
    if (writing)
      invoke(
        'test "$(cat "$state/lock/owner")" = "$rid"; unlink "$state/lock/owner"; rmdir "$state/lock"',
      );
  }
}
try {
  await run();
  if (result.status === "FAILED") result.status = "SUCCESS";
} catch (e) {
  result.error = e.message.startsWith("Command failed")
    ? "Build failed. Inspect local build output."
    : e.message.split("\n")[0].slice(0, 300);
  console.error(result.error);
  process.exitCode = 1;
} finally {
  result.durationMs = Date.now() - start;
  if (!["history", "init"].includes(action)) {
    report("deployment-result", result);
    save(history, [...(fs.existsSync(history) ? json(history) : []), result]);
  }
}
