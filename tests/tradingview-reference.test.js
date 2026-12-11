import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {compareTradingView,parsePineLogs} from '../src/shared/parity.js';
const fixture=JSON.parse(fs.readFileSync(new URL('./fixtures/tradingview/pyth-spy-1d-partial.json',import.meta.url),'utf8'));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} != ${b}`);
test('actual user-provided TradingView readings confirm vote sum and 5-point display rescaling',()=>{for(const row of fixture.rows){near(row['Verify Raw'],['RSI','Stoch','BB','MACD'].reduce((sum,name)=>sum+row['Verify '+name+' vote'],0));near(row['Price Meter Value'],row['Verify Smoothed']/4*5);assert.equal(row['Verify Volume'],null);}});
test('actual consecutive TradingView readings confirm EMA(3) and Wilder ATR(14) recurrences',()=>{for(let i=1;i<fixture.rows.length;i++){const prev=fixture.rows[i-1],row=fixture.rows[i];near(row['Verify Smoothed'],.5*row['Verify Raw']+.5*prev['Verify Smoothed']);const tr=Math.max(row.high-row.low,Math.abs(row.high-prev.close),Math.abs(row.low-prev.close));near(row['Verify ATR'],(13*prev['Verify ATR']+tr)/14);}});
test('five reference rows cannot certify the engine without the preceding 1062 bars',()=>{const report=compareTradingView(fixture.rows);assert.equal(report.sourceWarmupVerified,false);assert.equal(report.volumeAvailable,false);assert.equal(report.wholeToolkitVerified,false);assert.ok(report.calculationMismatchCount>0);});

test('full user TradingView history matches every exported diagnostic across 1227 bars',async()=>{
 const {parsePineLogs,compareTradingView}=await import('../src/shared/parity.js');
 const text=fs.readFileSync(new URL('./fixtures/tradingview/pyth-spy-1d-full-logs.csv',import.meta.url),'utf8');
 const report=compareTradingView(parsePineLogs(text));
 assert.equal(report.rows,1227);assert.equal(report.sourceWarmupVerified,true);
 assert.equal(report.calculationMismatchCount,0);assert.deepEqual(report.missingFields,[]);
 assert.equal(report.volumeAvailable,false);assert.equal(report.wholeToolkitVerified,false);
});

test('TradingView MS-enabled history matches pending and confirmed signals on every bar',()=>{
 const rows=parsePineLogs(fs.readFileSync(new URL('./fixtures/tradingview/pyth-spy-1d-ms-logs.csv',import.meta.url),'utf8'));
 const report=compareTradingView(rows,{settings:{divergences:true}});
 assert.equal(report.rows,1227);assert.equal(report.sourceWarmupVerified,true);
 assert.equal(report.calculationMismatchCount,0);assert.deepEqual(report.missingFields,[]);
 for(const [field,count] of Object.entries({'Verify Bull Confirmed':20,'Verify Bear Confirmed':41,'Verify Bull Pending':32,'Verify Bear Pending':88})){
  assert.equal(rows.reduce((sum,row)=>sum+row[field],0),count);assert.equal(report.stats[field].mismatches,0);
 }
 assert.equal(report.wholeToolkitVerified,false);
});

test('Binance BTCUSDT volume history matches all exported diagnostics over 3403 bars',()=>{
 const rows=parsePineLogs(fs.readFileSync(new URL('./fixtures/tradingview/binance-btcusdt-1d-ms-logs.csv',import.meta.url),'utf8'));
 const report=compareTradingView(rows,{settings:{divergences:true}});
 assert.equal(report.rows,3403);assert.equal(report.sourceWarmupVerified,true);
 assert.equal(report.volumeAvailable,true);assert.equal(report.calculationMismatchCount,0);
 assert.equal(report.status,'exported-fields-match');assert.equal(report.wholeToolkitVerified,false);
});
