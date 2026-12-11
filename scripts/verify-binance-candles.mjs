/** Compare TradingView's BTCUSDT spot daily export with official Binance OHLCV. */
import fs from 'node:fs';
import {parsePineLogs,exportBars} from '../src/shared/parity.js';
const [file,out]=process.argv.slice(2);
if(!file)throw Error('Usage: node scripts/verify-binance-candles.mjs pine-logs.csv [report.json]');
const reference=exportBars(parsePineLogs(fs.readFileSync(file,'utf8'))),official=new Map();
let cursor=Date.parse(reference[0].time),end=Date.parse(reference.at(-1).time);
while(cursor<=end){
 const url=`https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1d&startTime=${cursor}&endTime=${end}&limit=1000`;
 const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error(`Binance ${response.status}: ${await response.text()}`);
 const rows=await response.json();if(!Array.isArray(rows))throw Error('Unexpected Binance response');
 if(!rows.length)break;
 for(const k of rows)official.set(k[0],{o:+k[1],h:+k[2],l:+k[3],c:+k[4],v:+k[5]});
 const next=rows.at(-1)[0]+86400000;if(next<=cursor)throw Error('Binance pagination did not advance');cursor=next;
}
const missing=[],mismatches=[];let compared=0,exactCandles=0;const maxRelativeDifference={o:0,h:0,l:0,c:0,v:0};const counts={o:0,h:0,l:0,c:0,v:0};
for(const b of reference){const actual=official.get(Date.parse(b.time));if(!actual){missing.push(b.time);continue;}compared++;if(Object.keys(counts).every(k=>actual[k]===b[k]))exactCandles++;for(const key of Object.keys(counts))if(b[key]!==0)maxRelativeDifference[key]=Math.max(maxRelativeDifference[key],Math.abs(actual[key]-b[key])/Math.abs(b[key]));for(const field of Object.keys(counts))if(actual[field]!==b[field]){counts[field]++;if(mismatches.length<50)mismatches.push({time:b.time,field,reference:b[field],actual:actual[field]});}}
const report={symbol:'BINANCE:BTCUSDT',interval:'1d',checkedAt:new Date().toISOString(),referenceRows:reference.length,compared,exactCandles,exactCandlePercent:compared?100*exactCandles/compared:0,maxRelativeDifference,missingCount:missing.length,missing:missing.slice(0,20),mismatchCounts:counts,firstMismatches:mismatches,exactMatch:missing.length===0&&Object.values(counts).every(n=>n===0),limitations:['Closed historical exchange candles only; this does not verify intrabar delivery, latency or other exchanges.']};
if(out)fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
