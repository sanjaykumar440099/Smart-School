import { execFileSync } from "node:child_process";
execFileSync("py", [
  "-c",
  `import tomllib
with open('.codex/agents/production-deployer.toml','rb') as f:
 d=tomllib.load(f)
assert d['name']=='production-deployer' and d['developer_instructions'] and d['description']`,
]);
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
const proc = spawn("codex", ["app-server"], {
  stdio: ["pipe", "pipe", "ignore"],
});
const send = (method, params, id) =>
  proc.stdin.write(
    JSON.stringify({ jsonrpc: "2.0", method, params, id }) + "\n",
  );
const timer = setTimeout(() => {
  proc.kill();
  process.exitCode = 1;
}, 12000);
send(
  "initialize",
  { clientInfo: { name: "deployment_check", version: "1.0" } },
  1,
);
for await (const line of createInterface({ input: proc.stdout })) {
  const response = JSON.parse(line);
  if (response.id === 1) {
    send("initialized", {});
    send("config/read", { cwd: process.cwd() }, 2);
  }
  if (response.id === 2) {
    clearTimeout(timer);
    const found = JSON.stringify(response.result ?? {}).includes(
      "production-deployer",
    );
    console.log(
      "Codex config/read",
      response.result ? "ok" : "error",
      "role exposed:",
      found,
    );
    proc.kill();
    process.exitCode = response.result ? 0 : 1;
    break;
  }
}
