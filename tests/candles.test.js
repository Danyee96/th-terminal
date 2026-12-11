import test from 'node:test';
import assert from 'node:assert/strict';
import {noGapCandle,noGapCandles} from '../src/shared/candles.js';
test('no-gap candles join bodies through up and down gaps, retaining actual closes',()=>{
 const bars=[{d:'2026-12-01',o:99,h:102,l:98,c:100,v:10},{d:'2026-12-02',o:110,h:113,l:109,c:112,v:20},{d:'2026-12-03',o:90,h:92,l:87,c:88,v:30}];const original=structuredClone(bars),result=noGapCandles(bars);
 assert.equal(result[1].o,100);assert.equal(result[1].l,100);assert.equal(result[2].o,112);assert.equal(result[2].h,112);
 for(let i=0;i<result.length;i++){assert.equal(result[i].c,bars[i].c);assert.equal(result[i].v,bars[i].v);assert.equal(result[i].d,bars[i].d);assert.ok(result[i].h>=Math.max(result[i].o,result[i].c));assert.ok(result[i].l<=Math.min(result[i].o,result[i].c));}
 assert.deepEqual(bars,original);assert.deepEqual(noGapCandle(bars,2),result[2]);assert.deepEqual(result[0],bars[0]);
});
test('no-gap view uses the preceding bar even at a visible-range boundary and handles empty data',()=>{assert.deepEqual(noGapCandles([]),[]);const b=[{o:5,h:6,l:4,c:5.5},{o:7,h:8,l:6,c:7.5}];assert.equal(noGapCandle(b,1).o,5.5);assert.notEqual(noGapCandle(b,1),b[1]);});
