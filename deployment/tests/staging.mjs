import fs from "node:fs";
import path from "node:path";
import { sandbox, stageMigrate, testEnv, integration } from "../stage.mjs";
import { docker, name, save } from "../lib.mjs";
import { compare } from "../sync.mjs";
import { schema, migrations } from "../database.mjs";
import { setTimeout as pause } from "node:timers/promises";
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { artifact } from "../artifact.mjs";
const built = process.argv[2]
  ? null
  : await artifact({ INCLUDE_INDEX: "false" });
const tag = name(process.argv[2] ?? built.tag),
  image = tag + "-runtime";
const passed = [];
function ok(test) {
  passed.push(test);
  console.log("PASS", test);
}
if (!built) await integration(tag + "-compile");
ok("API and worker e2e");
await sandbox(async ({ id, start, pg, remove }) => {
  const a = await pg("source"),
    b = await pg("target");
  for (const db of [a, b]) stageMigrate(id, image, db);
  const school = await pg("tenant");
  stageMigrate(id, image, school, "school");
  assert.equal(
    school.inventory().history.length,
    migrations(".", "school").length,
  );
  const base = b.inventory();
  assert.equal(
    schema(a.inventory(), base, migrations(".", "platform")).drift,
    false,
  );
  const env = testEnv(b);
  const worker = start("worker", [
    ...env,
    "-w",
    "/app/apps/worker",
    image,
    "node",
    "dist/main.js",
  ]);
  const storage = start("storage", ["-v", "/uploads", image, "sleep", "600"]);
  docker([
    "exec",
    "-u",
    "0",
    storage,
    "touch",
    "/uploads/banner",
    "/uploads/document",
    "/uploads/photo",
  ]);
  const api = (s) =>
    start(s, [
      "--volumes-from",
      storage,
      ...env,
      "-w",
      "/app/apps/api",
      image,
      "node",
      "dist/main.js",
    ]);
  const check = (n) =>
    docker([
      "exec",
      n,
      "node",
      "-e",
      "fetch('http://localhost:3000/api/v1/health/ready').then(async r=>process.exit((await r.json()).status==='ready'?0:1))",
    ]);
  const old = api("old");
  for (let i = 0; i < 20; i++) {
    try {
      check(old);
      break;
    } catch {
      await pause(500);
    }
  }
  check(old);
  assert.equal(docker(["inspect", "-f", "{{.State.Running}}", worker]), "true");
  ok("initial empty PostgreSQL, Prisma platform + school, API and worker");
  docker(["exec", old, "touch", "/tmp/obsolete"]);
  const fresh = api("fresh");
  docker(["exec", fresh, "test", "!", "-e", "/tmp/obsolete"]);
  ok("fresh container");
  docker([
    "exec",
    fresh,
    "ls",
    "/uploads/banner",
    "/uploads/document",
    "/uploads/photo",
  ]);
  ok("persistent uploads");
  let baseline = {};
  const plan = () => compare(a, b, "PlatformModule", null, baseline, 2);
  const apply = (p) => {
    p.apply();
    baseline = p.next;
  };
  const insert = (db, k) =>
    db.sql(
      `INSERT INTO "PlatformModule" VALUES ('${k}','Original',true)`,
      true,
    );
  const change = (db, v) =>
    db.sql(
      `UPDATE "PlatformModule" SET "displayName"='${v}' WHERE code='stage'`,
      true,
    );
  apply(plan());
  insert(a, "stage");
  assert.equal(plan().summary.counts.insert, 1);
  apply(plan());
  ok("insert");
  change(a, "Updated");
  assert.equal(plan().summary.counts.update, 1);
  apply(plan());
  ok("update");
  const before = b.sql(
    "SELECT xmin FROM \"PlatformModule\" WHERE code='stage'",
  );
  apply(plan());
  apply(plan());
  assert.equal(
    b.sql("SELECT xmin FROM \"PlatformModule\" WHERE code='stage'"),
    before,
  );
  assert.equal(b.inventory().ddl, base.ddl);
  ok("unchanged and duplicate sync");
  insert(b, "only");
  assert.equal(plan().summary.counts.preserve, 1);
  apply(plan());
  ok("target only");
  change(a, "Local");
  change(b, "Remote");
  assert.throws(() => apply(plan()), /conflicts/);
  ok("conflict");
  const stagePath = fs.mkdtempSync(path.resolve("deployment/temporary/check-"));
  fs.cpSync(
    "deployment/temporary/" + tag + "/database/platform/prisma/migrations",
    stagePath,
    { recursive: true },
  );
  function pending(n, sql) {
    const dir = stagePath + "/2099123100000" + n + "_staging";
    fs.mkdirSync(dir);
    fs.writeFileSync(dir + "/migration.sql", sql);
    docker([
      "run",
      "--rm",
      "--network",
      id,
      "-v",
      stagePath + ":/app/database/platform/prisma/migrations:ro",
      ...env,
      image,
      "node",
      "node_modules/prisma/build/index.js",
      "migrate",
      "deploy",
      "--config",
      "prisma.platform.config.ts",
    ]);
    assert.equal(b.inventory().history.length, base.history.length + n);
  }
  pending(
    1,
    "CREATE TABLE stage_table (id int primary key); INSERT INTO stage_table VALUES (1);",
  );
  assert.notEqual(b.inventory().ddl, base.ddl);
  ok("new table detected");
  pending(2, "ALTER TABLE stage_table ADD COLUMN optional text;");
  assert.equal(b.sql("SELECT id FROM stage_table"), "1");
  ok("nullable column");
  const dump = spawnSync(
    "docker",
    ["exec", b.container, "pg_dump", "-Fc", "-U", "postgres", "postgres"],
    { maxBuffer: 32e6 },
  );
  assert.equal(dump.status, 0);
  const restored = await pg("restore");
  const cipher = [
    "exec",
    "-i",
    storage,
    "openssl",
    "enc",
    "-aes-256-cbc",
    "-pbkdf2",
    "-iter",
    "300000",
    "-pass",
    "file:/tmp/backup-key",
  ];
  docker([
    "exec",
    storage,
    "sh",
    "-c",
    "umask 077; openssl rand -hex 32 >/tmp/backup-key",
  ]);
  const encrypted = spawnSync("docker", cipher, {
    input: dump.stdout,
    maxBuffer: 32e6,
  });
  assert.equal(encrypted.status, 0);
  const clear = spawnSync("docker", [...cipher, "-d"], {
    input: encrypted.stdout,
    maxBuffer: 32e6,
  });
  assert.equal(clear.status, 0);
  assert.ok(dump.stdout.equals(clear.stdout));
  docker(
    [
      "exec",
      "-i",
      restored.container,
      "pg_restore",
      "-e",
      "-U",
      "postgres",
      "-d",
      "postgres",
    ],
    clear.stdout,
  );
  assert.deepEqual(restored.inventory(), {
    ...b.inventory(),
    cluster: restored.inventory().cluster,
  });
  ok("database restore");
  check(fresh);
  const proxy = start("nginx", ["nginx:stable-alpine"]);
  const route = async (dest) => {
    const cfg =
      "server { listen 8888; location / { proxy_pass http://" +
      dest +
      ":3000; add_header X-Slot " +
      dest +
      "; } }";
    docker(
      [
        "exec",
        "-i",
        proxy,
        "sh",
        "-ec",
        "cat >/tmp/next; mv /tmp/next /etc/nginx/conf.d/default.conf; nginx -t; nginx -s reload",
      ],
      cfg,
    );
    await pause(700);
  };
  const routed = (dest) =>
    assert.match(
      docker([
        "exec",
        proxy,
        "curl",
        "-fsi",
        "http://127.0.0.1:8888/api/v1/health/ready",
      ]),
      new RegExp("X-Slot: " + dest, "i"),
    );
  await route(old);
  routed(old);
  await route(fresh);
  routed(fresh);
  ok("Nginx traffic switch");
  docker(["exec", storage, "mkdir", "/tmp/lock"]);
  assert.throws(() => docker(["exec", storage, "mkdir", "/tmp/lock"]));
  ok("exclusive lock");
  const broken = start("broken", [image, "node", "-e", "process.exit(1)"]);
  assert.equal(docker(["wait", broken]), "1");
  check(old);
  ok("failure isolation");
  try {
    await route(broken);
    routed(broken);
    assert.fail("Broken target unexpectedly served traffic");
  } catch {
    await route(old);
    routed(old);
  }
  docker(["stop", "-t", "2", fresh]);
  check(old);
  ok("Nginx rollback");
  remove(fresh);
  assert.throws(() => remove("unmanaged"));
  routed(old);
  docker(["exec", old, "ls", "/uploads/banner"]);
  ok("managed staging cleanup");
  assert.throws(() => start("old", [image, "true"]));
  ok("concurrent name exclusion");
});
save("deployment/reports/staging.json", {
  tag,
  passed,
  time: new Date(),
  checksum: built?.checksum,
  image: docker(["image", "inspect", "-f", "{{.Id}}", image]),
});
