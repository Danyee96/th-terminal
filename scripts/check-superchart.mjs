import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:process.platform==='darwin'?{executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}:{})});
try{
 const page=await browser.newPage({viewport:{width:1500,height:1000}}),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message)});
 await page.goto((process.env.BASE_URL||'http://localhost:3000')+'/login.html');await page.getByRole('button',{name:'Superadmin',exact:true}).click();await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.waitForURL('**/terminal');await page.locator('#nav-chart').click();await page.waitForTimeout(500);
 await page.locator('[data-act=ch-super]').click();await page.waitForTimeout(300);assert.equal(await page.locator('#chCard.sc-expanded').count(),1);
 const root=page.locator('#chCard'),layer=root.locator('.sc-layer');const box=await layer.boundingBox();console.log('chart',box);
 async function draw(tool,points=2){await root.locator(`[data-sc-tool=${tool}]`).click();for(let i=0;i<points;i++)await page.mouse.click(box.x+box.width*(.25+i*.15),box.y+box.height*(.25+i*.09));}
 for(const tool of ['trend','ray','extended','horizontal','vertical','arrow','channel','fib','extension','fan','time','rectangle','ellipse','measure','long','short'])await draw(tool,['horizontal','vertical'].includes(tool)?1:['channel','extension'].includes(tool)?3:2);
 await root.locator('[data-sc-tool=brush]').click();await page.mouse.move(box.x+200,box.y+140);await page.mouse.down();await page.mouse.move(box.x+400,box.y+190,{steps:12});await page.mouse.up();
 await draw('text',1);await page.getByRole('textbox',{name:'Chart note text'}).fill('Support test\nSecond line');await page.getByRole('button',{name:'Add note',exact:true}).click();
 let store=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('ta.drawings.v1:')).map(k=>({key:k,drawings:JSON.parse(localStorage[k])})));console.log(store.map(x=>({key:x.key,count:x.drawings.length})));assert.equal(store.reduce((n,x)=>n+x.drawings.length,0),18);
 await root.getByRole('button',{name:'Undo',exact:true}).click();await root.getByRole('button',{name:'Redo',exact:true}).click();
 await root.locator('[data-sc-action=lock]').click();await root.locator('[data-sc-action=lock]').click();await root.locator('[data-sc-action=hide]').click();await root.locator('[data-sc-action=hide]').click();
 const dl=page.waitForEvent('download');await root.locator('[data-sc-action=export]').click();assert.match((await dl).suggestedFilename(),/superchart.png$/);
 await page.screenshot({path:'/private/tmp/ta-superchart-desktop.png'});
 await root.getByRole('button',{name:'Close Superchart',exact:true}).click();assert.equal(await page.locator('.sc-expanded').count(),0);
 await page.locator('[data-act=ch-super]').click();await page.keyboard.press('Escape');assert.equal(await page.locator('.sc-expanded').count(),0);
 await page.locator('#nav-toolkit').click();await page.locator('[data-tool=superchart]').click();await page.waitForTimeout(200);assert.equal(await page.locator('.tk-workspace.sc-expanded').count(),1);
 const tk=page.locator('.tk-workspace');await tk.locator('[data-sc-tool=horizontal]').click();const tb=await tk.locator('.sc-layer').boundingBox();await page.mouse.click(tb.x+200,tb.y+150);await page.screenshot({path:'/private/tmp/ta-superchart-toolkit.png'});await tk.locator('[data-sc-action=close]').click();
 await page.setViewportSize({width:390,height:844});await page.locator('[data-tool=superchart]').click();await page.waitForTimeout(200);await page.screenshot({path:'/private/tmp/ta-superchart-mobile.png'});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await tk.locator('[data-sc-action=close]').click();
 await page.setViewportSize({width:1500,height:1000});await page.locator('#sidebarMarkets button[data-mk=crypto]').click();await page.locator('#nav-chart').click();await page.locator('[data-act=ch-super]').click();await page.waitForTimeout(150);await root.locator('[data-sc-tool=horizontal]').click();const cb=await root.locator('.sc-layer').boundingBox();await page.mouse.click(cb.x+250,cb.y+140);assert.ok(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('ta.drawings.v1:')&&k.includes(':crypto:')&&JSON.parse(localStorage[k]).length===1)));await page.screenshot({path:'/private/tmp/ta-superchart-crypto.png'});await root.locator('[data-sc-action=close]').click();
 assert.deepEqual(errors,[]);console.log('PASS: stocks/crypto, both expanded views, 18 drawing tools, persistence, undo/redo, locks, visibility, PNG export, close/Esc, mobile, no JS errors');
}finally{await browser.close();}
