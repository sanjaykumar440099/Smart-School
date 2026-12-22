import test from "node:test";
import assert from "node:assert/strict";
import { classify, compare } from "../sync.mjs";
import { schema } from "../database.mjs";
import { json, name } from "../lib.mjs";
import fs from "node:fs";
import { snapshot } from "../build.mjs";

test("baseline comparisons preserve remote changes and deletions", () => {
  assert.equal(classify("x", "x", "y"), "preserve");
  assert.equal(classify("x", "y", "x"), "update");
  assert.equal(classify("x", "y", "z"), "conflict");
  assert.equal(classify(undefined, "a", "b"), "conflict");
  assert.equal(classify("a", "a", undefined), "conflict");
  assert.equal(classify("b", undefined, "a"), "preserve");
});
test("sensitive, unknown and cross-tenant table requests fail closed", () => {
  for (const table of [
    "PlatformUser",
    "Subject",
    "SubscriptionPlan",
    "Unknown",
  ]) {
    assert.throws(() => compare({}, {}, table, null, {}, 5), /adapter/);
  }
  assert.throws(
    () => compare({}, {}, "PlatformModule", "tenant", {}, 5),
    /adapter/,
  );
  assert.throws(() => name("../production"));
});
test("all Prisma models have explicit categories", () => {
  const policy = json("deployment/config/table-sync-policy.json");
  for (const kind of ["school", "platform"]) {
    const schema = fs.readFileSync(
      "database/" + kind + "/prisma/schema.prisma",
      "utf8",
    );
    for (const [, table] of schema.matchAll(/^model (\w+)/gm))
      assert.match(policy[kind][table].category, /^[A-D]$/);
  }
});
test("artifact excludes local credentials and unrelated files", () => {
  const files = Object.keys(snapshot().files);
  assert.ok(files.includes("apps/api/src/main.ts"));
  assert.ok(
    !files.some((f) =>
      /deployment.prod|\.env|apps\/web|node_modules|\.local-|\.pem/.test(f),
    ),
  );
});
test("cluster identity, migration checksum and drift checks", () => {
  const local = {
    cluster: "s",
    counts: {},
    history: [],
    columns: [],
    ddl: "v1",
  };
  const target = { ...local, cluster: "t", ddl: "v2" };
  assert.throws(() => schema(local, local, []), /cluster/);
  assert.ok(schema(local, target, []).drift);
  assert.throws(
    () => schema(local, { ...target, history: [{ name: "unrecognized" }] }, []),
    /migration/,
  );
});
test("SQL strings escape apostrophes, batches verify after writes", () => {
  const row = { code: "abc", name: "Children's Literature", id: "a" };
  const src = { read: () => [row], sql: () => "1" };
  let written = false;
  const dst = {
    read: () => (written ? [row] : []),
    sql: (sql, write) => {
      if (write) {
        assert.ok(sql.includes("Children''s Literature"));
        written = true;
      }
      return written ? "1" : "0";
    },
  };
  compare(src, dst, "Subject", "a", {}, 2).apply();
  assert.ok(written);
});
