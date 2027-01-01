import {workflow} from './workflow'
import {discover} from './discovery'
import {test,expect,Page} from '@playwright/test'
import {mkdirSync,writeFileSync} from 'node:fs'
const dir='qa-reports/'
async function shot(p:Page,n:string){await p.screenshot({path:dir+'screenshots/'+n+'.png',mask:[p.locator('#school-password')]})}
test('School administrator @smoke @crud @workflow @visual @fees @discovery @inspect',async({page:p})=>{
 expect(process.env.QA_DISPOSABLE).toBeTruthy()
 const logs:string[]=[]
 const routes=new Map<string,string>()
 p.on('pageerror',e=>logs.push(e.name+' '+e.message.slice(0,90)))
 p.on('console',m=>{if(m.type()==='error')logs.push('console error '+m.text().slice(0,36).replace(/[^a-z ]/gi,''))})
 p.on('response',async r=>{
 const path=new URL(r.url()).pathname
 if(r.status()>=400)logs.push(r.status()+' '+path)
 if(path.endsWith('/sidebar')&&r.ok()&&r.request().method()==='GET'){
 if(routes.size)return;const data=await r.json()
 const scan=(items:any[])=>items.forEach(v=>{if(v.route)routes.set(v.route,v.label);scan(v.children||[])})
 scan(data.tree??[]);writeFileSync(dir+'navigation.json',JSON.stringify(data.tree,null,2))
 }
 })
 await p.route('**/*',r=>{
 const u=new URL(r.request().url())
 if(u.origin==='http://localhost:3000'){u.hostname='127.0.0.1';u.port=process.env.QA_MODE==='discovery'?'3199':'3198';return r.continue({url:u.href})}
 if(u.origin==='http://green-valley-school.localhost:4300'&&!u.pathname.startsWith('/api/'))return r.continue()
 logs.push('blocked '+u.hostname);return r.abort()
 })
 mkdirSync(dir+'screenshots',{recursive:true})
 const txt=async()=>console.log((await p.locator('body').innerText()).slice(0,480))
 try{
 await p.goto('/school/dashboard')
 const email=p.locator('#school-email'),pwd=p.locator('#school-password'),submit=p.locator('button[type=submit]').first()
 await email.waitFor()
 await submit.click()
 expect(await email.evaluate((e:HTMLInputElement)=>e.validationMessage)).toBeTruthy()
 await expect(email).toHaveCSS('visibility','visible')
 expect(await email.evaluate((e:HTMLInputElement)=>e.validity.valueMissing)).toBe(true)
 await p.getByRole('button',{name:'Show password'}).click();await expect(pwd).toHaveAttribute('type','text');await p.getByRole('button',{name:'Hide password'}).click();await expect(pwd).toHaveAttribute('type','password')
 await email.fill('admin@qa.example.test')
 await pwd.fill('invalid-'+Date.now())
 await submit.click()
 await expect(p.locator('.auth-error')).toBeVisible()
 await pwd.fill(process.env.QA_PASSWORD!)
 await submit.click()
 await expect(p).toHaveURL(/school\/dashboard/)
 await expect(p.locator('header.toolbar')).toContainText('Green Valley School')
 await p.reload()
 await p.locator('#school-navigation a').first().waitFor()
 await shot(p,'dashboard')
 console.log('routes',routes.size)
 await txt()
 if(process.env.QA_MODE==='inspect'){
 await p.goto('/school/staff');await p.locator('.staff-main table').first().waitFor()
 await p.setViewportSize({width:360,height:800})
 console.log(await p.evaluate(()=>[...document.querySelectorAll('.staff-main *')].filter(e=>e.getBoundingClientRect().right>360).slice(0,8).map(e=>[e.tagName,e.className,e.getBoundingClientRect().right])))
 await p.goto('/school/website/appearance');await p.locator('h1').first().waitFor()
 await p.reload();await p.locator('h1').first().waitFor()
 console.log(logs.slice(-10));await p.setViewportSize({width:1440,height:900});await p.goto('/school/dashboard')
 }
 if(['all','headed','workflow','crud','fees'].includes(process.env.QA_MODE!))await workflow(p)
 await expect(p.locator('header.toolbar')).toContainText('School Admin')
 if(['all','discovery','visual'].includes(process.env.QA_MODE!))await discover(p,logs)
 }finally{console.log((await p.locator('body').innerText()).slice(-430));await shot(p,'last');writeFileSync(dir+'diagnostics.json',JSON.stringify(logs));console.log(logs.slice(0,10))}
})
