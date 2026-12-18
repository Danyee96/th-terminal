// Both symbol pickers share cached, debounced requests. Results never create candles.
const cache=new Map();
export async function searchStocks(query){
 const q=query.trim();if(!q)return [];
 const key=q.toLowerCase(),old=cache.get(key);if(old&&Date.now()-old.at<60000)return old.rows;
 const r=await fetch('/api/symbols?q='+encodeURIComponent(q));const j=await r.json();if(!r.ok)throw Error(j.error||'Stock search unavailable.');
 if(cache.size>=100)cache.delete(cache.keys().next().value);cache.set(key,{at:Date.now(),rows:j.results});return j.results;
}
