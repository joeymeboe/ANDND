'use strict';
const assert=require('node:assert/strict');
const {compile}=require('../campaign/expedition.cjs');
const spec=require('../campaign/expedition-example.cjs');
const copy=structuredClone;
const engine=compile(spec);

function variant(edit){const s=copy(spec);edit(s);return s}
function reject(edit,reason){assert.throws(()=>compile(variant(edit)),reason)}

reject(s=>s.maps[1].id='beacon',/duplicate site/);
reject(s=>s.maps[1].startLevel=1,/level mismatch/);
reject(s=>s.maps[0].start.hero=[0,5],/hero must see/);
reject(s=>s.maps[1].floors[0].rows.splice(0,2,'.#..#','#....'),/Isolated encounter squares/);
reject(s=>s.maps[1].floors[0].scale.y[1]=360,/spans disagree/);
reject(s=>s.routes[0].to='nowhere',/Broken/);
reject(s=>s.routes[0].requires='crossing',/circular/);
reject(s=>s.routes.push({from:'crossing',to:'beacon',minutes:1}),/duplicate route/);
reject(s=>s.notices[0].after='missing',/notice/);
reject(s=>s.routes[0].minutes=-1,/duration/);
assert.equal(compile(copy(spec)).world,engine.world);

// An alternate way around a lock can enable an earlier route.
const detour=variant(s=>{
  s.maps.push({...copy(s.maps[0]),id:'bypass'});
  s.routes[0].requires='bypass';
  s.routes.push({from:'beacon',to:'bypass',minutes:2});
});
const alternate=compile(detour);
assert.notEqual(engine.world,alternate.world);
assert.deepEqual(Object.keys(engine).sort(),['load','world']);
// Legacy envelopes remain read-only, even when the metadata is internally consistent.
const old={format:'andnd.expedition-save.1',run:'test',startSeed:3,heroClass:'wizard',world:engine.world,head:'h',history:[]};
const raw=JSON.stringify(old);
assert.throws(()=>engine.load(raw),/verified reader/);
assert.throws(()=>engine.load(raw,'wrong'),/Stale/);
assert.throws(()=>alternate.load(raw),/content mismatch/);
assert.throws(()=>engine.load(raw.slice(0,-1)));
assert.throws(()=>engine.load('{"format":"fake",'+raw.slice(1)),/Duplicate/);
for(const patch of [{format:'fake'},{history:{}},{history:Array(1501).fill(1)},{actors:{}}])assert.throws(()=>engine.load(JSON.stringify({...old,...patch})));
const {fixture}=require('../tools/architecture_audit/code/journey54.cjs');
const f=fixture(),{dm}=f,base=f.state,head=dm.head(base);
assert.throws(()=>dm.start({...f.input,campaign:'other'}));
assert.throws(()=>dm.choose(base,{id:'absent',head}));
assert.throws(()=>base.play.sheets.hero.hp=1,TypeError);
assert.equal(dm.head(dm.start(copy(f.input))),head);
const distant=f.offers().find(x=>x.op==='subject'&&x.target.includes('camp'));
assert(distant);assert.throws(()=>dm.choose(base,{id:distant.id,head}));
const grant=f.offers().find(a=>a.target?.id==='exp-exaltation'&&a.target.cost===1);
assert(grant);
const pending=dm.choose(base,{head,id:grant.id});
assert(pending.play.pending);
assert.equal(pending.play.sheets.hero.resources.psi,base.play.sheets.hero.resources.psi);
assert.throws(()=>dm.choose(pending,{head,id:grant.id}));
const confirm=dm.scene(pending).actions.find(a=>a.op==='confirm');
const paid=dm.choose(pending,{head:dm.head(pending),id:confirm.id});
assert.equal(paid.play.sheets.hero.resources.psi,base.play.sheets.hero.resources.psi-1);
const restored=dm.restore(copy(paid),dm.head(paid));
assert.deepEqual(restored,paid);
assert.throws(()=>dm.restore(copy(paid),head));
assert.throws(()=>dm.choose(paid,{head:dm.head(pending),id:confirm.id}));
for(const mutate of [s=>s.play.seed++,s=>s.play.play='1'.repeat(32),s=>s.play.campaign='house',
  s=>s.play.sheets.hero.resources.psi++,s=>s.play.history.reverse(),s=>s.play.history.pop(),
  s=>s.play.history.push(s.play.history[0]),s=>s.play.history[0].id=confirm.id,
  s=>s.play.clock++,s=>s.revision='stale',s=>s.play.actors={}]){
 const bad=copy(paid);mutate(bad);assert.throws(()=>dm.restore(bad,dm.head(paid)));
}
console.log('Map and envelope refusals, authority, exact power cost, stale command and altered history checks passed.');
