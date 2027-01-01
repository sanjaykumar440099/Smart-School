import {spawn,execFileSync} from 'node:child_process'
import {randomBytes,randomUUID} from 'node:crypto'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {mkdirSync,readFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
const api=createRequire(resolve('apps/api/package.json'))
const docker=(args,input)=>execFileSync('docker',args,{encoding:'utf8',input,stdio:['pipe','pipe','pipe']}).trim()
const run=randomUUID(), name='school-qa-'+run, dir=mkdtempSync(tmpdir()+'/ss-qa-')
const secret=()=>randomBytes(32).toString('base64')
const key=secret(), pass=randomBytes(24).toString('hex')
const mode=process.argv[2]||'all'
const portId=mode==='discovery'?'3199':'3198'
const env={...process.env,NODE_ENV:'test',SECRET_STORE_DRIVER:'local',LOCAL_SECRET_DIRECTORY:dir,DATABASE_SECRET_ENCRYPTION_KEY:key,JWT_ACCESS_SECRET:secret(),JWT_REFRESH_SECRET:secret(),BACKUP_ENCRYPTION_KEY:secret(),API_PORT:portId,CORS_ORIGINS:'http://green-valley-school.localhost:4300,http://localhost:4200',TRUST_PROXY:'false',REDIS_URL:'redis://127.0.0.1:1'}
let server,ui,started=false
const alive=async url=>fetch(url,{signal:AbortSignal.timeout(2000)}).then(r=>r.ok).catch(()=>false)
async function ready(url,child){for(let i=0;i<100;i++){if(await alive(url))return;if(child.exitCode!==null)break;await wait(800)}throw Error('Unavailable '+url)}
async function setup(){
assert(!process.env.DOCKER_HOST && /^(default|desktop-linux)$/.test(docker(['context','show'])))
assert(/^(npipe:|unix:)/.test(docker(['context','inspect','--format','{{.Endpoints.docker.Host}}'])))
assert(!await alive('http://127.0.0.1:'+portId+'/api/docs'))
docker(['run','--rm','-d','--label','smartschool.qa='+run,'--name',name,'-e','POSTGRES_PASSWORD='+pass,'-p','127.0.0.1::5432','postgres:18.7-bookworm'])
started=true
const port=docker(['port',name,'5432/tcp']).split(':')[1]
const db='postgresql://postgres:'+pass+'@127.0.0.1:'+port+'/'
const id=randomUUID(), school='ss_'+id.replaceAll('-','')
Object.assign(env,{PLATFORM_DATABASE_URL:db+'platform',PLATFORM_DB_ADMIN_URL:db+'postgres',SCHOOL_DATABASE_URL:db+school})
for(let i=0;i<60;i++){try{docker(['exec',name,'pg_isready','-h','127.0.0.1','-U','postgres']);break}catch{await wait(300)}}
const sql=(database,query)=>docker(['exec','-i',name,'psql','-X','-q','-v','ON_ERROR_STOP=1','-U','postgres','-d',database],query)
for(const [kind,database] of [['platform','platform'],['school',school]]){
 sql('postgres','CREATE DATABASE '+database+';')
 const root='database/'+kind+'/prisma/migrations/'
 sql(database,readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory()).map(d=>d.name).sort().map(d=>readFileSync(root+d+'/migration.sql','utf8')).join('\n'))
}
const {PrismaPg}=api('@prisma/adapter-pg'),{PrismaClient}=api(resolve('packages/database-clients/dist/platform/client.js'))
const p=new PrismaClient({adapter:new PrismaPg({connectionString:env.PLATFORM_DATABASE_URL})})
const ref='local-secret://school/'+id
await api(resolve('packages/secret-store/src/index.mjs')).createSecretStore({env}).put(ref,{connectionString:db+school,databaseName:school,username:'postgres',password:pass})
const {CORE_MODULES}=api('./dist/schools/school-registration.service.js')
await p.platformModule.createMany({data:CORE_MODULES,skipDuplicates:true})
const modules=await p.platformModule.findMany({where:{isAvailable:true}})
await p.school.create({data:{id,name:'Green Valley School',slug:'green-valley-school',status:'ACTIVE',databaseName:school,databaseSecretRef:ref,databaseServerRef:'local-postgres'}})
await p.schoolDomain.create({data:{schoolId:id,hostname:'green-valley-school.localhost',verifiedAt:new Date(),isPrimary:true}})
await p.schoolBranding.create({data:{schoolId:id,browserTitle:'Green Valley School'}})
await p.schoolModule.createMany({data:modules.map(m=>({schoolId:id,moduleCode:m.code,enabled:true}))})
const role=await p.schoolRole.create({data:{schoolId:id,code:'SCHOOL_ADMIN',displayName:'School Admin',isSystem:true}})
const {SCHOOL_ADMIN_PERMISSIONS}=api('./dist/schools/school-registration.service.js')
assert(SCHOOL_ADMIN_PERMISSIONS.length)
await p.permission.createMany({data:SCHOOL_ADMIN_PERMISSIONS,skipDuplicates:true})
const permissions=await p.permission.findMany({where:{code:{in:SCHOOL_ADMIN_PERMISSIONS.map(m=>m.code)}}})
await p.rolePermission.createMany({data:permissions.map(m=>({roleId:role.id,permissionId:m.id}))})
const password=secret()
const user=await p.platformUser.create({data:{email:'admin@qa.example.test',firstName:'Demo',lastName:'Administrator',passwordHash:await api('argon2').hash(password)}})
await p.schoolMembership.create({data:{schoolId:id,roleId:role.id,platformUserId:user.id,status:'ACTIVE'}})
await p.$disconnect()
console.log('Disposable school ready',modules.length,'modules',permissions.length,'permissions')
server=spawn(process.execPath,[resolve('apps/api/dist/main.js')],{env,cwd:dir,stdio:['ignore','ignore','pipe']})
server.stderr.on('data',b=>{console.error('API diagnostic:',String(b).match(/(?:\w+Error|Exception|[A-Z_]{5,})/g)?.slice(0,5))})
await ready('http://127.0.0.1:'+portId+'/api/docs',server)
if(!await alive('http://localhost:4300')){
ui=spawn(process.execPath,[resolve('apps/school-lite/node_modules/@angular/cli/bin/ng.js'),'serve'],{cwd:'apps/school-lite',stdio:'ignore'})
await ready('http://localhost:4300',ui)}
const args=[resolve('node_modules/@playwright/test/cli.js'),'test']
if(mode==='headed')args.push('--headed')
else if(mode==='ui')args.push('--ui')
else if(mode!=='all')args.push('--grep','@'+mode)
const pw=spawn(process.execPath,args,{stdio:'inherit',env:{...process.env,QA_DISPOSABLE:run,QA_DB:db+school,QA_PASSWORD:password,QA_MODE:mode,QA_PORT:portId}})
process.exitCode=await new Promise(done=>pw.on('exit',code=>done(code??1)))
}
function cleanup(){server?.kill();ui?.kill();if(started){docker(['stop','-t','1',name]);started=false}rmSync(dir,{recursive:true,force:true})}
process.once('SIGINT',()=>{cleanup();process.exit(130)})
try{await setup()}catch(e){console.error(e.stderr?.toString().slice(-300)||e.message?.replace(/postgresql:\S+/g,'[redacted]').slice(-230));process.exitCode=1}finally{cleanup()}
