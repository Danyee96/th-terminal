import test from 'node:test';
import assert from 'node:assert/strict';
import {timeAt,indexAt,normalizePosition} from '../public/js/superchart.js';
const bars=['2026-12-03','2026-12-04','2026-12-07','2026-12-08'].map(d=>({d}));
test('drawing anchors round-trip across stock weekends and future/past space',()=>{
 for(const i of [-8,-.3,0,.2,1,1.5,2.75,3,12.4])assert.ok(Math.abs(indexAt(timeAt(i,bars),bars)-i)<1e-9);
 assert.equal(timeAt(1.5,bars),Date.parse('2026-12-05T12:00:00Z'));
});
test('saved date anchors remain on the same candle after history expands',()=>{
 const t=timeAt(2.3,bars),extended=[{d:'2026-12-02'},...bars];assert.ok(Math.abs(indexAt(t,extended)-3.3)<1e-9);
});
test('single-bar drawing anchors extrapolate without invalid dates',()=>{
 const one=[bars[0]];for(const i of [-3,0,5.5])assert.equal(indexAt(timeAt(i,one),one),i);
});
test('position planners enforce correct long/short target and stop sides with editable risk',()=>{
 for(const type of ['long','short']){
  const d={type,points:[{t:1,p:100},{t:2,p:80}]};normalizePosition(d);
  const sign=type==='long'?1:-1;assert.ok((d.points[1].p-100)*sign>0);assert.ok((d.points[2].p-100)*sign<0);
  assert.equal(Math.abs(d.points[1].p-100)/Math.abs(d.points[2].p-100),2);
  d.points[2].p=type==='long'?95:105;normalizePosition(d);assert.equal(Math.abs(d.points[2].p-100),5);
 }
});
