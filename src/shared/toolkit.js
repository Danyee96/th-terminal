/**
 * TA Toolkit rules ported from the user-supplied Pine Script v6 (© fluxchart).
 * This Source Code Form is subject to the Mozilla Public License, v. 2.0.
 * If a copy of the MPL was not distributed with this file, You can obtain one
 * at https://mozilla.org/MPL/2.0/.
 * Rendering and terminal adapters are separate from the source calculations.
 */
import {ema,sma,stdev,rsi,atr as pineATR,pivotAt,clamp} from './pine-math.js';
export const TOOLKIT_DEFAULTS=Object.freeze({zones:true,swing:5,invalidation:'Close',nearest:true,nearestCount:5,maxAtr:15,mergeBars:100,invert:true,invalidated:false,discovery:true,buyer:'#089981',seller:'#f23645',zoneOpacity:30,retest:false,breakLabels:false,meter:true,offset:25,scale:5,sensitivity:'Balanced',smoothing:3,oversold:'#21c55d',overbought:'#ef4444',heat:true,divergences:false,maxPivot:120,turn:3,connecting:false,goldenSwing:15,topside:false,downside:false,topFill:'#ff9800',topBorder:'#ff9800',bottomFill:'#fdd835',bottomBorder:'#fdd835',goldOpacity:20,historical:false,historyCount:3,log:true,extend:20,hciValue:false,hciColor:'#d6d6d6',hciWidth:1,hciLine:'Solid',hciPlot:'Line',boxes:true,paneLabels:true,lines:true,precision:'Default',priceLabels:true,statusValues:true,statusInputs:true,visTicks:true,visSeconds:true,secondsMin:1,secondsMax:59,visMinutes:true,minutesMin:1,minutesMax:59,visHours:true,hoursMin:1,hoursMax:24,visDays:true,daysMin:1,daysMax:366,visWeeks:true,weeksMin:1,weeksMax:52,visMonths:true,monthsMin:1,monthsMax:12,visRanges:true});

export const TOOLKIT_VERSION=2;
export function normalizeToolkitSettings(options={}){
 const cfg={...TOOLKIT_DEFAULTS,...options};
 const limits={swing:[2,100],nearestCount:[1,20],mergeBars:[1,5000],offset:[-500,493],smoothing:[1,10],maxPivot:[5,1000],turn:[1,50],goldenSwing:[2,200],historyCount:[1,10],extend:[0,500]};
 for(const [key,[lo,hi]] of Object.entries(limits))cfg[key]=Number.isFinite(Number(cfg[key]))?clamp(Math.round(Number(cfg[key])),lo,hi):TOOLKIT_DEFAULTS[key];
 cfg.maxAtr=Number.isFinite(Number(cfg.maxAtr))?Number(cfg.maxAtr):15;cfg.scale=Number(cfg.scale)===1?1:5;cfg.sensitivity=['Low','Balanced','High'].includes(cfg.sensitivity)?cfg.sensitivity:'Balanced';cfg.invalidation=cfg.invalidation==='Wick'?'Wick':'Close';return cfg;
}
export function toolkitHCI(b,options={}){
 const cfg=normalizeToolkitSettings(options),c=b.map(x=>x.c),R=rsi(c,14);
 const stochastic=R.map((v,i)=>{const window=R.slice(Math.max(0,i-13),i+1).filter(Number.isFinite);if(!Number.isFinite(v)||!window.length)return NaN;const low=Math.min(...window),high=Math.max(...window);return high===low?NaN:100*(v-low)/(high-low);});
 const K=sma(stochastic,3),fast=ema(c,12),slow=ema(c,26),macd=fast.map((v,i)=>v-slow[i]),signal=ema(macd,9),hist=macd.map((v,i)=>v-signal[i]),histSd=stdev(hist,100),basis=sma(c,20),sd=stdev(c,20);
 const [rd,st,bb,mc]=cfg.sensitivity==='Low'?[25,40,.50,2.5]:cfg.sensitivity==='High'?[15,25,.30,1.5]:[20,30,.40,2];
 const votes=c.map((v,i)=>{const dev=2*sd[i],pct=dev>0?(v-(basis[i]-dev))/(2*dev):.5;return {rsi:clamp((R[i]-50)/rd,-1,1),stoch:clamp((K[i]-50)/st,-1,1),bb:clamp((pct-.5)/bb,-1,1),macd:histSd[i]>0?clamp(hist[i]/(mc*histSd[i]),-1,1):0};});
 const raw=votes.map(v=>v.rsi+v.stoch+v.bb+v.macd),smoothed=ema(raw,cfg.smoothing);
 return {historyStatus:{bars:b.length,requiredBars:133,macdReady:Number.isFinite(histSd.at(-1))},hci:smoothed.map(v=>v/4*cfg.scale),raw,smoothed,votes,atr:pineATR(b,14),heatTop:ema(b.map(x=>x.h),3),heatBottom:ema(b.map(x=>x.l),3)};
}
export function goldenLevel(lo,hi,ratio,up,log){return log&&lo>0&&hi>0?Math.exp(up?Math.log(hi)-(Math.log(hi)-Math.log(lo))*ratio:Math.log(lo)+(Math.log(hi)-Math.log(lo))*ratio):up?hi-(hi-lo)*ratio:lo+(hi-lo)*ratio;}
/** Caller declares whether the latest bar is complete. No date-dependent math. */
export function computeToolkit(b,options={}){
 const cfg=normalizeToolkitSettings(options),n=b.length,meter=toolkitHCI(b,cfg),{hci,atr}=meter;
 const result={...meter,zones:[],allZones:[],divergences:[],pendingSignals:[],goldens:[],allGoldens:[],events:[],pivots:{hi:[],lo:[]},goldenPivots:{hi:[],lo:[]}};
 if(!n)return result;
 const end=cfg.lastBarClosed?n:n-1,highs=b.map(x=>x.h),lows=b.map(x=>x.l),volumes=b.map(x=>Number.isFinite(x.v)?x.v:NaN),volMean=sma(volumes,50);
 let zones=[],lastHigh=null,lastLow=null,anchor=null,lastFib=-100000,zoneId=0,meterState=0;
 const refs={bull:null,bear:null},pending={bull:null,bear:null},divs=[],events=[];
 let gzHigh=null,gzLow=null,upLeg=null,downLeg=null;const upHistory=[],downHistory=[];
 const finite=v=>Number.isFinite(v),mid=z=>(z.high+z.low)/2;
 function newZone(price,width,side,i,source){zones.unshift({id:++zoneId,side,low:price-width,high:price+width,from:i,created:i,touches:1,invalid:false,inverted:false,source,retests:[]});if(zones.length>100)zones.pop();events.push({type:'new-zone',i,p:price,side,zoneId,source});}
 function candidate(price,side,i,source,category){const a=atr[i];const low=price-a*.1,high=price+a*.1;
  // The original merges any overlapping signal, including opposite-side signals.
  const z=zones.find(z=>!z.invalid&&i-z.created<=cfg.mergeBars&&high>=z.low&&low<=z.high&&Math.max(z.high,high)-Math.min(z.low,low)<=a*.8);
  if(z){z.high=Math.max(z.high,high);z.low=Math.min(z.low,low);z.touches++;return;}
  // waitConf is hardcoded false in the supplied script: volume/liquidity only merge.
  if(category==='S/R')newZone(price,a*.1,side,i,source);
 }
 for(let i=0;i<end;i++){
  const bar=b[i],a=atr[i],ph=pivotAt(highs,i,cfg.swing,true),pl=pivotAt(lows,i,cfg.swing,false),gph=pivotAt(highs,i,cfg.goldenSwing,true),gpl=pivotAt(lows,i,cfg.goldenSwing,false);
  if(ph){result.pivots.hi.push(ph);if(lastHigh&&Math.abs(ph.p-lastHigh.p)<=a*.25)candidate((ph.p+lastHigh.p)/2,'seller',i,'Equal Highs','Liquidity');lastHigh=ph;candidate(ph.p,'seller',i,'S/R','S/R');}
  if(pl){result.pivots.lo.push(pl);if(lastLow&&Math.abs(pl.p-lastLow.p)<=a*.25)candidate((pl.p+lastLow.p)/2,'buyer',i,'Equal Lows','Liquidity');lastLow=pl;anchor={...pl};candidate(pl.p,'buyer',i,'S/R','S/R');}
  if(anchor&&bar.l<anchor.p)anchor={i,p:bar.l};
  const vph=pivotAt(volumes,i,3,true);if(vph&&vph.p>volMean[vph.i]*1.5)candidate((b[vph.i].h+b[vph.i].l)/2,null,i,'High-Volume Area','Volume');
  // Pine ta.highest(high, 200)[1] requires 200 completed prior bars.
  if(cfg.discovery&&anchor&&i>=200){const priorHigh=Math.max(...highs.slice(Math.max(0,i-200),i));if(bar.c>priorHigh&&i-lastFib>100){const leg=priorHigh-anchor.p;if(leg>0){for(const f of [1.272,1.618,2.618]){const price=anchor.p+leg*f;if(price>bar.c+a*.5&&!zones.some(z=>!z.invalid&&price>=z.low-a*.5&&price<=z.high+a*.5))newZone(price,a*.15,'seller',i,'Fib '+f);}lastFib=i;events.push({type:'discovery',i,p:bar.c});}}}
  zones=zones.filter(z=>{
   if(finite(a)&&Math.abs(mid(z)-bar.c)>a*cfg.maxAtr)return false;
   if(z.invalid)return cfg.invalidated;
   const seller=z.side==='seller',broken=seller?(cfg.invalidation==='Wick'?bar.h:bar.c)>z.high:(cfg.invalidation==='Wick'?bar.l:bar.c)<z.low;
   if(i<=z.created)return true;
   if(broken){events.push({type:'break',i,p:bar.c,side:z.side,zoneId:z.id});if(cfg.invert&&!z.inverted){z.priorSide=z.side;z.breakAt=i;z.side=seller?'buyer':'seller';z.inverted=true;z.created=i;}else if(cfg.invalidated){z.invalid=true;z.end=i;z.breakAt??=i;z.created=i;}else return false;}
   else if(seller?bar.h>=z.low&&bar.c<z.low:bar.l<=z.high&&bar.c>z.high){z.retests.push({i,side:z.side});events.push({type:'retest',i,p:bar.c,side:z.side,zoneId:z.id});}
   return true;
  });
  // A candidate is confirmed or discarded by the next completed candle.
  for(const type of ['bull','bear']){const p=pending[type];if(p&&i>p.b.i){if(type==='bull'?bar.c>p.close:bar.c<p.close){const d={...p,confirmed:i};divs.push(d);if(divs.length>40)divs.shift();events.push({type:'momentum',direction:type,i,p:p.b.p,signalBar:p.b.i});}else if(refs[type])refs[type].used=false;pending[type]=null;}}
  if(pl)refs.bull={...pl,h:hci[pl.i],used:false};if(ph)refs.bear={...ph,h:hci[ph.i],used:false};
  if(cfg.divergences)for(const type of ['bull','bear']){const ref=refs[type],bull=type==='bull';if(!ref||ref.used||pending[type]||i-ref.i>cfg.maxPivot||!finite(hci[i]))continue;const broken=bull?bar.l<ref.p:bar.h>ref.p,turn=hci[i-cfg.turn],improving=bull?(hci[i]>ref.h||hci[i]>turn):(hci[i]<ref.h||hci[i]<turn);if(broken&&improving){ref.used=true;pending[type]={type,a:{i:ref.i,p:ref.p,h:ref.h},b:{i,p:bull?bar.l:bar.h,h:hci[i]},close:bar.c,status:'pending'};}}
  if(gph){result.goldenPivots.hi.push(gph);if(!gzHigh||gph.p>gzHigh.p||(gzLow&&gph.i>gzLow.i))gzHigh=gph;}
  if(gpl){result.goldenPivots.lo.push(gpl);if(!gzLow||gpl.p<gzLow.p||(gzHigh&&gpl.i>gzHigh.i))gzLow=gpl;}
  if(gzLow&&gzHigh&&gzLow.i>gzHigh.i){if(!upLeg||upLeg.from!==gzLow.i){if(upLeg){upHistory.unshift({...upLeg});upHistory.splice(10);}let hiIndex=i;for(let j=Math.max(0,i-cfg.goldenSwing);j<=i;j++)if(b[j].h>=b[hiIndex].h)hiIndex=j;upLeg={lo:gzLow.p,hi:b[hiIndex].h,from:gzLow.i,endBar:hiIndex,confirmed:i,up:true};}else if(bar.h>upLeg.hi){upLeg.hi=bar.h;upLeg.endBar=i;}}
  if(gzHigh&&gzLow&&gzHigh.i>gzLow.i){if(!downLeg||downLeg.from!==gzHigh.i){if(downLeg){downHistory.unshift({...downLeg});downHistory.splice(10);}let loIndex=i;for(let j=Math.max(0,i-cfg.goldenSwing);j<=i;j++)if(b[j].l<=b[loIndex].l)loIndex=j;downLeg={lo:b[loIndex].l,hi:gzHigh.p,from:gzHigh.i,endBar:loIndex,confirmed:i,up:false};}else if(bar.l<downLeg.lo){downLeg.lo=bar.l;downLeg.endBar=i;}}
  const state=meter.smoothed[i]>=3.5?1:meter.smoothed[i]<=-3.5?-1:Math.abs(meter.smoothed[i])<3?0:meterState;
  if(state!==meterState){if(state)events.push({type:'meter-extreme',i,direction:state>0?'bear':'bull',p:hci[i]});meterState=state;}
 }
 // Source pivot/candidate creation is not guarded by barstate.isconfirmed.
 // Recompute the provisional final bar from committed history on each call.
 if(!cfg.lastBarClosed){const i=n-1,a=atr[i],ph=pivotAt(highs,i,cfg.swing,true),pl=pivotAt(lows,i,cfg.swing,false),eventStart=events.length;
  if(ph){if(lastHigh&&Math.abs(ph.p-lastHigh.p)<=a*.25)candidate((ph.p+lastHigh.p)/2,'seller',i,'Equal Highs','Liquidity');candidate(ph.p,'seller',i,'S/R','S/R');}
  if(pl){if(lastLow&&Math.abs(pl.p-lastLow.p)<=a*.25)candidate((pl.p+lastLow.p)/2,'buyer',i,'Equal Lows','Liquidity');candidate(pl.p,'buyer',i,'S/R','S/R');}
  const vph=pivotAt(volumes,i,3,true);if(vph&&vph.p>volMean[vph.i]*1.5)candidate((b[vph.i].h+b[vph.i].l)/2,null,i,'High-Volume Area','Volume');
  for(let j=eventStart;j<events.length;j++)events[j].provisional=true;
 }
 const price=b[n-1].c;
 result.allZones=zones;result.zones=cfg.nearest?zones.filter(z=>{const above=mid(z)>price,dist=Math.abs(mid(z)-price);return zones.filter(other=>(mid(other)>price)===above&&Math.abs(mid(other)-price)<dist).length<cfg.nearestCount;}):zones;
 function project(leg){if(!leg||leg.hi<=leg.lo)return null;const p618=goldenLevel(leg.lo,leg.hi,.618,leg.up,cfg.log),p786=goldenLevel(leg.lo,leg.hi,.786,leg.up,cfg.log);let breakAt=null;for(let i=Math.max(leg.endBar,n-1-500);i<n;i++)if(leg.up?b[i].c<p786:b[i].c>p786){breakAt=i;break;}
 return {...leg,side:leg.up?'downside':'topside',low:Math.min(p618,p786),high:Math.max(p618,p786),breakAt,right:breakAt===null?n-1+cfg.extend:breakAt+5,pivot:{i:leg.endBar,p:leg.up?leg.hi:leg.lo,kind:leg.up?'high':'low'}};}
 const up=[upLeg,...(cfg.historical?upHistory.slice(0,cfg.historyCount):[])].map(project).filter(Boolean),down=[downLeg,...(cfg.historical?downHistory.slice(0,cfg.historyCount):[])].map(project).filter(Boolean);
 result.allGoldens=[...up,...down];result.goldens=[...(cfg.downside?up:[]),...(cfg.topside?down:[])];result.divergences=divs.map(d=>({...d,status:'confirmed'}));result.pendingSignals=Object.values(pending).filter(Boolean);result.events=events;return result;
}
export function toolkitVisible(cfg,unit,multiple=1){const name={D:'Days',W:'Weeks',M:'Months',H:'Hours',m:'Minutes',s:'Seconds',tick:'Ticks',range:'Ranges'}[unit];if(!name||!cfg['vis'+name])return false;const k=name.toLowerCase();return cfg[k+'Min']==null||(multiple>=cfg[k+'Min']&&multiple<=cfg[k+'Max']);}
