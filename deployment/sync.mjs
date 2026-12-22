import { assert, name } from "./lib.mjs";
import { hash } from "./build.mjs";
const quote = (x) => "'" + String(x).replaceAll("'", "''") + "'";
const digest = (x) => hash(JSON.stringify(x));
export function classify(base, source, target) {
  if (!source) return "preserve";
  if (source === target) return "skip";
  if (!target) return base ? "conflict" : "insert";
  if (!base) return "conflict";
  if (source === base) return "preserve";
  return base === target ? "update" : "conflict";
}
function rows(db, table, columns, batch) {
  const result = new Map();
  const fields = columns.map((k) => '"' + name(k) + '"').join(",");
  let last = "";
  for (;;) {
    const page = db.read(
      `SELECT ${fields} FROM public."${name(table)}" WHERE code COLLATE "C" > ${quote(last)} ORDER BY code COLLATE "C" LIMIT ${Number(batch)}`,
    );
    for (const row of page) {
      assert(
        /^[\w.:-]+$/.test(row.code) &&
          !/(demo|dummy|test|example)/i.test(JSON.stringify(row)),
        "Review demonstration or invalid master data",
      );
      result.set(row.code, row);
      last = row.code;
    }
    if (page.length < batch) break;
  }
  assert(
    String(result.size) === db.sql(`SELECT count(*) FROM public."${table}"`),
    "Source changed during comparison",
  );
  return result;
}
export function compare(src, dst, table, tenant, base, batch, exists = true) {
  const columns =
    table === "PlatformModule" && !tenant
      ? ["code", "displayName", "isAvailable"]
      : table === "Subject" && tenant
        ? ["code", "id", "name"]
        : null;
  assert(
    columns && Number.isInteger(batch) && batch > 0,
    "No reviewed field adapter for this scope",
  );
  const a = rows(src, table, columns, batch),
    b = exists ? rows(dst, table, columns, batch) : new Map();
  const next = { ...base },
    changes = [],
    counts = { insert: 0, update: 0, skip: 0, preserve: 0, conflict: 0 };
  const ids = new Map([...b.values()].map((r) => [r.id, r.code]));
  for (const code of new Set([...a.keys(), ...b.keys()])) {
    const from = a.get(code),
      to = b.get(code),
      key = hash(code);
    const l = from && digest(from),
      r = to && digest(to);
    let action = classify(base[key], l, r);
    if (
      from?.id &&
      ((to && to.id !== from.id) ||
        (ids.has(from.id) && ids.get(from.id) !== code))
    )
      action = "conflict";
    counts[action]++;
    if (action === "insert" || action === "update")
      changes.push({ from, to, action });
    if (["insert", "update", "skip"].includes(action)) next[key] = l;
  }
  const summary = {
    table,
    counts,
    source: digest([...a]),
    target: digest([...b]),
    baseline: digest(base),
  };
  const apply = () => {
    assert(!counts.conflict, "Unresolved record conflicts");
    if (!changes.length) return;
    const tbl = 'public."' + table + '"';
    const fields = columns.map((k) => '"' + k + '"');
    const literal = (x) => (x === null ? "NULL" : quote(x));
    const statements = changes.map(({ from, to, action }) => {
      const vals = columns.map((k) => literal(from[k]));
      const condition = columns
        .map((k, i) => fields[i] + " IS NOT DISTINCT FROM " + literal(to?.[k]))
        .join(" AND ");
      const update = columns
        .map((k, i) => fields[i] + "=" + vals[i])
        .slice(1)
        .join(",");
      const stmt =
        action === "insert"
          ? `INSERT INTO ${tbl} (${fields}) VALUES (${vals})`
          : `UPDATE ${tbl} SET ${update} WHERE ${condition}`;
      return `WITH changed AS (${stmt} RETURNING 1) SELECT 1/count(*) FROM changed;`;
    });
    for (let offset = 0; offset < statements.length; offset += batch)
      dst.sql(
        `BEGIN; SET LOCAL standard_conforming_strings=on; LOCK TABLE ${tbl} IN SHARE ROW EXCLUSIVE MODE;
${statements.slice(offset, offset + batch).join("\n")}
SET CONSTRAINTS ALL IMMEDIATE; COMMIT;`,
        true,
      );
    const actual = rows(dst, table, columns, batch);
    for (const { from } of changes)
      assert(
        digest(actual.get(from.code)) === digest(from),
        "Row verification failed",
      );
  };
  return { summary, apply, next };
}
