/** Broad input/engine health audit. Does not certify TradingView parity. */
import fs from 'node:fs';
import {validBars} from '../src/lib/bars.js';
import {UNIVERSE} from '../src/universe.js';
import {COINS} from '../src/crypto/universe.js';
import {createNasdaqProvider} from '../src/providers/nasdaq.js';
import {dailyCandles} from '../src/providers/crypto/binance.js';
import {mapLimit} from '../src/lib/http.js';
import {toWeekly} from '../src/shared/indicators.js';
import {computeToolkit} from '../src/shared/toolkit.js';
const provider=createNasdaqProvider(),today=new Date().toISOString().slice(0,10);
const variants=[{}, {divergences:true}, {sensitivity:'Low',smoothing:10}, {sensitivity:'High',smoothing:1}, {invalidation:'Wick',invert:false,invalidated:true}, {topside:true,downside:true,historical:true,log:false}];
const items=[...UNIVERSE.map(x=>({...x,market:'stocks'})),...COINS.map(x=>({...x,market:'crypto'}))];
const results=await mapLimit(items,4,async item=>{
 try{
 const raw=item.market==='stocks'?await provider.history(item.tk,{years:20}):await dailyCandles(item.pair,3650);
 const providerBars=raw.filter(b=>b.d<today),bars=validBars(providerBars);let previous='';const issues=[];
 for(const b of providerBars){if(b.d<=previous)issues.push('unordered/duplicate '+b.d);previous=b.d;
 if(![b.o,b.h,b.l,b.c,b.v].every(Number.isFinite)||b.v<0||b.h<Math.max(b.o,b.c)||b.l>Math.min(b.o,b.c)||b.l<=0)issues.push('invalid OHLCV '+b.d);}
 const checks=variants.map(settings=>{const t=computeToolkit(bars,{...settings,lastBarClosed:true});return {settings,lastMeter:t.hci.at(-1),finiteMeter:Number.isFinite(t.hci.at(-1)),bounded:t.hci.every(v=>!Number.isFinite(v)||Math.abs(v)<=5+1e-10),zones:t.allZones.length,signals:t.divergences.length};});
 const weekly=toWeekly(bars),wt=computeToolkit(weekly,{lastBarClosed:true});
 return {sourceIssues:issues,rejectedCandles:providerBars.length-bars.length,weekly:{bars:weekly.length,meter:wt.hci.at(-1),historyStatus:wt.historyStatus},symbol:item.tk,market:item.market,source:item.market==='stocks'?'nasdaq':'binance',rows:bars.length,first:bars[0]?.d,last:bars.at(-1)?.d,issues,checks,healthPassed:bars.length>=200&&checks.every(x=>x.finiteMeter&&x.bounded),tradingViewCompared:false};
 }catch(e){return {symbol:item.tk,market:item.market,error:e.message,healthPassed:false,tradingViewCompared:false};}
});
const report={checkedAt:new Date().toISOString(),scope:'Input validation and engine stability only; no per-symbol TradingView reference supplied.',symbols:results.length,passed:results.filter(x=>x.healthPassed).length,failed:results.filter(x=>!x.healthPassed).length,results};
fs.writeFileSync(process.argv[2]||'/private/tmp/ta-universe-audit.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({symbols:report.symbols,passed:report.passed,failed:report.failed,failures:results.filter(x=>!x.healthPassed)},null,2));
