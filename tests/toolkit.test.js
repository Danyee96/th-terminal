import test from 'node:test';
import assert from 'node:assert/strict';
import {computeToolkit,toolkitVisible,TOOLKIT_DEFAULTS} from '../src/shared/toolkit.js';
const series=(n=360)=>Array.from({length:n},(_,i)=>{const c=100+i*.035+Math.sin(i*.19)*12+Math.sin(i*.047)*8;return {d:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),o:c-.4,h:c+1.2,l:c-1.4,c,v:1000};});
test('HCI is a bounded blend with configurable scale, smoothing and sensitivity',()=>{const b=series(),a=computeToolkit(b),scaled=computeToolkit(b,{scale:100}),smooth=computeToolkit(b,{smoothing:20}),high=computeToolkit(b,{sensitivity:'High'});for(let i=32;i<b.length;i++){assert.ok(Math.abs(a.hci[i])<=5);assert.ok(Math.abs(a.hci[i]*20-scaled.hci[i])<1e-10);}assert.notDeepEqual(a.hci,smooth.hci);assert.notDeepEqual(a.hci,high.hci);});
test('completed-bar zones and divergences do not change when unfinished candle changes',()=>{const b=series(),a=computeToolkit(b,{maxAtr:200,nearest:false}),changed=structuredClone(b);changed.at(-1).h+=100;changed.at(-1).l-=50;const c=computeToolkit(changed,{maxAtr:200,nearest:false});assert.deepEqual(a.divergences,c.divergences);assert.deepEqual(a.events,c.events);for(const d of a.divergences)assert.ok(d.b.i<b.length-1);});
test('Golden Zones use 0.618–0.786 of confirmed structural legs',()=>{const b=series(),a=computeToolkit(b,{goldenSwing:5});assert.ok(a.goldens.length);for(const z of a.goldens){assert.ok(z.confirmed<=b.length-2);assert.ok(z.high>z.low);const p=z.pivot;assert.equal(p.kind,z.side==='topside'?'low':'high');}assert.ok(computeToolkit(b,{topside:false,downside:false}).goldens.length===0);const history=computeToolkit(b,{goldenSwing:5,historical:true,historyCount:3});assert.ok(history.goldens.length>a.goldens.length);assert.ok(history.goldens.length<=8);const log=computeToolkit(b,{goldenSwing:5,log:true});assert.notDeepEqual(log.goldens,a.goldens);});
test('visibility applies both enabled flag and interval bounds',()=>{assert.equal(toolkitVisible(TOOLKIT_DEFAULTS,'D'),true);assert.equal(toolkitVisible({...TOOLKIT_DEFAULTS,daysMin:2},'D'),false);assert.equal(toolkitVisible({...TOOLKIT_DEFAULTS,visWeeks:false},'W'),false);assert.equal(toolkitVisible(TOOLKIT_DEFAULTS,'s',60),false);assert.equal(toolkitVisible(TOOLKIT_DEFAULTS,'tick'),true);});
test('zone controls affect retained levels and markers; invalidated zones do not retest',()=>{const b=series(),cfg={nearest:false,maxAtr:200,invert:false},a=computeToolkit(b,cfg);assert.ok(a.zones.length);assert.ok(a.zones.some(z=>z.invalid));for(const z of a.zones.filter(z=>z.invalid))assert.ok(z.end>=z.created);const noHistory=computeToolkit(b,{...cfg,invalidated:false});assert.ok(noHistory.zones.every(z=>!z.invalid));const nearest=computeToolkit(b,{nearestCount:1});assert.ok(nearest.zones.length<=2);assert.deepEqual(computeToolkit(b,{divergences:false}).divergences,[]);});
test('short and flat series do not create invalid geometry',()=>{assert.deepEqual(computeToolkit([]).zones,[]);for(const n of [1,10,100]){const b=series(n).map(x=>({...x,o:100,h:100,l:100,c:100}));const a=computeToolkit(b);assert.equal(a.goldens.length,0);assert.equal(a.divergences.length,0);assert.ok(a.hci.every(x=>Number.isNaN(x)||Number.isFinite(x)));}});
test('wick invalidation reacts to a pierce while close invalidation waits for a close',()=>{
 const b=[{o:100,c:100,h:101,l:99},{o:102,c:102,h:104,l:100},{o:101,c:101,h:102,l:100},{o:103,c:103,h:105,l:102},{o:104,c:104,h:106,l:103},{o:104,c:104,h:105,l:103}].map((x,i)=>({...x,d:`2025-01-0${i+1}`,v:100}));
 const opts={swing:1,nearest:false,maxAtr:200,invert:false,discovery:false},close=computeToolkit(b,{...opts,invalidation:'Close'}),wick=computeToolkit(b,{...opts,invalidation:'Wick'});
 assert.equal(close.zones.find(z=>z.from===1&&z.side==='seller').invalid,false);
 assert.equal(wick.zones.find(z=>z.from===1&&z.side==='seller').invalid,true);
 const inverted=computeToolkit(b,{...opts,invalidation:'Wick',invert:true});assert.equal(inverted.zones.find(z=>z.from===1).side,'buyer');assert.equal(inverted.zones.find(z=>z.from===1).inverted,true);
});
test('Golden Zone endpoints follow the documented ratios in linear and log space',()=>{
 const b=series(180),a=computeToolkit(b,{goldenSwing:5}),log=computeToolkit(b,{goldenSwing:5,log:true});
 for(const z of a.goldens){const p=z.pivot,opposite=p.kind==='low'?a.pivots.hi: a.pivots.lo;
  // Both pivot lengths are 5 here; find the preceding structural extreme.
  const pts=opposite.filter(x=>x.i<p.i);const start=pts.at(-1);assert.ok(start);
  const L=Math.min(p.p,start.p),H=Math.max(p.p,start.p),range=H-L;
  if(z.side==='topside'){assert.ok(Math.abs(z.low-(L+range*.618))<1e-9);assert.ok(Math.abs(z.high-(L+range*.786))<1e-9);}else{assert.ok(Math.abs(z.low-(H-range*.786))<1e-9);assert.ok(Math.abs(z.high-(H-range*.618))<1e-9);}
  const gz=log.goldens.find(x=>x.from===z.from&&x.side===z.side),expected=z.side==='topside'?Math.exp(Math.log(L)+(Math.log(H)-Math.log(L))*.618):Math.exp(Math.log(H)-(Math.log(H)-Math.log(L))*.786);assert.ok(Math.abs(gz.low-expected)<1e-9);
 }
});
