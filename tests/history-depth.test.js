import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {computeToolkit} from '../src/shared/toolkit.js';import {dailyCandles} from '../src/providers/crypto/binance.js';import {toWeekly} from '../src/shared/indicators.js';
test('NVDA weekly reproduces short-history discrepancy and restores the missing MACD vote',()=>{
 const {bars}=JSON.parse(fs.readFileSync(new URL('./fixtures/nvda-weekly-history.json',import.meta.url)));const full=computeToolkit(bars),short=computeToolkit(bars.slice(-105));
 assert.equal(short.historyStatus.macdReady,false);assert.equal(short.votes.at(-1).macd,0);assert.ok(Math.abs(short.hci.at(-1)-(-3.6256220729117876))<1e-8);
 assert.equal(full.historyStatus.macdReady,true);assert.equal(full.votes.at(-1).macd,-1);assert.ok(Math.abs(full.hci.at(-1)-(-4.8669577350567925))<1e-8);
});
test('Binance paginates past the 1000-bar limit and stops at listing history',async()=>{
 const rows=Array.from({length:2500},(_,i)=>[Date.UTC(2017,0,1)+i*86400000,'100','110','90','105','12',0,'999']);const calls=[];
 const b=await dailyCandles('BTCUSDT',3650,async url=>{const u=new URL(url);calls.push(u);const end=u.searchParams.has('endTime')?+u.searchParams.get('endTime'):Infinity;return rows.filter(x=>x[0]<=end).slice(-Number(u.searchParams.get('limit')));});
 assert.equal(calls.length,3);assert.equal(b.length,2500);assert.equal(b[0].d,'2017-01-01');assert.equal(b[0].v,12);assert.equal(new Set(b.map(x=>x.d)).size,2500);assert.ok(calls.every(u=>+u.searchParams.get('limit')<=1000));
});
test('weekly aggregation never substitutes zero for unavailable volume',()=>{
 const b=[{d:'2026-12-14',o:1,h:2,l:1,c:1.5,v:10},{d:'2026-12-15',o:1.5,h:3,l:1,c:2,v:NaN}];const w=toWeekly(b);assert.ok(Number.isNaN(w[0].v));assert.deepEqual([w[0].o,w[0].h,w[0].l,w[0].c],[1,3,1,2]);
});
