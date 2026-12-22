import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { parseEnv } from "node:util";
export function assert(ok, message) {
  if (!ok) throw new Error(message);
}
export const json = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
export function save(p, x) {
  fs.mkdirSync(p.slice(0, p.lastIndexOf("/")), {
    recursive: true,
    mode: 0o700,
  });
  fs.writeFileSync(
    p + ".tmp",
    typeof x === "string" ? x : JSON.stringify(x, null, 2),
    { mode: 0o600 },
  );
  fs.renameSync(p + ".tmp", p);
}
export const name = (x) => {
  assert(
    /^[a-zA-Z0-9_][a-zA-Z0-9_-]{0,99}$/.test(x ?? ""),
    "Invalid identifier",
  );
  return x;
};
export const quote = (x) => "'" + String(x).replaceAll("'", "'\\''") + "'";
export function command(bin, args, input, output) {
  const res = spawnSync(bin, args, {
    input: typeof input === "number" ? undefined : input,
    stdio: [
      typeof input === "number" ? input : "pipe",
      output ?? "pipe",
      "pipe",
    ],
    timeout: 1800000,
    maxBuffer: 128 * 1024 * 1024,
  });
  assert(
    res.status === 0,
    bin +
      " failed (" +
      (res.error?.code ?? res.status) +
      "). Check connectivity, authorization and server diagnostics.",
  );
  return res.stdout?.toString("utf8").trim() ?? "";
}
export const docker = (args, input) => command("docker", args, input);
export function config() {
  const file = "deployment/config/deployment.env";
  assert(fs.existsSync(file), "Run pnpm deploy:init and complete " + file);
  const c = parseEnv(fs.readFileSync(file, "utf8"));
  const missing = Object.keys(
    parseEnv(
      fs.readFileSync("deployment/config/deployment.example.env", "utf8"),
    ),
  ).filter((k) => k !== "SMOKE_DIRECTORY" && !c[k]);
  assert(!missing.length, "Missing " + missing.join(", "));
  assert(
    c.DEPLOY_ENV === "production" &&
      /^https:\/\/[\w.-]+(:\d+)?$/.test(c.PROD_API_URL),
    "Require production HTTPS origin",
  );
  for (const k of [
    "PROD_APP_ROOT",
    "PROD_BACKUP_PATH",
    "PROD_NGINX_INCLUDE",
    "BACKUP_KEY_FILE",
    "SMOKE_DIRECTORY",
  ]) {
    if (c[k])
      assert(
        /^\/[\w-]+(\/[\w.-]+)+$/.test(c[k]) &&
          !c[k].split("/").some((v) => [".", ".."].includes(v)),
        "Invalid " + k,
      );
  }
  for (const k of [
    "PROD_SERVER_PORT",
    "MIN_FREE_MB",
    "HEALTH_CHECK_RETRIES",
    "HEALTH_CHECK_INTERVAL_SECONDS",
    "SYNC_BATCH_SIZE",
    "DATABASE_BACKUP_RETENTION_DAYS",
    "KEEP_COMPRESSED_RELEASE_BACKUPS",
  ])
    assert(/^[1-9]\d{0,5}$/.test(c[k]), "Invalid " + k);
  assert(/^[a-z_][a-z0-9_-]*$/.test(c.PROD_SERVER_USER), "Invalid SSH account");
  assert(
    /^[\da-f]{32}$/.test(c.PROD_MACHINE_ID) &&
      /^[a-z0-9][\w.-]+$/i.test(c.PROD_SERVER_HOST),
    "Invalid machine or host",
  );
  for (const k of ["PROD_SSH_KEY_PATH", "PROD_KNOWN_HOSTS_PATH"])
    assert(fs.statSync(c[k]).isFile(), "Missing " + k);
  assert(
    !c.PROD_BACKUP_PATH.startsWith(c.PROD_APP_ROOT + "/") &&
      c.PROD_BACKUP_PATH !== c.PROD_APP_ROOT,
    "Keep backups separate",
  );
  c.tenants = JSON.parse(c.TENANTS);
  assert(Array.isArray(c.tenants), "Invalid TENANTS");
  for (const key of ["local", "remote", "id"])
    assert(
      new Set(c.tenants.map((t) => t[key])).size === c.tenants.length,
      "Duplicate tenant mapping",
    );
  for (const t of c.tenants) {
    name(t.local);
    name(t.remote);
    assert(/^[a-f0-9-]{36}$/.test(t.id), "Invalid tenant");
  }
  return c;
}
export function sshArgs(c) {
  return [
    "-T",
    "-o",
    "BatchMode=yes",
    "-o",
    "StrictHostKeyChecking=yes",
    "-o",
    "UpdateHostKeys=no",
    "-o",
    "IdentitiesOnly=yes",
    "-o",
    "ConnectTimeout=10",
    "-o",
    'UserKnownHostsFile="' +
      c.PROD_KNOWN_HOSTS_PATH.replaceAll("\\", "/") +
      '"',
    "-i",
    c.PROD_SSH_KEY_PATH,
    "-p",
    c.PROD_SERVER_PORT,
    name(c.PROD_SERVER_USER) + "@" + c.PROD_SERVER_HOST,
  ];
}
export function remote(c, script, input) {
  const code = `set -euo pipefail
umask 077
test "$(cat /etc/machine-id)" = ${c.PROD_MACHINE_ID}
cd ${c.PROD_APP_ROOT}
test "$(pwd -P)" = ${c.PROD_APP_ROOT}
${script}`;
  return command("ssh", [...sshArgs(c), "bash -c " + quote(code)], input);
}
