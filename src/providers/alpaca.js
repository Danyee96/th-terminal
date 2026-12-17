import {getJSON,chunk} from '../lib/http.js';
const day=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
export function createAlpacaProvider(config,request=getJSON){
 const key=config.alpacaKey,secret=config.alpacaSecret,feed=config.alpacaFeed||'sip';
 if(!key||!secret)throw Error('Alpaca requires ALPACA_API_KEY and ALPACA_API_SECRET.');
 if(!['sip','iex'].includes(feed))throw Error('Unsupported Alpaca feed.');
 const headers={'APCA-API-KEY-ID':key,'APCA-API-SECRET-KEY':secret};
 const get=(resource,params)=>request('https://data.alpaca.markets/v2/stocks/'+resource+'?'+new URLSearchParams({...params,feed}),{headers});
 const bar=b=>({d:day(b.t),o:b.o,h:b.h,l:b.l,c:b.c,v:b.v});
 return {id:'alpaca-'+feed,label:'Alpaca '+feed.toUpperCase(),mode:'live-candle-polling',
 async history(sym,{years=20}={}){let token='',bars=[],seen=new Set();const start=new Date();start.setUTCFullYear(start.getUTCFullYear()-years);
 do{const j=await get('bars',{symbols:sym,timeframe:'1Day',start:start.toISOString(),end:new Date().toISOString(),adjustment:'split',limit:'10000',...(token?{page_token:token}:{})});bars.push(...(j.bars?.[sym]||[]).map(bar));token=j.next_page_token;if(token&&seen.has(token))throw Error('Alpaca pagination did not advance');seen.add(token);}while(token);return bars;},
 async quotes(symbols){const out=[];for(const group of chunk(symbols,50)){const rows=await get('snapshots',{symbols:group.join(',')});for(const [sym,s]of Object.entries(rows)){const trade=s.latestTrade,candle=s.dailyBar;if(!trade||!Number.isFinite(trade.p))continue;out.push({sym,price:trade.p,prevClose:s.prevDailyBar?.c,volume:candle?.v,ts:Date.parse(trade.t),candle:candle?bar(candle):null,candleTimestamp:candle?Date.parse(candle.t):null});}}return out;},async marketCap(){return null;}};
}
