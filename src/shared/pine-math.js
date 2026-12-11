// Source-equation primitives for TA Toolkit (© fluxchart), MPL-2.0.
// See LICENSES/MPL-2.0.txt and references/ta-toolkit-original.pine.
// Pine-compatible rolling primitives. Missing observations do not seed averages.
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function sma(values,length){const q=[];let total=0;return values.map(v=>{if(Number.isFinite(v)){q.push(v);total+=v;if(q.length>length)total-=q.shift();}return q.length===length?total/length:NaN;});}
export function ema(values,length){const k=2/(length+1);let previous=NaN,total=0,count=0;return values.map(v=>{if(Number.isFinite(v)){if(Number.isFinite(previous))previous=k*v+(1-k)*previous;else{total+=v;count++;if(count===length)previous=total/length;}}return previous;});}
export function rma(values,length){let previous=NaN,total=0,count=0;return values.map(v=>{if(!Number.isFinite(v))return previous;if(Number.isFinite(previous))previous=(previous*(length-1)+v)/length;else{total+=v;count++;if(count===length)previous=total/length;}return previous;});}
export function stdev(values,length){const q=[];return values.map(v=>{if(Number.isFinite(v)){q.push(v);if(q.length>length)q.shift();}if(q.length!==length)return NaN;const mean=q.reduce((s,x)=>s+x,0)/length;return Math.sqrt(q.reduce((s,x)=>s+(x-mean)**2,0)/length);});}
export function rsi(values,length=14){const changes=values.map((v,i)=>i?v-values[i-1]:NaN),up=rma(changes.map(v=>Number.isFinite(v)?Math.max(v,0):NaN),length),down=rma(changes.map(v=>Number.isFinite(v)?Math.max(-v,0):NaN),length);return values.map((_,i)=>!Number.isFinite(up[i])||!Number.isFinite(down[i])?NaN:up[i]===0&&down[i]===0?NaN:down[i]===0?100:100-100/(1+up[i]/down[i]));}
export function atr(b,length=14){return rma(b.map((x,i)=>i?Math.max(x.h-x.l,Math.abs(x.h-b[i-1].c),Math.abs(x.l-b[i-1].c)):x.h-x.l),length);}
export function pivotAt(values,at,length,high=true){const i=at-length;if(i<length)return null;const v=values[i];if(!Number.isFinite(v))return null;for(let j=i-length;j<=at;j++){if(j===i)continue;if(high?(j<i?values[j]>v:values[j]>=v):(j<i?values[j]<v:values[j]<=v))return null;}return {i,p:v};}
