import { config } from 'dotenv';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@smart-school/database-clients/platform';
const { chromium } = await import(pathToFileURL(join(process.env.TEMP,'smart-school-browser-tests/node_modules/playwright/index.mjs')));
config({path:fileURLToPath(new URL('../../../.env',import.meta.url)),quiet:true});
if (!['localhost','127.0.0.1'].includes(new URL(process.env.PLATFORM_DATABASE_URL).hostname)) throw new Error('Local database required');
const db=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.PLATFORM_DATABASE_URL})});
const stamp=Date.now().toString();
const out=join(process.env.TEMP,'smart-school-browser-tests','results-'+stamp);await mkdir(out,{recursive:true});
const accounts=[],ticketIds=[],planIds=[],results=[],errors=[];
const password=randomBytes(24).toString('base64url');
let browser,context,page,schoolId;
async function step(name,run){try{await run();results.push({name,status:'PASS'});console.log('PASS '+name);}catch(e){results.push({name,status:'FAIL',error:e.message.slice(0,500)});console.log('FAIL '+name+': '+e.message.slice(0,180));await page.screenshot({path:join(out,'failure-'+results.length+'.png'),fullPage:true}).catch(()=>{});}}
async function login(email){await page.goto('http://localhost:4200/platform/login');await page.locator('#platform-email').fill(email);await page.locator('#platform-password').fill(password);await page.locator('button[type=submit]').click();await page.waitForURL(/platform\/(dashboard|support|billing)$/, {timeout:20000});}
async function ready(){await page.locator('main').waitFor();await page.waitForTimeout(700);}
try{
 const hash=await argon2.hash(password);
 for(const role of ['SUPER_ADMIN','PLATFORM_SUPPORT','PLATFORM_BILLING']){const id=randomUUID(),email='browser-'+id+'@example.invalid';accounts.push({id,email,role});await db.platformUser.create({data:{id,email,passwordHash:hash,firstName:'Browser',lastName:'Test',platformRole:role}});}
 const suffix=randomBytes(6).toString('hex');
 const school=await db.school.create({data:{name:'Browser Test '+stamp,slug:'browser-'+suffix,databaseName:'browser_'+suffix,databaseSecretRef:'test/browser/'+suffix,databaseServerRef:'test-only',branding:{create:{browserTitle:'Browser Test'}}}});schoolId=school.id;
 browser=await chromium.launch({channel:'chrome',headless:true});context=await browser.newContext({viewport:{width:1440,height:900}});page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 await step('Login and dashboard cards',async()=>{await login(accounts[0].email);await page.getByText('Registered Schools',{exact:true}).waitFor();await page.locator('.kpis strong').first().filter({hasText:/[0-9]/}).waitFor();await page.screenshot({path:join(out,'dashboard-desktop.png'),fullPage:true});});
 await step('Session survives browser refresh',async()=>{await page.reload();await page.getByText('Registered Schools',{exact:true}).waitFor();if(page.url().includes('/login'))throw new Error('Redirected to login');});
 await step('Sidebar expands and collapses',async()=>{await page.getByRole('button',{name:'Expand sidebar',exact:true}).click();await page.getByRole('button',{name:'Collapse sidebar',exact:true}).click();});
 await step('School pencil opens editable form and saves',async()=>{await page.goto('http://localhost:4200/platform/schools');await page.getByRole('searchbox',{name:'School name, slug or domain'}).fill(school.name);await page.getByRole('button',{name:'Apply filters'}).click();await page.getByRole('link',{name:'Edit school information'}).first().click();await page.getByRole('heading',{name:'Edit school information'}).waitFor();await page.getByLabel('Address',{exact:true}).fill('Browser verification address');await page.getByRole('button',{name:'Save school information'}).click();await page.getByText('School information saved.',{exact:true}).waitFor();const changed=await db.school.findUnique({where:{id:schoolId}});if(changed.onboardingProfile?.address!=='Browser verification address')throw new Error('Address was not persisted');});
 await step('Registration wizard opens with consistent navigation',async()=>{await page.goto('http://localhost:4200/platform/schools/register');await page.getByRole('heading',{name:'Register School',exact:true}).waitFor();await page.locator('#platform-navigation').waitFor();await page.screenshot({path:join(out,'registration.png'),fullPage:true});});
 await step('Create subscription plan in Settings',async()=>{await page.goto('http://localhost:4200/platform/settings');await page.getByRole('button',{name:'Create subscription plan',exact:true}).click();for(const [key,value] of Object.entries({code:'BROWSER_'+stamp,name:'Browser plan '+stamp,monthlyPrice:'100',halfYearlyPrice:'500',annualPrice:'900',minimumStudentCount:'0',studentLimit:'100',trialDays:'7'}))await page.locator('[name="catalog-'+key+'"]').fill(value);await page.locator('[name=catalog-active]').uncheck();await page.getByRole('button',{name:'Save plan',exact:true}).click();await page.getByText('Plan saved.',{exact:false}).waitFor();const plan=await db.subscriptionPlan.findUnique({where:{code:'BROWSER_'+stamp}});if(!plan)throw new Error('Plan missing');planIds.push(plan.id);});
 await step('Support ticket reply and resolve',async()=>{await page.goto('http://localhost:4200/platform/support');await page.locator('[name=subject]').fill('Browser ticket '+stamp);await page.locator('[name=description]').fill('Temporary local browser verification');await page.getByRole('button',{name:'Open ticket',exact:true}).click();const row=page.locator('.line').filter({hasText:'Browser ticket '+stamp});await row.getByRole('button',{name:'Manage / reply'}).click();await page.locator('[name=reply]').fill('Verified through browser');await page.locator('[name=priority]').selectOption('HIGH');await page.getByRole('button',{name:'Save ticket',exact:true}).click();await page.getByText('Ticket updated.',{exact:true}).waitFor();await row.getByRole('button',{name:'Mark resolved'}).click();await row.getByText('Closed',{exact:true}).waitFor();});
 for(const route of ['billing','finance','finance/subscription-invoices','finance/ledger','users','health','audit','notifications','transport'])await step('Open '+route,async()=>{await page.goto('http://localhost:4200/platform/'+route);await ready();await page.waitForTimeout(800);if(await page.locator('[role=alert]').count())throw new Error((await page.locator('[role=alert]').first().innerText()).slice(0,250));});
 await step('Mobile dashboard and vertical scrolling',async()=>{await page.setViewportSize({width:390,height:844});await page.goto('http://localhost:4200/platform/dashboard');await page.getByText('Registered Schools',{exact:true}).waitFor();await page.locator('.kpis strong').first().filter({hasText:/[0-9]/}).waitFor();await page.screenshot({path:join(out,'dashboard-mobile.png'),fullPage:true});const layout=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,height:document.documentElement.scrollHeight}));if(layout.width>layout.viewport+2)throw new Error('Horizontal overflow '+JSON.stringify(layout));await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));if(await page.evaluate(()=>scrollY)===0)throw new Error('Body does not scroll');});
 for(const account of accounts.slice(1))await step(account.role+' login and route restriction',async()=>{await context.clearCookies();await page.evaluate(()=>sessionStorage.clear());await page.setViewportSize({width:1440,height:900});await login(account.email);const expected=account.role==='PLATFORM_SUPPORT'?'/platform/support':'/platform/billing';if(!page.url().endsWith(expected))throw new Error('Incorrect landing page');await page.goto('http://localhost:4200/platform/users');await page.waitForURL('**'+expected);});
 await step('No browser runtime exceptions',async()=>{if(errors.length)throw new Error(errors.join(' | '));});
}finally{
 await browser?.close();
 const tickets=await db.platformSupportTicket.findMany({where:{subject:'Browser ticket '+stamp},select:{id:true}});ticketIds.push(...tickets.map(t=>t.id));
 const plans=await db.subscriptionPlan.findMany({where:{code:'BROWSER_'+stamp},select:{id:true}});planIds.push(...plans.map(p=>p.id));
 await db.platformSupportTicket.deleteMany({where:{id:{in:ticketIds}}});await db.subscriptionPlan.deleteMany({where:{id:{in:planIds}}});
 await db.platformAuditLog.deleteMany({where:{actorUserId:{in:accounts.map(a=>a.id)}}});
 if(schoolId)await db.school.delete({where:{id:schoolId}});
 await db.platformUser.deleteMany({where:{id:{in:accounts.map(a=>a.id)}}});await db.$disconnect();
 await writeFile(join(out,'results.json'),JSON.stringify({results,errors},null,2));console.log('Artifacts: '+out);
}
process.exit(results.some(r=>r.status==='FAIL')?1:0);
