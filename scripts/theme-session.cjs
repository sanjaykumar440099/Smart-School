const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Use a test user. This exercises real sign-out and restores their initial choice.
module.exports = async function verify(page,school,login) {
  const role=school?'school-admin':'super-admin';
  const base=path.resolve('docs/theme-verification',role);
  const picker=page.locator('erp-theme:not(.branding-picker) .theme-trigger');
  const root=page.locator('html');
  const wait=ms=>page.waitForTimeout(ms);
  const capture=async(mode,n)=>{
    fs.mkdirSync(path.join(base,mode),{recursive:true});
    await page.screenshot({path:path.join(base,mode,n+'.png')});
  };
  const verifyMode=async (p,mode)=>{
    await p.waitForFunction(m=>document.documentElement.dataset.theme===m,mode,{timeout:8000});
    assert.equal(await p.locator('html').getAttribute('data-theme'),mode);
  };
  const pick=async n=>{
    const mode = ['DEFAULT','LIGHT','DARK','SYSTEM'][n] ?? n;
    await picker.click();
    await page.locator('erp-theme:not(.branding-picker) [data-mode="'+mode+'"]').click();
    await wait(700);
    await page.waitForFunction(()=>!document.querySelector('erp-theme:not(.branding-picker) .theme-trigger')?.disabled);
  };
  await login(page);
  await wait(800);
  const initial=await picker.getAttribute('data-selected');
  const log=[];
  try {
    await page.emulateMedia({colorScheme:'light'});
    await pick(3);
    await verifyMode(page,'light');
    await page.emulateMedia({colorScheme:'dark'});
    await verifyMode(page,'dark');
    log.push('system');
    const popup=page.waitForEvent('popup');
    await page.evaluate(()=>window.open(location.href,'_blank'));
    const second=await popup;
    await second.waitForSelector('.desktop-toggle');
    await wait(800);
    await pick(1);
    await verifyMode(second,'light');
    await pick(2);
    await verifyMode(second,'dark');
    await second.close();
    log.push('tab sync');
    await page.reload();
    await page.waitForSelector('.desktop-toggle');
    await wait(800);
    await verifyMode(page,'dark');
    assert.equal(await picker.getAttribute('data-selected'),'DARK');
    log.push('reload');
    await page.locator('.identity').click();
    await page.locator('.account-menu button').last().click();
    await page.waitForURL(/login/);
    await wait(2100);
    const guest=await picker.getAttribute('data-selected');
    for(const [n,mode] of [[2,'dark'],[1,'light']]){
      await pick(n);
      await verifyMode(page,mode);
      await capture(mode,'login');
    }
    await pick(guest);
    await login(page);
    await wait(900);
    await verifyMode(page,'dark');
    assert.equal(await picker.getAttribute('data-selected'),'DARK');
    log.push('logout and login');
    for(const [n,mode] of [[2,'dark'],[1,'light']]){
      await pick(n);
      await wait(1900);
      await page.selectOption('.toolbar .language','hi');
      await wait(600);
      await verifyMode(page,mode);
      assert.equal(await picker.getAttribute('aria-label'),'स्वरूप');
      await page.locator('.identity').click();
      await capture(mode,'hindi');
      await page.keyboard.press('Escape');
      await page.selectOption('.toolbar .language','en');
      await page.emulateMedia({media:'print'});
      await capture(mode,'print');
      await page.emulateMedia({media:'screen'});
    }
    log.push('Hindi, English, print');
    assert.ok(await root.getAttribute('data-theme'));
  } finally {
    fs.writeFileSync(path.join(base,'session.json'),JSON.stringify(log));
    if(await page.locator('.desktop-toggle').count())await pick(initial);
    await page.emulateMedia({colorScheme:null,media:'screen'});
  }
};
