'use strict';
// One compiler boundary check. Compare descriptors, then exercise only
// the two newly compiled cantrip selections against their original readers.
const assert=require('node:assert/strict');
const {definitions,buildTemplate}=require('../../campaign/spell-build/templates.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {room,cold}=require('../spell-engine/cantrips.cjs');
const {scene}=require('../spell-world/authority.cjs');
const handlers=cold(definitions).map(buildTemplate);
const host=create(library,scene,handlers);
assert.equal(handlers.length,12);
for(const h of handlers){
  const original=require('../../campaign/spell-levels/'+h.level+'/'+h.id+'.cjs');
  if(h.kind==='local-effect'){
    const base=original.spec?original:original.handler(()=>({}));
    const row=library.lookup(h.id);
    assert.deepEqual(h.spec(row),base.spec(row));
    continue;
  }
  const grant={rank:h.level?7:0,characterLevel:17};
  if(h.id==='flame-strike')grant.boost='radiant';
  assert.deepEqual(h.spec(grant),original.spec(grant));
  assert.equal(typeof h.bind,typeof original.bind);
  assert.throws(()=>h.spec({...grant,rank:8}));
}
const get=id=>handlers.find(h=>h.id===id);
const originalHold=require('../../campaign/spell-levels/2/hold-person.cjs');
const hold=get('hold-person'),target=hold.spec({rank:3}).target;
const grid={...require('../spell-world/travel.cjs').setup('hero',hold.id,3).s};
const bind=h=>h.bind(scene(grid,'hero'),'hero',target,['ally','watcher']);
assert.deepEqual(bind(hold),bind(originalHold));
grid.units.watcher.position.q=8;
assert.throws(()=>bind(hold));
for(const id of ['sapping-sting','sword-burst']){
  const f=room(require('../../campaign/spell-levels/0/'+id+'.cjs'));
  const {s,q,a,engine}=f;
  if(id==='sword-burst'){
    q.targets=[];a.complete=true;
    s.units.watcher.hidden=true;s.units.watcher.position.q=2;
    s.units.hero.position.q=1;s.units.ally.position.q=0;
  }
  s.localChoice={...a,token:q.decision,actor:q.actor,revision:q.revision,spell:id,rank:0,place:'room',
    stamp:s.sceneStamp,reviewed:true,subjects:q.targets};
  const quote=engine.quote(s,q);
  assert.deepEqual(host.quote(s,q),quote);
  const draw=n=>n===20?1:2;
  const out=host.commit(s,q,quote,null,draw);
  assert.deepEqual(out,engine.commit(s,q,quote,null,draw));
  if(id==='sapping-sting')assert(out.last.events[0].prone);
  else assert.deepEqual(out.last.events.map(r=>r.id),['ally','watcher']);
  s.localChoice.revision++;
  assert.throws(()=>host.quote(s,q));
}
const fire=cold(definitions[0]);
const compiled=buildTemplate(fire);
fire.hit.sides=100;
assert.throws(()=>buildTemplate(fire));
assert.equal(compiled.spec({rank:0,characterLevel:1}).hit.sides,10);
assert.throws(()=>buildTemplate({...definitions[0],extra:true}));
assert.throws(()=>buildTemplate({...definitions[0],level:1}));
assert.throws(()=>buildTemplate({...definitions[0],template:'unreviewed'}));
let read=false;
const getter={...definitions[0],get id(){read=true;return 'fire-bolt'}};
assert.throws(()=>buildTemplate(getter));assert(!read);
console.log('12 reviewed templates · 5 families · original descriptors, hold cluster and both private saves matched · stale and altered data refused');
