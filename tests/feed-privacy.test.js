import test from 'node:test';
import assert from 'node:assert/strict';
import {publicFeedData} from '../src/lib/feed-privacy.js';
test('regular users receive prices and freshness without provider diagnostics',()=>{
 const original={status:{provider:{id:'yahoo',label:'Yahoo public chart data',mode:'polling'},pollMs:15000,finnhub:{enabled:false},streams:{spot:true},quoteError:'HTTP 429 from query1.finance.yahoo.com',historyErrors:{WDC:'Yahoo failed'},ready:true,lastQuoteAt:123},stocks:[{tk:'WDC',source:'yahoo',bars:[['2026-12-17',1,3,1,2,100]],historyStale:true,quote:{price:2,ts:123}}]};
 const result=publicFeedData(original,{role:'user'});assert.ok(!JSON.stringify(result).match(/yahoo|finnhub|query1|pollMs|streams|historyErrors/i));assert.deepEqual(result.stocks[0].bars,original.stocks[0].bars);assert.equal(result.status.lastQuoteAt,123);assert.equal(result.stocks[0].historyStale,true);assert.equal(result.status.ready,true);assert.equal(original.stocks[0].source,'yahoo');assert.equal(publicFeedData(original,{role:'superadmin'}),original);
});
