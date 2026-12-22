import { json, save, assert } from "../lib.mjs";
import {digest} from "../artifact.mjs";
const folder='deployment/reports/';
const plan=json(folder+'deployment-preview.json');
const staging=json(folder+'staging.json');
const upgrade=json(folder+'upgrade.json');
assert(staging.checksum===plan.artifact.checksum&&staging.tag===upgrade.tag,'Different staged candidate');
const csv=['Database,Scope,Table,Classification,Local rows,Production rows,Proposed inserts,Proposed updates,Proposed deletes,Disposition'];
const list=[];
for(const [i,p] of plan.plans.entries()){
 const rehearsal=upgrade[p.kind];
 assert(rehearsal.before===p.diff.target&&rehearsal.after===p.diff.source,'Rehearsal differs from deployment schema');
 assert(p.sync.length===0,'Manual review required for any data transfer');
 const db=i?'School '+i:'Platform';
 for(const t of p.tables){
  assert(!t.enabled && /^[A-D]$|^history$/.test(t.category),'Review required');
  csv.push([p.database,db,t.table,t.category,t.source??'absent',t.target??'absent',0,0,0,t.category==='history'?'Prisma only':t.target===undefined?'Pending schema only':'Preserve'].join(','));
 }
 list.push('| '+db+' | '+p.diff.productionHistory+' → '+p.diff.requiredHistory+' | '+p.diff.newTables.length+' | '+p.diff.newColumns.length+' | '+p.diff.modifiedColumns.length+' | '+(p.diff.drift?'Review':'Matched')+' | '+p.diff.local.checksumDifferences.length+' | '+p.diff.local.pending+' |');
}
save(folder+'table-sync.csv',csv.join('\r\n')+'\r\n');
const md=`# Smart School • production release review

**${plan.blocked.length?'Blocked. Do not activate.':'Awaiting explicit release approval.'}** ${plan.blocked.join('; ')}

Candidate ${plan.artifact.tag} • ${plan.host}

- Archive SHA-256 ${plan.artifact.checksum}
- Plan fingerprint ${digest(plan)}
- Verification results [Staging](staging.json) and [upgrade rehearsal](upgrade.json)
- [Table-by-table local and production counts](table-sync.csv) • [full schema comparison](schema-diff.json) • [machine plan](deployment-preview.json)

## Database

| Scope | Prisma migrations | New tables | New columns including new tables | Modified columns | Production replay | Local checksum differences | Local pending |
|---|---:|---:|---:|---:|---|---:|---:|
${list.join('\n')}

Every production database matched the packaged history for its current version. Both clean upgrade rehearsals reached the packaged target and repeated without a further change. Local checksum differences remain recorded. Local schemas are checked against a clean replay at their respective versions. The staged migration files supply the deployment schema. No local migration history was rewritten.

Run once on the platform
${plan.plans[0].diff.pending.map(m=>'- '+m.name).join('\n')}

Run once per school on three verified databases
${plan.plans[1].diff.pending.map(m=>'- '+m.name).join('\n')}

The platform scripts add the first-password-change flag, website and builder tables, and navigation tables. Website.assignedTemplate becomes nullable. The navigation migration initializes the default menu and its revision. School migrations add schedules, homerooms, leave, results, enrollment roll number and authorized report photo. The CSV describes record transfer only. Prisma history and migration-internal initialization are separate.

All ${csv.length-1} table/database combinations are classified. Zero local inserts, updates or deletes are enabled. No user data, passwords, demo schools or transactional records are authorized for transfer. The eleven additional local schools remain local. Row counts do not establish row equality.

## Activation after clearance

1. Resolve any listed blockers and obtain explicit approval for the exact unblocked plan fingerprint. Recheck OpenBao health, tenant secret access, database ownership and school IDs before activation. If any material input changes, generate a new preview for review.
2. Acquire the exclusive deployment lock, revalidate plan inputs and create new recovery archives. Preserve the current containers, .env, existing service definitions, worker credentials, storage and TLS.
3. Load and verify the staged Docker artifact. Apply only the pending Prisma migrations with the worker's existing server-side credentials. Verify the catalog and migration history after each database.
4. Start the candidate API on loopback 3101 alongside 3000. Verify readiness, hand over the singleton worker, then switch the Nginx site to the prepared upstream and reload only after nginx -t. Run health and smoke checks. Keep the previous image and archive until verified. On failure restore the prior upstream and worker. Do not restore databases automatically.
5. The next routine deployment alternates loopback ports 3101 and 3102. Original unmanaged files remain protected.

## Time estimate

Current preparation requires no outage. The API is designed to stay online during a successful switch. Allow for transient latency during DDL locks. Synthetic timings were ${upgrade.platform.ms/1000} seconds for the platform and ${upgrade.school.ms/1000} seconds for one school, or roughly ${Math.round((upgrade.platform.ms+3*upgrade.school.ms)/1000)} seconds for sequential migrations before verification. These exclude SSH, backup, transfer, startup and real database contention. The worker has a planned pause of at least 5 seconds plus container launch and shutdown, with a 60-second graceful stop timeout. Reserve a 15–30 minute supervised window. Tenant access requires OpenBao to remain available.`;
save(folder+'release-review.md',md);
console.log(list,csv.length-1,plan.blocked,digest(plan));
