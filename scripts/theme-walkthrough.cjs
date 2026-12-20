// Run from the repository root with two authorized test accounts.
const fs = require('node:fs');
const path = require('node:path');
const base = path.resolve('docs/theme-verification');
function audit() {
  const issues = new Set();
  const rgb = v => {
    const values=v.match(/[\d.]+/g)?.map(Number) || [];
    if(v.startsWith('color(srgb '))for(let i=0;i<3;i++)values[i]*=255;
    if(values.length===3)values.push(1);
    return values;
  };
  function luminance([r,g,b]) {
    const c = [r,g,b].map(n=> n<=10 ? n/3294.6 : ((n/255+0.055)/1.055)**2.4);
    return .05 + .2126*c[0]+.7152*c[1]+.0722*c[2];
  }
  if (document.documentElement.scrollWidth>innerWidth+1) issues.add('horizontal overflow');
  for (const el of document.querySelectorAll('body *')) {
    const box = el.getBoundingClientRect();
    if (!box.width || !box.height || box.top>innerHeight || box.bottom<0 || el.closest('school-website,.theme-preview')) continue;
    const style = getComputedStyle(el);
    const bg = rgb(style.backgroundColor);
    const key = el.tagName + '.' + String(el.className).split(' ')[0];
    if (style.visibility==='hidden' || +style.opacity===0) continue;
    if (box.width>95 && box.height>30 && document.documentElement.dataset.theme==='dark' && bg.slice(0,3).every(n=>n>235) && bg[3]===1) issues.add('pale '+key);
    if (el.matches('i.bi') && !getComputedStyle(el,'::before').content.replace(/none|""/g,'')) issues.add('missing icon '+el.className);
    if (![...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()) && !el.matches('i.bi')) continue;
    for(let p=el;p;p=p.parentElement) {
      const s=getComputedStyle(p);
      if (s.backgroundImage!=='none') break;
      const back=rgb(s.backgroundColor);
      if (back[3]===0) continue;
      if (back[3]!==1 || !/^(rgb|color\(srgb )/.test(s.backgroundColor)) break;
      const a=luminance(rgb(style.color)), b=luminance(back);
      const ratio=Math.max(a,b)/Math.min(a,b);
      if (ratio<(parseFloat(style.fontSize)>=24||(+style.fontWeight>=700 && parseFloat(style.fontSize)>=18.66)||el.matches('i.bi')?3:4.5))
        issues.add('contrast '+key+' '+style.color+' on '+s.backgroundColor);
      break;
    }
  }
  return [...issues];
}

async function check(page,school,schoolId) {
  const role=school?'school-admin':'super-admin';
  const errors=[];
  const log=[];
  const origin=new URL(page.url()).origin;
  const prefix=school?'/school/':'/platform/';
  const home=prefix+'dashboard';
  const file=path.join(base,role+'.json');
  const onError=e=>errors.push(e.message);
  const onMessage=m=>{ if(m.type()==='error')errors.push(m.text().slice(0,150)); };
  page.on('pageerror',onError);
  page.on('console',onMessage);
  page.setDefaultTimeout(12000);
  const pause=ms=>page.waitForTimeout(ms);
  async function snap(dir,name,mode) {
    const folder=path.join(base,dir,mode);
    fs.mkdirSync(folder,{recursive:true});
    await pause(260);
    await page.screenshot({path:path.join(folder,name+'.png'),animations:'disabled'});
    const effective=await page.locator('html').getAttribute('data-theme');
    log.push({name,dir,mode,effective,path:new URL(page.url()).pathname,issues:await page.evaluate(audit),errors:errors.splice(0)});
    fs.writeFileSync(file,JSON.stringify(log,null,2));
  }
  const visit=async route=>{
    if(page.url().startsWith(origin+prefix) && await page.locator('.desktop-toggle').count()) {
      await page.evaluate(url=>{
        history.pushState(null,'',url);
        window.dispatchEvent(new PopStateEvent('popstate'));
      },route);
    } else await page.goto(origin+route,{waitUntil:'domcontentloaded'});
    await page.locator('.desktop-toggle').waitFor({state:'attached'});
    await pause(530);
    if(!new URL(page.url()).pathname.startsWith(route))throw Error('Unexpected redirect from '+route);
    if(await page.locator('vite-error-overlay').count())throw Error('Build error');
  };
  await visit(home);
  const choice=page.locator('erp-theme:not(.branding-picker) .theme-trigger');
  await pause(400);
  const initial=await choice.getAttribute('data-selected');
  const routes=new Set([home]);
  async function collect(selector){
    for (const route of await page.locator(selector).evaluateAll(nodes=>nodes.map(a=>a.pathname)))
      if(route.startsWith(prefix))routes.add(route);
  }
  if(school){
    // The module search lists every permitted route, including nested items.
    const tree=await page.evaluate(()=>window.ng?.getComponent(document.querySelector('app-school-shell-component'))?.searchLinks().map(row=>row[0]));
    if(tree)for(const route of tree)routes.add(prefix+route);
    else {
      const toggle=page.locator('.desktop-toggle');
      if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
      for(let i=0;i<60;i++){
        const group=page.locator('aside button[aria-expanded=false]').first();
        if(!await group.count())break;
        await group.click();
      }
      await page.locator('.identity').click();
      await collect('aside a,.account-menu a');
    }
  }else{
    await collect('aside a');
    await page.locator('.identity').click();
    await collect('.account-menu a');
    await visit('/platform/navigation/dashboard');
    await collect('main a[href^="/platform/navigation"],a[href^="/platform/navigation/"]');
    await visit('/platform/schools');
    await collect('a[href="/platform/schools/register"]');
    routes.add('/platform/schools/'+schoolId);
    await visit('/platform/finance');
    await collect('a[href^="/platform/finance/"]');
  }
  try {
    for (const mode of ['dark','light']){
      await page.setViewportSize({width:1440,height:900});
      await visit(home);
      await choice.click();
      await page.locator('erp-theme:not(.branding-picker) [data-mode="'+mode.toUpperCase()+'"]').click();
      await pause(2200);
      for(const route of routes){
        try{
          await visit(route);
          await snap(role,route.slice(prefix.length).replaceAll('/','-')||'overview',mode);
          if(school && route==='/school/students'){
            const add=page.locator('button').filter({hasText:'Add student'}).first();
            if(await add.count()){
              await add.click();
              await snap(role,'student-form',mode);
              await page.locator('.modal-actions button').first().click();
            }
          }
          if(route.endsWith('/website-builder')){
            for (const tab of await page.locator('.studio > nav button').all()) {
              const label=(await tab.innerText()).trim();
              if(['Component Library','Layout Library','Media Library','Version History'].includes(label)){
                await tab.click();
                await snap(role,'builder-'+label.replaceAll(' ','-'),mode);
              }
            }
          }
          if(!school && route.endsWith(schoolId)){
            const tabs=page.locator('main .tabs button');
            for(const tab of await tabs.all()){
              await tab.click();
              await snap(role,'tab-'+(await tab.innerText()).replaceAll(' ','-'),mode);
            }
          }
        }catch(error){log.push({route,mode,failed:error.message.slice(0,180)})}
      }
      await visit(home);
      for(const width of [768,390]){
        await page.setViewportSize({width,height:844});
        await snap('mobile',role+'-'+width,mode);
        await page.locator('.mobile-toggle').click();
        await snap('mobile',role+'-drawer-'+width,mode);
        await page.keyboard.press('Escape');
        await page.locator('.identity').click();
        await snap('mobile',role+'-profile-'+width,mode);
        await page.keyboard.press('Escape');
      }
    }
  } finally {
    await page.setViewportSize({width:1440,height:900});
    await visit(home);
    await choice.click();
    await page.locator('erp-theme:not(.branding-picker) [data-mode="'+initial+'"]').click();
    await pause(900);
    page.off('pageerror',onError);
    page.off('console',onMessage);
    fs.writeFileSync(file,JSON.stringify(log,null,2));
  }
  return log;
}
module.exports=check;
if(require.main===module)(async()=>{
  if(!process.env.SCHOOL_ID) throw Error('Set SCHOOL_ID for the school workspace.');
  const {chromium}=require('../apps/mobile/node_modules/playwright');
  const browser=await chromium.launch({channel:'chrome',headless:!process.env.HEADED});
  try{
    for(const school of [false,true]){
      const page=await browser.newPage({viewport:{width:1440,height:900}});
      const k=school?'school':'platform';
      const login=async t=>{
        await t.goto(school?'http://green-valley-school.localhost:4300/login':'http://localhost:4200/platform/login');
        await t.fill('#'+k+'-email',process.env[k.toUpperCase()+'_EMAIL']);
        await t.fill('#'+k+'-password',process.env[k.toUpperCase()+'_PASSWORD']);
        await t.click('button[type=submit]');
        await t.waitForSelector('.desktop-toggle');
      };
      await require('./theme-session.cjs')(page,school,login);
      const rows=await check(page,school,process.env.SCHOOL_ID);
      if(rows.some(r=>r.failed||r.effective!==r.mode||r.errors.length||r.issues.length))process.exitCode=1;
    }
  }finally{await browser.close()}
})();
