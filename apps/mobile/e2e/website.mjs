import {chromium} from 'playwright';
import {readFileSync,mkdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const secrets=JSON.parse(readFileSync(homedir()+'/.smart-school-website-local.json'));
const schoolId='d47ba3ae-ca94-427d-9aa3-87fbc4bbeff2', base='http://localhost:3000/api/v1',web='http://localhost:4200',school='http://green-valley-school.localhost:4300',pub='http://green-valley-school.localhost:4200';
const dir=fileURLToPath(new URL('../../../docs/website-screens/',import.meta.url));mkdirSync(dir,{recursive:true});
const b=await chromium.launch({channel:'chrome'});const page=async()=>{
 const p=await b.newPage({viewport:{width:1440,height:930}});p.setDefaultTimeout(18000);
 p.on('dialog',d=>d.accept());p.on('pageerror',e=>console.log('Page error',e.message.slice(0,220)));
 p.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url().slice(0,100))});
 return p};
const go=async(p,url)=>{await p.goto(url,{waitUntil:'domcontentloaded'});};
const shot=async(p,name)=>{await p.waitForTimeout(550);await p.screenshot({path:dir+name+'.png'})};
const button=(p,name)=>p.getByRole('button',{name,exact:true}).first();
const portal=async(p,admin)=>{
 const k=admin?'platform':'school';
 await go(p,admin?web+'/platform/login':school+'/login');
 await p.fill('#'+k+'-email',admin?'website-admin@example.test':'website-school@example.test');
 await p.fill('#'+k+'-password',admin?secrets.admin:secrets.school);
 await p.click('button[type=submit]');await p.locator('.desktop-toggle').waitFor();
 if(admin){
 await go(p,web+'/platform/schools/'+schoolId);await button(p,'Website Templates').click();
 await p.locator('website-gallery article').first().waitFor();
 }else{
 await p.waitForTimeout(650);console.log(await p.locator('aside button').allTextContents());await p.locator('aside button:has(.bi-globe2)').click({timeout:3500});
 await p.locator('aside a[href="/school/website/dashboard"]').click();
 await p.locator('.studio .summary').waitFor();await p.locator('.studio progress').waitFor({state:'hidden'});
 }
};
const admin=await page(),cms=await page(),visitor=await page();
try{
await portal(cms,false);await shot(cms,'dashboard');}catch(e){console.log(e.message.slice(0,400));for(const p of [admin,cms,visitor])console.log(p.url(),(await p.locator('body').innerText()).slice(-220));process.exitCode=1}finally{await b.close()}
