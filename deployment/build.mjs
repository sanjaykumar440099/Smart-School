import { execFileSync as run } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { resolve } from "node:path";
export const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (...args) => run("git", args, { encoding: "utf8" }).trim();
export function snapshot(index = false) {
  const revision = git("rev-parse", "HEAD");
  const tree = index ? git("write-tree") : revision;
  const roots = [
    "apps/api",
    "apps/worker",
    "packages/database-clients",
    "packages/reporting",
    "packages/secret-store",
    "database",
    "prisma.platform.config.ts",
    "prisma.school.config.ts",
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    ".dockerignore",
    "docker-compose.prod.yml",
  ];
  const files = {};
  for (const line of git("ls-tree", "-r", tree, "--", ...roots).split("\n")) {
    const [meta, name] = line.split("\t");
    if (
      !/^100(644|755) blob /.test(meta) ||
      !/^[-\w./]+$/.test(name) ||
      /(^|\/)(\.env|\.local|node_modules|dist|coverage|uploads|backups)|\.(key|pem|dump|bak|p12|zip)$/i.test(
        name,
      )
    )
      throw Error("Unexpected build input");
    if (
      !/\.(ts|json|mjs|yaml|toml|prisma|yml)$|\/migrations\/\w+\/migration.sql$|^\.dockerignore$/.test(
        name,
      )
    )
      continue;
    files[name] = meta;
  }
  files.Dockerfile = hash(fs.readFileSync("deployment/Dockerfile"));
  return { revision, tree, files };
}
export function build(source, tag) {
  const folder = resolve("deployment/temporary", tag);
  fs.mkdirSync(resolve("deployment/temporary"), { recursive: true });
  fs.mkdirSync(folder);
  const archive = folder + ".tar";
  run("git", [
    "archive",
    "-o",
    archive,
    source.tree,
    "--",
    ...Object.keys(source.files).filter((f) => f !== "Dockerfile"),
  ]);
  run("tar", ["-xf", archive, "-C", folder]);
  fs.renameSync(folder + "/.dockerignore", folder + "/ignore.rules");
  fs.copyFileSync("deployment/Dockerfile", folder + "/Dockerfile");
  if (hash(fs.readFileSync(folder + "/Dockerfile")) !== source.files.Dockerfile)
    throw Error("Recipe changed");
  for (const target of ["compile", "runtime"]) {
    run(
      "docker",
      [
        "build",
        "--progress=plain",
        "--target",
        target,
        "-t",
        tag + "-" + target,
        folder,
      ],
      { stdio: "inherit" },
    );
  }
}
