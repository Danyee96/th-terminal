import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import os from 'node:os';import path from 'node:path';import {Market,packBars} from '../src/services/market.js';import {CryptoMarket} from '../src/services/crypto.js';import {computeStock} from '../src/shared/indicators.js';import {validBars} from '../src/lib/bars.js';import {createProvider} from '../src/providers/index.js';
const log={info(){},warn(){},error(){}};
const candles=(n=120)=>Array.from({length:n},(_,i)=>({d:new Date(Date.UTC(2025,0,1+i)).toISOString().slice(0,10),o:100+i,h:102+i,l:99+i,c:101+i,v:1000}));
test('failed history cannot create simulated prices; only real cache is retained',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'th-real-data-'));const config={cacheDir:dir,historyRefreshMin:60,historyYears:2,quotePollMs:1};const provider={id:'nasdaq',label:'Nasdaq',mode:'polling',history:async()=>{throw new Error('Unavailable')},quotes:async()=>[]};
 try{const market=new Market({provider,config,log});const s={tk:'TEST',bars:[],capB:0};market.stocks.set(s.tk,s);
 await fs.writeFile(path.join(dir,'TEST.json'),JSON.stringify({source:'simulated',fetchedAt:Date.now(),bars:candles()}));assert.equal(await market.loadHistory(s,{useCache:true}),false);assert.equal(s.bars.length,0);assert.equal(market.bootstrap().stocks.length,0);assert.deepEqual(market.status.unavailable,['TEST']);
 await fs.writeFile(path.join(dir,'TEST.json'),JSON.stringify({source:'nasdaq',fetchedAt:1,bars:candles()}));await market.loadHistory(s,{useCache:true});assert.equal(s.source,'nasdaq');assert.equal(s.historyStale,true);assert.equal(s.bars.length,120);
 const chosen=createProvider({provider:'simulated'},log);assert.equal(chosen.id,'nasdaq');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
test('quote ordering, accurate OHLC bounds and low-price precision',()=>{
 const market=new Market({provider:{id:'nasdaq',mode:'polling'},config:{},log});market.status.session='open';const d=new Date().toLocaleDateString('en-CA',{timeZone:'America/New_York'});const s={tk:'TEST',bars:[{d:'2020-01-01',o:90,h:110,l:85,c:100,v:100}],quote:{ts:100}};
 market.applyPrice(s,{price:120,open:130,ts:200});assert.equal(s.bars.length,1);assert.equal(s.bars[0].d,'2020-01-01');assert.equal(s.bars[0].h,110);assert.equal(s.bars[0].l,85);market.applyPrice(s,{price:10,ts:150});assert.equal(s.quote.price,120);
 const small={d:'2025-01-01',o:0.000012345678,h:0.000013345678,l:0.000011345678,c:0.000012345678,v:100};assert.equal(packBars([small])[0][4],small.c);
});
test('crypto returns use calendar-day periods and official candles preserve volume',()=>{
 const s={bars:candles(),pair:'BTCUSDT'};computeStock(s);const last=s.bars.at(-1).c;assert.equal(s.chgW,(last/s.bars.at(-8).c-1)*100);assert.equal(s.chgM,(last/s.bars.at(-31).c-1)*100);assert.equal(s.chg3M,(last/s.bars.at(-91).c-1)*100);
 const crypto=new CryptoMarket({config:{},log});const c={tk:'BTC',bars:[{d:new Date().toISOString().slice(0,10),o:1,h:3,l:1,c:2,v:0}]};crypto.applyCandle(c,{t:Date.now(),o:'100',h:'120',l:'95',c:'110',q:'987654',v:'12345'},Date.now());assert.deepEqual([c.bars[0].o,c.bars[0].h,c.bars[0].l,c.bars[0].c,c.bars[0].v],[100,120,95,110,12345]);
});
test('invalid market candles are excluded, not repaired with artificial values',()=>{const good=candles(2);assert.equal(validBars([...good,{...good[0],c:NaN},{...good[1],h:1}]).length,2);assert.equal(validBars([{d:'invalid',o:1,h:2,l:1,c:1}]).length,0);});

test('flat prices produce neutral conviction, not false oversold or golden-zone signals',()=>{const s={bars:candles().map(b=>({...b,o:100,h:100,l:100,c:100}))};computeStock(s);assert.ok(Number.isNaN(s.h));assert.equal(s.golden.inZone,false);assert.equal(s.setup.score,0);assert.equal(s.zone.status,'neutral');});
test('crypto ticker updates never invent a daily candle or replace official OHLCV',()=>{const crypto=new CryptoMarket({config:{},log}),c={tk:'BTC',bars:[{d:'2025-01-01',o:100,h:110,l:90,c:105,v:500}]},before=structuredClone(c.bars);crypto.applyPrice(c,200,Date.now());assert.deepEqual(c.bars,before);assert.equal(c.quote.price,200);});
test('crypto official base volume and prices retain precision on stream broadcast',()=>{const crypto=new CryptoMarket({config:{},log}),today=new Date().toISOString().slice(0,10),c={tk:'BTC',bars:[{d:today,o:1,h:2,l:1,c:1.5,v:0}]};crypto.coins.set(c.tk,c);crypto.applyCandle(c,{t:Date.now(),o:'0.0000000000012345',h:'0.0000000000013456',l:'0.0000000000011234',c:'0.0000000000012678',v:'123',q:'999999',x:true},1000);assert.equal(c.bars[0].v,123);let payload;crypto.on('quotes',p=>payload=p);crypto.flush();assert.equal(payload[0].bar.c,0.0000000000012678);assert.equal(c.lastBarClosed,true);crypto.applyCandle(c,{t:Date.now(),o:1,h:2,l:1,c:1.5,v:1},999);assert.equal(c.bars[0].v,123);});

test('missing volume stays unavailable and impossible calendar dates are rejected',()=>{
 const bars=validBars([{d:'2025-01-01',o:1,h:2,l:1,c:1.5},{d:'2025-02-30',o:1,h:2,l:1,c:1.5,v:100}]);
 assert.equal(bars.length,1);assert.ok(Number.isNaN(bars[0].v));assert.equal(packBars(bars)[0][5],null);
});
test('invalid crypto OHLCV and stale ticker events cannot corrupt official candles',()=>{
 const market=new CryptoMarket({config:{},log}),c={tk:'BTC',bars:[{d:'2026-12-01',o:100,h:120,l:90,c:110,v:500}],quote:{price:110,ts:200}},before=structuredClone(c.bars);
 const k={t:Date.UTC(2026,11,1),o:100,h:120,l:90,c:110,v:500};
 for(const invalid of [{...k,h:80},{...k,l:115},{...k,v:-1},{...k,v:undefined},{...k,t:NaN}])market.applyCandle(c,invalid,300);
 assert.deepEqual(c.bars,before);market.applyPrice(c,10,100);assert.equal(c.quote.price,110);
});

test('history refresh publishes latest candles and freshness, and overlapping refreshes are skipped',async()=>{
 const market=new Market({provider:{id:'nasdaq'},config:{},log});market.stocks.set('AMD',{tk:'AMD',bars:candles()});let release,calls=0;const pending=new Promise(r=>release=r);market.loadHistory=async s=>{calls++;await pending;s.bars.push({d:'2026-12-16',o:444.71,h:460.44,l:429.73,c:454.45,v:30251020});s.histAt=123;s.historyStale=false;return true;};let event;market.on('history',e=>event=e);const first=market.refreshHistories();await market.refreshHistories();assert.equal(calls,1);release();await first;assert.equal(event.bars.at(-1)[4],454.45);assert.equal(event.historyUpdatedAt,123);assert.equal(event.historyStale,false);assert.equal(market.refreshingHistories,false);
});
