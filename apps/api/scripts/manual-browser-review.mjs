import {config} from 'dotenv';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {mkdir} from 'node:fs/promises';
import {randomUUID,randomBytes} from 'node:crypto';
import {createInterface} from 'node:readline';
import argon2 from 'argon2';
import {PrismaPg} from '@prisma/adapter-pg';
import {PrismaClient} from '@smart-school/database-clients/platform';
const {chromium}=await import(pathToFileURL(join(process.env.TEMP,'smart-school-browser-tests/node_modules/playwright/index.mjs')));
config({path:fileURLToPath(new URL('../../../.env',import.meta.url)),quiet:true});
const db=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.PLATFORM_DATABASE_URL})});
const id=randomUUID(), password=randomBytes(24).toString('base64url'),email='interactive-'+id+'@example.invalid';
const out=join(process.env.TEMP,'smart-school-browser-tests','interactive-'+Date.now());await mkdir(out,{recursive:true});
await db.platformUser.create({data:{id,email,passwordHash:await argon2.hash(password),firstName:'Interactive',lastName:'Review',platformRole:'SUPER_ADMIN'}});
const browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage();page.setDefaultTimeout(15000);
await page.goto('http://localhost:4200/platform/login');await page.locator('#platform-email').fill(email);await page.locator('#platform-password').fill(password);await page.locator('button[type=submit]').click();await page.waitForURL('**/platform/dashboard');
let count=0;
async function snapshot(){const path=join(out,'step-'+(++count)+'.png');await page.screenshot({path,fullPage:true});console.log(JSON.stringify({url:page.url(),screenshot:path,text:(await page.locator('body').innerText()).slice(0,14000)}));}
console.log('READY');await snapshot();
for await (const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
 try{const a=JSON.parse(line);if(a.action==='stop')break;
 if(a.action==='goto')await page.goto('http://localhost:4200'+a.path);
 if(a.action==='click')await page.getByRole(a.role??'button',{name:a.name,exact:true}).click();
 if(a.action==='fill')for(const [name,value] of Object.entries(a.fields))await page.locator('[name="'+name+'"]').fill(value);
 if(a.action==='select')await page.locator('[name="'+a.name+'"]').selectOption(a.value);
 if(a.action==='password')for(const name of a.names)await page.locator('[name="'+name+'"]').fill(password);
 if(a.action==='wait')await page.waitForTimeout(Math.min(a.ms??1000,10000));
 await snapshot();
 }catch(e){console.log(JSON.stringify({error:e.message}));}
}
await browser.close();await db.platformAuditLog.deleteMany({where:{actorUserId:id}});await db.platformUser.delete({where:{id}});await db.$disconnect();console.log('Temporary operator removed.');process.exit(0);
