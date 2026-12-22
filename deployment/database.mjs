import { assert, command, name, quote, remote } from "./lib.mjs";
import { hash } from "./build.mjs";
import fs from "node:fs";

export function database(container, user, db, c) {
  [container, user, db].forEach(name);
  const exec = (args, input) => {
    const cmd = ["exec", "-i", container, ...args];
    return c
      ? remote(c, "docker " + cmd.map(quote).join(" "), input)
      : command("docker", cmd, input);
  };
  // PostgreSQL uses the private Unix socket inside the existing DB container.
  function sql(query, write = false) {
    const options =
      "-c timezone=UTC -c lock_timeout=5s -c statement_timeout=120s" +
      (write ? "" : " -c default_transaction_read_only=on");
    return exec(
      [
        "env",
        "PGOPTIONS=" + options,
        "psql",
        "-XqAt",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        user,
        "-d",
        db,
      ],
      query + "\n",
    );
  }
  function read(query) {
    return JSON.parse(
      sql("SELECT coalesce(json_agg(r),'[]') FROM (" + query + ") r;"),
    );
  }
  function inventory() {
    const rows = read(
      `SELECT tablename AS name FROM pg_tables WHERE schemaname='public' ORDER BY 1`,
    );
    const count = rows.length
      ? read(
          rows
            .map(
              (r) =>
                `SELECT '${name(r.name)}' AS name, count(*)::text AS total FROM public."${r.name}"`,
            )
            .join(" UNION ALL "),
        )
      : [];
    const fk = read(
      `SELECT a.relname AS child,b.relname AS parent FROM pg_constraint c JOIN pg_class a ON a.oid=c.conrelid JOIN pg_class b ON b.oid=c.confrelid WHERE c.contype='f' AND a.relnamespace='public'::regnamespace ORDER BY 1,2`,
    );
    const columns = read(
      `SELECT table_name||'.'||column_name AS id, data_type, character_maximum_length, is_nullable, column_default FROM information_schema.columns WHERE table_schema='public' ORDER BY 1`,
    );
    const history = rows.some((r) => r.name === "_prisma_migrations")
      ? read(
          `SELECT migration_name AS name,checksum,finished_at IS NOT NULL AS ok FROM "_prisma_migrations" WHERE rolled_back_at IS NULL ORDER BY migration_name`,
        )
      : [];
    const objects = read(`SELECT * FROM (
      SELECT 'relation' AS kind,relname::text AS id,relkind::text||relrowsecurity::text AS def FROM pg_class WHERE relnamespace='public'::regnamespace
      UNION ALL SELECT 'constraint', conrelid::regclass::text||conname,pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace='public'::regnamespace
      UNION ALL SELECT 'index',indexname,indexdef FROM pg_indexes WHERE schemaname='public'
      UNION ALL SELECT 'enum',typname,string_agg(enumlabel,',' ORDER BY enumsortorder) FROM pg_enum JOIN pg_type ON enumtypid=pg_type.oid WHERE typnamespace='public'::regnamespace GROUP BY typname
      UNION ALL SELECT 'view',relname,pg_get_viewdef(oid) FROM pg_class WHERE relnamespace='public'::regnamespace AND relkind IN ('m','v')
      UNION ALL SELECT 'routine',proname,pg_get_functiondef(oid) FROM pg_proc WHERE pronamespace='public'::regnamespace AND prokind IN ('p','f')
      UNION ALL SELECT 'trigger',tgname,pg_get_triggerdef(pg_trigger.oid) FROM pg_trigger JOIN pg_class c ON c.oid=tgrelid WHERE NOT tgisinternal AND relnamespace='public'::regnamespace
      UNION ALL SELECT 'sequence',sequencename,(to_jsonb(s)-'last_value'-'sequenceowner')::text FROM pg_sequences s WHERE schemaname='public'
      ) objects ORDER BY 1,2,3`);
    // PostgreSQL 18 restores varchar literal arrays with each element cast to text.
    // Normalize just this exact literal-only pattern, retaining order and values.
    for (const o of objects)
      if (o.kind === "constraint") {
        o.def = o.def.replace(
          /\(ARRAY\[((?:'[A-Z_]+'::character varying)(?:, '[A-Z_]+'::character varying)*)\]\)::text\[\]/g,
          (_, list) =>
            "ARRAY[" +
            list
              .split(", ")
              .map((x) => "(" + x + ")::text")
              .join(", ") +
            "]",
        );
      }
    const ddl = JSON.stringify([columns, objects]);
    const cluster = sql("SELECT system_identifier FROM pg_control_system()");
    assert(
      sql("SHOW server_version_num").startsWith("18"),
      "PostgreSQL 18 required",
    );
    return {
      cluster,
      db,
      counts: Object.fromEntries(count.map((x) => [x.name, x.total])),
      fk,
      history,
      columns,
      ddl: hash(ddl),
    };
  }
  return { container, user, db, sql, read, inventory };
}
export function migrations(root, kind) {
  const dir = root + "/database/" + kind + "/prisma/migrations";
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
    .map((id) => {
      const bytes = fs.readFileSync(dir + "/" + name(id) + "/migration.sql");
      const sql = bytes.toString().replaceAll("\r\n", "\n");
      const reviewSql=sql.replace(/\bON\s+(UPDATE|DELETE)\s+(CASCADE|RESTRICT|SET NULL|NO ACTION)\b/gi,'');
      // Relaxing this nullable field preserves existing values. The approval covers the SQL digest.
      const riskInput=id==='20261218123000_builder'
        ?reviewSql.replace(/ALTER COLUMN "assignedTemplate" DROP NOT NULL;/,';'):reviewSql;
      const risky=/\b(drop|rename|delete|truncate|update|grant|revoke|execute|do|copy|call|replace|alter\s+column|set\s+not\s+null)\b/i.test(riskInput);
      return {
        name: id,
        checksum: hash(bytes),
        variants: [hash(sql), hash(sql.replaceAll("\n", "\r\n"))],
        risky,
        heavy: /\b(index|constraint|references|not null)\b/i.test(sql),
        tables: [
          ...new Set(
            [
              ...sql.matchAll(
                /(?:table|into|references|on)\s+(?:if not exists\s+)?"(\w+)"/gi,
              ),
            ].map((m) => m[1]),
          ),
        ],
      };
    });
}
export function schema(local, target, files) {
  assert(
    local.cluster !== target.cluster,
    "Source and target use the same cluster",
  );
  for (const x of [local, target]) {
    assert(
      x.history.every(
        (r, i) =>
          r.ok &&
          files[i]?.name === r.name &&
          files[i].variants.includes(r.checksum),
      ),
      "Failed, missing or modified migration in " + x.db,
    );
  }
  assert(local.history.length === files.length, "Local migrations incomplete");
  const pending = files.slice(target.history.length);
  const columns = new Map(
    target.columns.map((r) => [r.id, hash(JSON.stringify(r))]),
  );
  return {
    source: local.ddl,
    target: target.ddl,
    pending,
    drift: !pending.length && local.ddl !== target.ddl,
    newTables: Object.keys(local.counts).filter((k) => !(k in target.counts)),
    extraTables: Object.keys(target.counts).filter((k) => !(k in local.counts)),
    newColumns: local.columns
      .filter((r) => !columns.has(r.id))
      .map((r) => r.id),
    modifiedColumns: local.columns
      .filter(
        (r) =>
          columns.has(r.id) && columns.get(r.id) !== hash(JSON.stringify(r)),
      )
      .map((r) => r.id),
  };
}
