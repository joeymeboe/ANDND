'use strict';
const assert = require('node:assert/strict');
const {packets,resolve} = require('../campaign/forge63/resolve.cjs');
const input = {
  holds:['s1p1 unmatched heading','s1p1 p0 has no supported label','s1p1 p0 embedded art has no native marker','s1p2 missing transcription'],
  pages:[
    {doc:'s1',page:1,lines:['Room den: Den','Two lanterns.','GM: Two torches.',
      'Door to absent.','Door north: loft or cave','Hidden: Two candles.',
      {text:'[unreadable page]',unreadable:true}]},
    {doc:'s1',page:2,lines:['Two bowls.']}
  ]
};
const options = {all:true,ranges:[[2,3]]};
const jobs = packets(input,options);
const answers = jobs.map(({id,payload:{revision,children,window}}) => ({
  id,revision,claims:children.map(({id:child,ranges:citations}) => {
    const spans = citations.map(c => window.find(s => s.ref === c.ref));
    if (spans.length === 1 && spans[0].raw === 2) {
      return {child,citations,kind:'entity',value:{name:'lantern',count:2}};
    }
    return {child,citations,kind:'requirement',value:{text:spans.map(s=>s.text).join(' ')}};
  })
}));
const r = resolve(input,answers,options);
assert.deepEqual(r.claims.filter(c=>c.kind==='requirement').map(c=>c.lines),[[1]]);
assert.ok(r.claims.some(c=>c.kind==='entity' && c.lines[0]===2));
assert.ok(r.claims.every(c=>!c.executable && c.lines.every(n=>n<=2)));
assert.equal(r.loadable,false);
for (const detail of input.holds) assert.ok(r.holds.some(h=>h.detail===detail && h.reason==='protected'));
for (const line of [3,4,5,6,7,8]) {
  assert.ok(r.holds.some(h=>h.detail==='Source claim' && h.reason==='protected' &&
    h.lines.length===1 && h.lines[0]===line),'missing protection '+line);
}
assert.ok(r.holds.some(h=>h.detail==='Source claim' && h.reason==='protected' && h.lines.length===2));
const local = 'Room den: Den\nTwo beds. Door to absent.';
const localJobs = packets(local,{lines:[2]});
const localAnswers = localJobs.map(({id,payload:{revision,children}}) => ({id,revision,
  claims:children.map(c=>({child:c.id,kind:'entity',value:{name:'bed',count:2},citations:c.ranges}))}));
const checked = resolve(local,localAnswers,{lines:[2]});
assert.ok(checked.claims.some(c=>c.kind==='entity' && c.lines[0]===2));
assert.ok(checked.holds.some(h=>/missing destination/i.test(h.detail) && h.reason==='protected'));
assert.ok(checked.holds.some(h=>/which model/i.test(h.detail) && h.reason==='protected'));
console.log('resolve63 native attribution passed');
