import { database, migrations, schema } from "./database.mjs";
import { compare } from "./sync.mjs";
import { assert, name, json, remote, docker } from "./lib.mjs";
import { hash } from "./build.mjs";
import { sandbox } from "./stage.mjs";
import fs from "node:fs";
import path from "node:path";

export function connections(c) {
  const pair = (local, prod, id) => ({
    id,
    kind: id ? "school" : "platform",
    src: database(c.LOCAL_DB_CONTAINER, c.LOCAL_DB_USER, local),
    dst: database(c.PROD_DB_CONTAINER, c.PROD_DB_USER, prod, c),
  });
  const platform = pair(c.LOCAL_DB_NAME, c.PROD_DB_NAME);
  const registered =
    platform.dst.sql("SELECT to_regclass('public.\"School\"') IS NOT NULL") ===
    "t"
      ? platform.dst.read('SELECT id,"databaseName" AS db FROM "School"')
      : [];
  for (const row of registered)
    assert(
      c.tenants.some((t) => t.id === row.id && t.remote === row.db),
      "Unmapped production school database",
    );
  assert(registered.length === c.tenants.length, "Tenant mapping mismatch");
  for (const t of c.tenants) {
    assert(
      platform.src.sql(
        `SELECT "databaseName" FROM "School" WHERE id='${t.id}'`,
      ) === t.local,
      "Local school mismatch",
    );
  }
  return [platform, ...c.tenants.map((t) => pair(t.local, t.remote, t.id))];
}

export async function replay(root, tag, kind, files, n) {
  return sandbox(async ({ pg, id }) => {
    const pgdb = await pg("shadow");
    if (n) {
      const dest = fs.mkdtempSync(path.resolve("deployment/temporary/replay-"));
      const dir = root + "/database/" + kind + "/prisma/migrations";
      fs.copyFileSync(
        dir + "/migration_lock.toml",
        dest + "/migration_lock.toml",
      );
      for (const f of files.slice(0, n))
        fs.cpSync(dir + "/" + f.name, dest + "/" + f.name, { recursive: true });
      docker([
        "run",
        "--rm",
        "--network",
        id,
        "-v",
        dest + ":/app/database/" + kind + "/prisma/migrations:ro",
        "-e",
        kind.toUpperCase() +
          "_DATABASE_URL=postgresql://postgres@" +
          pgdb.container +
          ":5432/postgres",
        tag,
        "node",
        "node_modules/prisma/build/index.js",
        "migrate",
        "deploy",
        "--config",
        "prisma." + kind + ".config.ts",
      ]);
    }
    return pgdb.inventory();
  });
}

export async function inspect(c, pairs, artifact, action) {
  const policy = json("deployment/config/table-sync-policy.json");
  const plans = [],
    tasks = [],
    blocked = [],
    expected = new Map();
  const root = "deployment/temporary/" + artifact.tag;
  for (const { id, kind, src, dst } of pairs) {
    const a = src.inventory(),
      b = dst.inventory();
    if (id)
      for (const db of [src, dst])
        assert(
          db.sql('SELECT "schoolId" FROM "SchoolDatabaseMetadata"') === id,
          "School metadata mismatch",
        );
    const files = migrations(root, kind);
    // Use the artifact's clean replay for DDL. Local data is never a schema authority.
    assert(a.cluster!==b.cluster,'Same source and target cluster');
    const syncEnabled=Object.values(policy[kind]).some(r=>r.enabled&&(!id||r.tenants?.includes(id)));
    const localIssues=a.history.filter((r,i)=>!r.ok||files[i]?.name!==r.name||!files[i].variants.includes(r.checksum)).map(r=>r.name);
    const localGap=files.length-a.history.length;
    if(syncEnabled&&(localIssues.length||localGap))blocked.push('Reconcile local migration history before data transfer '+src.db);
    for (const inv of [a, b, {history:files}]) {
      const k = kind + inv.history.length;
      if (!expected.has(k))
        expected.set(
          k,
          await replay(
            root,
            artifact.tag + "-runtime",
            kind,
            files,
            inv.history.length,
          ),
        );
    }
    const reference=expected.get(kind+files.length);
    const diff=schema(reference,b,files);
    diff.requiredHistory=files.length;
    diff.productionHistory=b.history.length;
    diff.local={checksumDifferences:localIssues,pending:localGap,catalogMatches:expected.get(kind+a.history.length).ddl===a.ddl};
    if(!diff.local.catalogMatches || b.ddl!==expected.get(kind+b.history.length).ddl)diff.drift=true;
    if (diff.drift) blocked.push("Schema drift " + dst.db);
    if (diff.pending.some((f) => f.risky))
      blocked.push("Separate reviewed migration required " + dst.db);
    if (diff.pending.length && ["backend", "data"].includes(action))
      blocked.push("Pending schema " + dst.db);
    const tables = [],
      sync = [];
    for (const table of [
      ...new Set([...Object.keys(a.counts), ...Object.keys(b.counts)]),
    ].sort()) {
      const rule =
        table === "_prisma_migrations"
          ? { category: "history" }
          : Object.hasOwn(policy[kind], table)
            ? policy[kind][table]
            : undefined;
      if (!rule) blocked.push("Unclassified " + table);
      const enabled =
        rule?.enabled === true && (!id || rule.tenants?.includes(id));
      tables.push({
        table,
        category: rule?.category ?? "unknown",
        enabled,
        source: a.counts[table],
        target: b.counts[table],
      });
      if (!enabled) continue;
      assert(["A", "B"].includes(rule.category), "Sensitive table blocked");
      const baseFile =
        "deployment-state/" + name(dst.db) + "-" + name(table) + ".baseline";
      const base = JSON.parse(
        remote(
          c,
          `if test -f ${baseFile}; then cat ${baseFile}; else echo '{}'; fi`,
        ),
      );
      const data = compare(
        src,
        dst,
        table,
        id,
        base,
        Number(c.SYNC_BATCH_SIZE),
        table in b.counts,
      );
      if (data.summary.counts.conflict)
        blocked.push("Conflict " + dst.db + "." + table);
      sync.push(data.summary);
      if (["production", "initial", "data"].includes(action))
        tasks.push(() => {
          data.apply();
          if (hash(JSON.stringify(base)) !== hash(JSON.stringify(data.next)))
            remote(
              c,
              `cat > ${baseFile}.new && mv -T ${baseFile}.new ${baseFile}`,
              JSON.stringify(data.next),
            );
        });
    }
    if (
      action === "initial" &&
      tables.some((t) => t.category !== "history" && Number(t.target) > 0)
    )
      blocked.push("Nonempty target requires merge " + dst.db);
    plans.push({
      database: dst.db,
      source: src.db,
      cluster: b.cluster,
      kind,
      diff,
      tables,
      sync,
      dependencies: a.fk,
    });
  }
  return { plans, tasks, blocked };
}
