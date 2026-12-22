// Run inside the worker image only. Read-only unless invoked with the explicit apply action.
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
const load=createRequire("/app/apps/worker/package.json");
const pg=load("pg");
const [action,db,id]=process.argv.slice(2);
assert(["inspect","apply"].includes(action));
assert(/^[a-zA-Z0-9_]+$/.test(db));
const platform=new URL(process.env.PLATFORM_DATABASE_URL);
const scope=id?"school":"platform";
const client=async url=>{
 const pgClient=new pg.Client({connectionString:url.href,connectionTimeoutMillis:8000});
 await pgClient.connect();
 await pgClient.query('BEGIN READ ONLY');
 return pgClient;
};
let url=platform;
if(id){
 const p=await client(platform);
 const {rows}=await p.query('SELECT "databaseSecretRef" AS ref FROM "School" WHERE id=$1 AND "databaseName"=$2',[id,db]);
 await p.end();
 assert.equal(rows.length,1);
 const {createSecretStore}=await import(pathToFileURL('/app/packages/secret-store/src/index.mjs'));
 const creds=await createSecretStore().get(rows[0].ref);
 url=new URL(creds.connectionString);
 assert.equal(url.host,platform.host);
}
assert.equal(url.pathname,'/'+db);
assert.equal(url.hostname,'platform-db');
const connection=await client(url);
const check=await connection.query("SELECT current_database() AS db,has_schema_privilege('public','CREATE') AS can_create, pg_has_role(current_user,relowner,'USAGE') AS owns FROM pg_class WHERE oid='public._prisma_migrations'::regclass");
assert(check.rows[0].db===db&&check.rows[0].can_create&&check.rows[0].owns);
if(id)assert.equal((await connection.query('SELECT "schoolId" FROM "SchoolDatabaseMetadata"')).rows[0].schoolId,id);
await connection.end();
if(action==="apply"){
 url.searchParams.set('options','-c lock_timeout=5000 -c statement_timeout=300000');
 execFileSync(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy','--config','prisma.'+scope+'.config.ts'],{cwd:'/app',stdio:'ignore',env:{...process.env,[scope.toUpperCase()+'_DATABASE_URL']:url.href}});
}
console.log('verified '+scope);
