import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:process.platform==='darwin'?{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}:{})});
try{
 const page=await browser.newPage(),errors=[],legacy=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{const p=new URL(route.request().url()).pathname;if(p!=='/js/login.js'&&/^\/(js|shared)\//.test(p)){legacy.push(p);return route.fulfill({contentType:'application/javascript',body:'throw new Error("Old cached script loaded");'});}return route.continue();});
 await page.goto((process.env.BASE_URL||'http://localhost:3000')+'/login.html');await page.getByRole('button',{name:'Superadmin',exact:true}).click();await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.waitForURL('**/terminal');
 assert.match(await page.locator('script[type=module][src$="/js/app.js"]').getAttribute('src'),/^\/assets\/[a-f0-9]+\/js\/app.js$/);
 await page.locator('#nav-chart').click();await page.locator('[data-act=ch-super]').click();assert.equal(await page.locator('#chCard.sc-expanded').count(),1);
 await page.waitForFunction(()=>{const c=document.querySelector('#chCard');return getComputedStyle(c).position==='fixed';});
 assert.ok(await page.locator('link[data-superchart]').getAttribute('href').then(h=>/^\/assets\/[a-f0-9]+\/css\/superchart.css$/.test(h)));
 await page.locator('#chCard [data-sc-action=close]').click();await page.locator('#nav-toolkit').click();await page.locator('[data-tool=superchart]').click();assert.equal(await page.locator('.tk-workspace.sc-expanded').count(),1);await page.locator('.tk-workspace [data-sc-action=close]').click();assert.deepEqual(legacy,[]);assert.deepEqual(errors,[]);console.log('PASS: both Superchart buttons work while all unversioned JavaScript is stale/unusable');
}finally{await browser.close();}
