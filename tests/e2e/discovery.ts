import {Page,expect} from '@playwright/test'
import {readFileSync,writeFileSync} from 'node:fs'
import {routes} from '../../apps/api/src/navigation/registry'
type Node={label:string,route:string,children:Node[]}
export async function discover(p:Page,logs:string[]){
const pages=[];const nav=p.locator('#school-navigation')
const menus:Node[]=JSON.parse(readFileSync('qa-reports/navigation.json','utf8'))
const checks=menus.flatMap(m=>m.children.length?m.children.map(link=>({group:m.label,link})): [{group:'',link:m}])
for(const {group,link} of checks){
 const path=routes.find(v=>v.key===link.route)?.path
 const record={route:link.route,path,heading:'',status:'pending',issues:[] as string[],overflow:[] as number[]}
 const start=logs.length
 try{
 await p.setViewportSize({width:1440,height:900})
 const toggle=p.locator('.desktop-toggle')
 if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click()
 if(group){
 const parent=nav.getByRole('button',{name:group,exact:true})
 if(await parent.getAttribute('aria-expanded')!=='true')await parent.click()
 }
 const anchor=nav.getByRole('link',{name:link.label,exact:true})
 if(group||await anchor.count())await anchor.click()
 else{
 await p.locator('header.toolbar button[aria-label="School Admin"]').click()
 await p.locator('header.toolbar').getByRole('link',{name:link.label,exact:true}).click()
 }
 await expect.poll(()=>new URL(p.url()).pathname,{timeout:2200}).toBe('/school/'+path)
 const content=p.locator('school-shell router-outlet + *, .workspace router-outlet + *').first()
 const heading=p.locator('h1:visible,h2:visible,h3:visible').first()
 await heading.waitFor({timeout:3500})
 await p.locator('.spinner-border:visible').first().waitFor({state:'hidden',timeout:3500})
 record.heading=(await heading.innerText()).trim()
 expect(record.heading).toBeTruthy()
 await p.screenshot({path:'qa-reports/screenshots/pages/'+link.route+'.png'})
 for(const [width,height] of [[1920,1080],[1440,900],[1366,768],[1024,768],[768,1024],[390,844],[360,800]]){
 await p.setViewportSize({width,height})
 if(await p.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return document.documentElement.scrollWidth>innerWidth+1})){record.overflow.push(width);if(width===360)console.log(await p.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>362).slice(0,9).map(e=>[e.tagName,e.className,e.getBoundingClientRect().right])))}
 }
 record.status='opened'
 }catch(e){record.status='failed';await p.screenshot({path:'qa-reports/screenshots/failed/'+link.route+'.png'});console.log(link.route,new URL(p.url()).pathname,String(e).slice(0,95))}
 record.issues=logs.slice(start)
 pages.push(record);writeFileSync('qa-reports/pages.json',JSON.stringify(pages,null,2))
}
expect(pages.filter(v=>v.status!=='opened'||v.overflow.length||v.issues.length).map(v=>v.route)).toEqual([])
}