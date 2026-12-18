import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';
import {createYahooProvider} from '../src/providers/yahoo.js';import {Market} from '../src/services/market.js';
test('stock search filters unsupported markets and resolves exact US tickers',async()=>{
 const provider=createYahooProvider(async url=>url.includes('/search?')?{quotes:[{symbol:'WDC',longname:'Western Digital',quoteType:'EQUITY',exchange:'NMS'},{symbol:'BTC-USD',quoteType:'CRYPTOCURRENCY',exchange:'CCC'},{symbol:'SHOP.TO',quoteType:'EQUITY',exchange:'TOR'}]}:{chart:{result:[{meta:{symbol:'WDC',longName:'Western Digital',instrumentType:'EQUITY',exchangeName:'NMS'}}]}});
 assert.deepEqual((await provider.search('Western Digital')).map(x=>x.tk),['WDC']);assert.equal((await provider.lookup('WDC')).name,'Western Digital');
 const fallback=createYahooProvider(async url=>{if(url.includes('/search?'))throw Error('Search down');return {chart:{result:[{meta:{symbol:'WDC',instrumentType:'EQUITY',exchangeName:'NMS'}}]}};});assert.equal((await fallback.search('WDC'))[0].tk,'WDC');
 const overseas=createYahooProvider(async()=>({chart:{result:[{meta:{symbol:'SHOP.TO',instrumentType:'EQUITY',exchangeName:'TOR'}}]}}));await assert.rejects(overseas.lookup('SHOP.TO'),/supported US/);
});
test('on-demand stock loading deduplicates history, persists metadata and rejects unusable histories',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ta-symbol-'));let calls=0;
 const bars=Array.from({length:80},(_,i)=>({d:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),o:100,h:102,l:99,c:101,v:1000}));
 const provider={id:'yahoo',lookup:async tk=>({tk,name:tk==='WDC'?'Western Digital':tk,sector:'Other',themes:[]}),history:async tk=>{calls++;await new Promise(r=>setTimeout(r,10));return tk==='SHORT'?bars.slice(0,3):bars;}};
 const market=new Market({provider,config:{cacheDir:dir,historyYears:20,historyRefreshMin:15,quotePollMs:15000},log:{warn(){}}});
 try{const [a,b]=await Promise.all([market.addSymbol('WDC'),market.addSymbol('WDC')]);assert.equal(a,b);assert.equal(calls,1);assert.equal(market.bootstrap().stocks[0].tk,'WDC');assert.equal(market.computed()[0].tk,'WDC');assert.equal((JSON.parse(await fs.readFile(path.join(dir,'_symbols.json'))))[0].tk,'WDC');
 await assert.rejects(market.addSymbol('../secret'),/valid stock/);await assert.rejects(market.addSymbol('SHORT'),/History unavailable/);assert.equal(market.stocks.has('SHORT'),false);assert.deepEqual(market.status.unavailable,[]);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
