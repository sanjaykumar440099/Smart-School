import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { randomUUID, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@smart-school/database-clients/platform';
config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
const base = process.env.VERIFY_API_URL ?? 'http://127.0.0.1:3000/api/v1';
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname)) throw new Error('Local API required.');
if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.PLATFORM_DATABASE_URL).hostname)) throw new Error('Local database required.');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.PLATFORM_DATABASE_URL }) });
const ids = [], tickets = [], plans = [];
async function call(path, token, method = 'GET', body, expected = 200) {
 const r = await fetch(base + path, { method, headers: { ...(token ? {Authorization: 'Bearer ' + token} : {}), 'Content-Type': 'application/json' }, ...(body ? {body: JSON.stringify(body)} : {}), signal: AbortSignal.timeout(15000) });
 if (r.status !== expected) throw new Error(`${method} ${path}: expected ${expected}, received ${r.status}`);
 return r.json();
}
let failure;
try {
 const password = randomBytes(24).toString('base64url');
 const hash = await argon2.hash(password);
 const sessions = {};
 for (const role of ['SUPER_ADMIN','PLATFORM_SUPPORT','PLATFORM_BILLING']) {
  const id=randomUUID(); ids.push(id);
  const email=`verify-${id}@example.invalid`;
  await db.platformUser.create({data:{id,email,passwordHash:hash,firstName:'Verification',lastName:role,platformRole:role}});
  sessions[role] = await call('/auth/platform/login', null, 'POST', {email,password});
 }
 const token = sessions.SUPER_ADMIN.accessToken;
 for (const path of ['/platform/console/schools','/platform/console/users','/platform/console/settings','/platform/console/health','/platform/console/audit','/platform/operations/tickets','/platform/operations/notifications','/platform/operations/recipient-schools','/platform/billing']) await call(path,token);
 const listing=await call('/platform/console/schools',token);
 if(listing.items.length) await call('/platform/console/schools/'+listing.items[0].id,token);
 const support=sessions.PLATFORM_SUPPORT.accessToken, billing=sessions.PLATFORM_BILLING.accessToken;
 await call('/platform/console/users',support,'GET',undefined,403);
 await call('/platform/operations/tickets',support);
 await call('/platform/operations/tickets',billing,'GET',undefined,403);
 await call('/platform/billing',billing);
 const ticket=await call('/platform/operations/tickets',support,'POST',{subject:'Automated workflow verification',description:'Temporary local verification ticket'},201); tickets.push(ticket.id);
 await call('/platform/operations/tickets/'+ticket.id,support,'PATCH',{version:ticket.updatedAt,priority:'HIGH',status:'OPEN',reply:'Verification reply'});
 await call('/platform/operations/tickets/'+ticket.id,support,'PATCH',{version:ticket.updatedAt,priority:'NORMAL',status:'OPEN'},409);
 await call('/platform/operations/tickets/'+ticket.id+'/close',support,'PATCH',{});
 const code='VERIFY_'+randomBytes(5).toString('hex').toUpperCase();
 const plan=await call('/platform/console/settings/plans',token,'POST',{code,name:'Temporary verification plan',monthlyPrice:'100',halfYearlyPrice:'500',annualPrice:'900',trialDays:7,minimumStudentCount:0,studentLimit:100,isActive:false},201); plans.push(plan.id);
 const catalog=await call('/platform/console/settings',token); const entry=catalog.items.find(x=>x.id===plan.id);
 await call('/platform/console/settings/plans/'+plan.id+'/catalog',token,'PATCH',{code,name:'Updated verification plan',monthlyPrice:'120',halfYearlyPrice:'600',annualPrice:'1100',trialDays:7,minimumStudentCount:0,studentLimit:100,isActive:false,version:entry.updatedAt});
 await call('/platform/console/users/'+ids[1]+'/role',token,'PATCH',{platformRole:'PLATFORM_BILLING'});
 await call('/platform/operations/tickets',support,'GET',undefined,401);
 for(const session of Object.values(sessions)) await call('/auth/platform/logout',null,'POST',{refreshToken:session.refreshToken});
 console.log('PASS: live login, school read, catalog create/update, support reply/resolve, stale edit rejection, role restrictions, role revocation and logout.');
} catch(error) { failure=error; console.error(error.message); }
finally {
 await db.platformSupportTicket.deleteMany({where:{id:{in:tickets}}});
 await db.subscriptionPlan.deleteMany({where:{id:{in:plans}}});
 await db.platformAuditLog.deleteMany({where:{actorUserId:{in:ids}}});
 await db.platformUser.deleteMany({where:{id:{in:ids}}});
 await db.$disconnect();
}
process.exit(failure ? 1 : 0);
