/** Screenshot-specified TA Toolkit behavior. HCI vote normalization and zone widths
 * are inferred because the original Pine source was not supplied. */
import { ema, sma, rsi, pivots, clamp } from './indicators.js';
export const TOOLKIT_DEFAULTS=Object.freeze({zones:true,swing:5,invalidation:'Close',nearest:true,nearestCount:5,maxAtr:15,mergeBars:100,invert:true,invalidated:true,discovery:true,buyer:'#009e89',seller:'#f23645',zoneOpacity:22,retest:false,breakLabels:false,meter:true,offset:25,scale:5,sensitivity:'Balanced',smoothing:3,oversold:'#1ec45b',overbought:'#f43e46',heat:true,divergences:true,maxPivot:120,turn:3,connecting:true,goldenSwing:15,topside:true,downside:true,topFill:'#ff9800',topBorder:'#ff9800',bottomFill:'#ffe033',bottomBorder:'#ffe033',goldOpacity:20,historical:false,historyCount:3,log:false,extend:20,hciValue:true,hciColor:'#d6d6d6',hciWidth:1,hciLine:'Solid',hciPlot:'Line',boxes:true,paneLabels:true,lines:true,precision:'Default',priceLabels:true,statusValues:true,statusInputs:true,visTicks:true,visSeconds:true,secondsMin:1,secondsMax:59,visMinutes:true,minutesMin:1,minutesMax:59,visHours:true,hoursMin:1,hoursMax:24,visDays:true,daysMin:1,daysMax:366,visWeeks:true,weeksMin:1,weeksMax:52,visMonths:true,monthsMin:1,monthsMax:12,visRanges:true});
export function toolkitHCI(b,cfg){
 const closes=b.map(x=>x.c),R=rsi(closes,14),fast=ema(closes,12),slow=ema(closes,26),macd=fast.map((v,i)=>v-slow[i]),sig=ema(macd,9),mean=sma(closes,20);
 const tr=b.map((x,i)=>Math.max(x.h-x.l,i?Math.abs(x.h-b[i-1].c):0,i?Math.abs(x.l-b[i-1].c):0)),atr=ema(tr,14),gain={Low:.65,Balanced:1,High:1.65}[cfg.sensitivity]||1;
 const raw=closes.map((v,i)=>{if(i<32||!Number.isFinite(R[i]))return NaN;const rr=R.slice(i-13,i+1),lo=Math.min(...rr),hi=Math.max(...rr),st=hi===lo?0:2*(R[i]-lo)/(hi-lo)-1;const sd=Math.sqrt(closes.slice(i-19,i+1).reduce((s,x)=>s+(x-mean[i])**2,0)/20);const votes=[(R[i]-50)/30,st,(macd[i]-sig[i])/(atr[i]*.3||1),(v-mean[i])/(2*sd||1)];return votes.reduce((s,x)=>s+clamp(x*gain,-1,1),0)/4;});
 return {hci:ema(raw,cfg.smoothing).map(x=>x*cfg.scale),atr};
}
export function computeToolkit(b,options={}){
 const cfg={...TOOLKIT_DEFAULTS,...options},n=b.length;if(!n)return {hci:[],atr:[],zones:[],divergences:[],goldens:[],events:[]};
 const {hci,atr}=toolkitHCI(b,cfg),confirmed=b.slice(0,-1),pv=pivots(confirmed,cfg.swing,cfg.swing),gp=pivots(confirmed,cfg.goldenSwing,cfg.goldenSwing);
 const pending=new Map();for(const [side,ps] of [['seller',pv.hi],['buyer',pv.lo]])for(const p of ps){const at=p.i+cfg.swing;const a=pending.get(at)||[];a.push({...p,side});pending.set(at,a);}
 let zones=[];const events=[],divergences=[],last={buyer:null,seller:null},fired=new Set();let discoveryHigh=-Infinity,discoveryLow=null;
 // The latest unfinished candle never invalidates or confirms a signal.
 for(let i=0;i<n-1;i++){
  const bar=b[i],a=atr[i]||bar.c*.01;
  for(const z of zones){if(z.invalid)continue;const breaks=z.side==='buyer'?(cfg.invalidation==='Close'?bar.c:bar.l)<z.low:(cfg.invalidation==='Close'?bar.c:bar.h)>z.high;
   if(breaks){events.push({i,p:z.side==='buyer'?bar.l:bar.h,type:'break',side:z.side});if(cfg.invert&&!z.inverted){z.side=z.side==='buyer'?'seller':'buyer';z.inverted=true;z.created=i;}else{z.invalid=true;z.end=i;}continue;}
   const tap=bar.l<=z.high&&bar.h>=z.low,reject=z.side==='buyer'?bar.c>z.high:bar.c<z.low;if(tap&&reject&&z.created<i&&z.lastRetest!==i-1){events.push({i,p:z.side==='buyer'?bar.l:bar.h,type:'retest',side:z.side});z.lastRetest=i;}
  }
  for(const p of pending.get(i)||[]){last[p.side]=p;const width=Math.max((atr[p.i]||a)*.12,p.p*.0001);const low=p.p-width,high=p.p+width;
   const merge=zones.find(z=>!z.invalid&&z.side===p.side&&i-z.created<=cfg.mergeBars&&z.low<=high&&z.high>=low);
   if(merge){merge.low=Math.min(merge.low,low);merge.high=Math.max(merge.high,high);merge.touches++;}else zones.push({side:p.side,low,high,from:p.i,created:i,touches:1,invalid:false,inverted:false});
  }
  if(cfg.divergences)for(const side of ['buyer','seller']){const p=last[side];if(!p||i<=p.i+cfg.swing||i-p.i>cfg.maxPivot||fired.has(side+':'+p.i)||!Number.isFinite(hci[p.i])||!Number.isFinite(hci[i]))continue;
   const bull=side==='buyer',broken=bull?bar.l<p.p:bar.h>p.p,turn=hci[Math.max(0,i-cfg.turn)],improved=bull?(hci[i]>hci[p.i]||hci[i]>turn):(hci[i]<hci[p.i]||hci[i]<turn);
   if(broken&&improved){divergences.push({type:bull?'bull':'bear',a:{i:p.i,p:p.p},b:{i,p:bull?bar.l:bar.h},confirmed:i});fired.add(side+':'+p.i);}
  }
  if(cfg.discovery&&i>cfg.swing){if(bar.c>discoveryHigh&&Number.isFinite(discoveryHigh)&&discoveryLow!==null){const range=discoveryHigh-discoveryLow;if(range>0)for(const ratio of [1.272,1.618,2.618]){const p=discoveryLow+range*ratio;if(!zones.some(z=>z.discovery&&!z.invalid&&Math.abs(z.low-p)<a*.15))zones.push({side:'seller',low:p-a*.1,high:p+a*.1,from:i,created:i,touches:1,invalid:false,discovery:true});}}
   if(bar.h>discoveryHigh){discoveryHigh=bar.h;discoveryLow=Math.min(...b.slice(Math.max(0,i-120),i+1).map(x=>x.l));}
  }else if(bar.h>discoveryHigh){discoveryHigh=bar.h;discoveryLow=bar.l;}
  zones=zones.filter(z=>Math.abs((z.low+z.high)/2-bar.c)<=cfg.maxAtr*a);
 }
 const price=b[n-1].c,a=atr[n-1]||price*.01;
 zones=zones.filter(z=>(cfg.invalidated||!z.invalid)&&Math.abs((z.low+z.high)/2-price)<=cfg.maxAtr*a);
 if(cfg.nearest){const lower=zones.filter(z=>(z.low+z.high)/2<=price).sort((a,b)=>b.high-a.high).slice(0,cfg.nearestCount),upper=zones.filter(z=>(z.low+z.high)/2>price).sort((a,b)=>a.low-b.low).slice(0,cfg.nearestCount);zones=[...lower,...upper];}
 const points=[...gp.hi.map(p=>({...p,kind:'high'})),...gp.lo.map(p=>({...p,kind:'low'}))].sort((a,b)=>a.i-b.i),legs=[];let prev=null;
 for(const p of points){if(prev&&prev.kind!==p.kind){const up=prev.kind==='low',L=up?prev.p:p.p,H=up?p.p:prev.p;if(H>L){const level=f=>cfg.log&&L>0?Math.exp(up?Math.log(H)-(Math.log(H)-Math.log(L))*f:Math.log(L)+(Math.log(H)-Math.log(L))*f):up?H-(H-L)*f:L+(H-L)*f;legs.push({side:up?'downside':'topside',from:p.i,confirmed:p.i+cfg.goldenSwing,low:Math.min(level(.618),level(.786)),high:Math.max(level(.618),level(.786)),pivot:p});}}if(!prev||prev.kind!==p.kind||(p.kind==='high'?p.p>prev.p:p.p<prev.p))prev=p;}
 let goldens=[];for(const side of ['topside','downside'])if(cfg[side])goldens.push(...legs.filter(z=>z.side===side).slice(-(cfg.historical?cfg.historyCount+1:1)));
 return {hci,atr,zones,divergences,goldens,events,pivots:pv};
}
export function toolkitVisible(cfg,unit,multiple=1){const name={D:'Days',W:'Weeks',M:'Months',H:'Hours',m:'Minutes',s:'Seconds',tick:'Ticks',range:'Ranges'}[unit];if(!name||!cfg['vis'+name])return false;const k=name.toLowerCase();return cfg[k+'Min']==null||(multiple>=cfg[k+'Min']&&multiple<=cfg[k+'Max']);}
