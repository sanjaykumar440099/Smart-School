import { randomBytes } from "node:crypto";
import { docker, assert, name } from "./lib.mjs";
import { database } from "./database.mjs";
import { setTimeout as sleep } from "node:timers/promises";
export async function sandbox(action) {
  const id = "erp-" + randomBytes(6).toString("hex");
  docker(["network", "create", "--internal", id]);
  const containers = [];
  function start(s, args) {
    const n = id + "-" + name(s);
    docker([
      "run",
      "-d",
      "--network",
      id,
      "--name",
      n,
      "--label",
      "erp.stage=" + id,
      ...args,
    ]);
    containers.push(n);
    return n;
  }
  function remove(n) {
    assert(
      containers.includes(n) &&
        docker(["inspect", "-f", '{{index .Config.Labels "erp.stage"}}', n]) ===
          id,
      "Unmanaged container",
    );
    docker(["rm", n]);
    containers.splice(containers.indexOf(n), 1);
  }
  async function pg(s) {
    const n = start(s, [
      "--tmpfs",
      "/var/lib/postgresql:rw",
      "-e",
      "POSTGRES_HOST_AUTH_METHOD=trust",
      "postgres:18.7-bookworm",
    ]);
    for (let i = 0; i < 50; i++) {
      try {
        docker(["exec", n, "pg_isready", "-h", "127.0.0.1"]);
        return database(n, "postgres", "postgres");
      } catch {
        await sleep(400);
      }
    }
    throw Error("Stage PostgreSQL failed");
  }
  try {
    return await action({ id, start, pg, remove });
  } finally {
    for (const n of containers.reverse()) {
      if (
        docker(["inspect", "-f", '{{index .Config.Labels "erp.stage"}}', n]) ===
        id
      )
        docker(["rm", "-f", "-v", n]);
    }
    docker(["network", "rm", id]);
  }
}
export function migrateArgs(db, kind) {
  assert(["school", "platform"].includes(kind), "Invalid database kind");
  return [
    "node",
    "node_modules/prisma/build/index.js",
    "migrate",
    "deploy",
    "--config",
    "prisma." + kind + ".config.ts",
  ];
}
export function stageMigrate(id, image, db, kind = "platform") {
  docker([
    "run",
    "--rm",
    "--network",
    id,
    "-e",
    kind.toUpperCase() +
      "_DATABASE_URL=postgresql://postgres@" +
      db.container +
      ":5432/" +
      db.db,
    image,
    ...migrateArgs(db, kind),
  ]);
}
export function testEnv(db) {
  return [
    "-e",
    "NODE_ENV=test",
    "-e",
    "SECRET_STORE_DRIVER=local",
    "-e",
    "MAIL_TRANSPORT=file",
    "-e",
    "DATABASE_SECRET_ENCRYPTION_KEY=" + randomBytes(32).toString("base64"),
    "-e",
    "JWT_ACCESS_SECRET=" + randomBytes(36).toString("hex"),
    "-e",
    "PLATFORM_DATABASE_URL=postgresql://postgres@" +
      db.container +
      ":5432/postgres",
  ];
}
export async function integration(image) {
  await sandbox(async ({ pg, id }) => {
    const db = await pg("db");
    docker([
      "run",
      "--rm",
      "--network",
      id,
      ...testEnv(db),
      image,
      "pnpm",
      "--filter",
      "@smart-school/api",
      "--filter",
      "@smart-school/worker",
      "run",
      "test:e2e",
    ]);
  });
}
