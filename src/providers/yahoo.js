import {getJSON,mapLimit} from '../lib/http.js';
const date=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t*1000));
const symbol=s=>s.replace('.','-');
export function yahooBars(result){const q=result?.indicators?.quote?.[0];if(!q)return [];return (result.timestamp||[]).map((t,i)=>({d:date(t),o:q.open?.[i],h:q.high?.[i],l:q.low?.[i],c:q.close?.[i],v:q.volume?.[i]}));}
export function createYahooProvider(request=getJSON){
 const cache=new Map(),searchCache=new Map();
 const supported=q=>['EQUITY','ETF'].includes(q.quoteType)&&['NMS','NYQ','NGM','NCM','PCX','ASE','BTS','BATS'].includes(q.exchange);
 const describe=q=>({tk:q.symbol.replace('-','.'),name:q.longname||q.shortname||q.symbol,sector:'Other',themes:[],exchange:q.exchDisp||q.exchange});
 async function chart(tk,params){let last;for(const host of ['query1.finance.yahoo.com','query2.finance.yahoo.com']){try{const j=await request(`https://${host}/v8/finance/chart/${encodeURIComponent(symbol(tk))}?`+new URLSearchParams({interval:'1d',includePrePost:'false',...params}),{headers:{'User-Agent':'Mozilla/5.0'},retries:0,timeout:10000});const r=j.chart?.result?.[0];if(!r)throw Error(j.chart?.error?.description||'Yahoo returned no candles');return r;}catch(e){last=e;}}throw last;}
 return {id:'yahoo',label:'Yahoo public chart data',mode:'session-candle-polling',
 async search(query){
 const q=String(query).trim();if(q.length<1||q.length>80)return [];
 const cached=searchCache.get(q.toLowerCase());if(cached&&Date.now()-cached.at<300000)return cached.rows;
 let rows=[];
 try{const j=await request('https://query1.finance.yahoo.com/v1/finance/search?'+new URLSearchParams({q,quotesCount:'15',newsCount:'0',enableFuzzyQuery:'false'}),{headers:{'User-Agent':'Mozilla/5.0'},retries:0,timeout:10000});rows=(j.quotes||[]).filter(supported).map(describe);}catch{}
 if(/^[A-Za-z][A-Za-z0-9.-]{0,14}$/.test(q)&&!rows.some(r=>r.tk===q.toUpperCase())){try{rows.unshift(await this.lookup(q.toUpperCase()));}catch{}}
 if(searchCache.size>=200)searchCache.delete(searchCache.keys().next().value);searchCache.set(q.toLowerCase(),{at:Date.now(),rows});return rows;
 },
 async lookup(tk){const r=await chart(tk,{range:'5d'}),m=r.meta;
 if(!m||!['EQUITY','ETF'].includes(m.instrumentType)||!['NMS','NYQ','NGM','NCM','PCX','ASE','BTS','BATS'].includes(m.exchangeName))throw Error('Only supported US stocks and ETFs can be opened.');
 return {tk:m.symbol.replace('-','.'),name:m.longName||m.shortName||m.symbol,sector:'Other',themes:[],exchange:m.fullExchangeName||m.exchangeName};},
 async history(tk,{years=20}={}){const start=new Date();start.setUTCFullYear(start.getUTCFullYear()-years);const r=await chart(tk,{period1:String(Math.floor(+start/1000)),period2:String(Math.floor(Date.now()/1000))});return yahooBars(r);},
 async quotes(symbols){const rows=await mapLimit(symbols,4,async tk=>{try{let entry=cache.get(tk);if(!entry||Date.now()-entry.at>=60000){entry={at:Date.now(),result:await chart(tk,{range:'1mo'})};cache.set(tk,entry);}const r=entry.result,m=r.meta,bars=yahooBars(r).filter(x=>[x.o,x.h,x.l,x.c,x.v].every(Number.isFinite)),b=bars.at(-1);if(!b||!Number.isFinite(m?.regularMarketTime))return null;return {sym:tk,price:m.regularMarketPrice,prevClose:bars.at(-2)?.c,ts:m.regularMarketTime*1000,candle:b,candleTimestamp:m.regularMarketTime*1000};}catch{return null;}});return rows.filter(Boolean);},async marketCap(){return null;}};
}
