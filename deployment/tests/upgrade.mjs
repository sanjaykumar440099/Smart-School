import {sandbox,stageMigrate} from '../stage.mjs';
import {migrations,schema} from '../database.mjs';
import {docker,json,name,save} from '../lib.mjs';
import {strict as assert} from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
const tag=name(process.argv[2]||json('deployment/reports/staging.json').tag);
const root='deployment/temporary/'+tag, image=tag+'-runtime',results={tag};
for(const [kind,n] of [['platform',28],['school',21]]){
await sandbox(async ({id,pg})=>{
 const db=await pg('upgrade');
 const files=migrations(root,kind),dir=root+'/database/'+kind+'/prisma/migrations';
 const work=fs.mkdtempSync(path.resolve('deployment/temporary/upgrade-'));
 fs.copyFileSync(dir+'/migration_lock.toml',work+'/migration_lock.toml');
 for(const f of files.slice(0,n))fs.cpSync(dir+'/'+f.name,work+'/'+f.name,{recursive:true});
 docker(['run','--rm','--network',id,'-v',work+':/app/database/'+kind+'/prisma/migrations:ro','-e',kind.toUpperCase()+'_DATABASE_URL=postgresql://postgres@'+db.container+':5432/postgres',image,'node','node_modules/prisma/build/index.js','migrate','deploy','--config','prisma.'+kind+'.config.ts']);
 const before=db.inventory();
 assert.equal(before.history.length,n);
 const started=Date.now();
 stageMigrate(id,image,db,kind);
 const ms=Date.now()-started;
 const after=db.inventory();
 for(const [key,count] of Object.entries(before.counts))if(key!=='_prisma_migrations')assert.equal(after.counts[key],count);
 assert.equal(after.history.length,files.length);
 assert.ok(after.history.every((r,i)=>r.ok&&files[i].name===r.name&&files[i].variants.includes(r.checksum)));
 stageMigrate(id,image,db,kind);
 assert.deepEqual(db.inventory(),after);
 results[kind]={before:before.ddl,after:after.ddl,ms,n,count:after.history.length};
 console.log(kind,n,after.history.length,ms);
});
}
save('deployment/reports/upgrade.json',results);
