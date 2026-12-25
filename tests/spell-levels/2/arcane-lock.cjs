'use strict';
const {site,add,point,assert,cold,view}=require('../../dm-spell-ceremony.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const Objects=require('../../../campaign/spell-world/objects.cjs');
const h=require('../../../campaign/spell-levels/2/arcane-lock.cjs');
function scene(s){
  const scene=view(s);
  for(const e of scene.entities)if(s.units[e.id].kind==='object'){e.kind='object';e.team='neutral'}
  return scene;
}
function fixture(rule,actor='hero',rank=2){
  const f=site(rule,actor,rank,'room'),{s,q,a}=f;
  s.units.door={instance:'oak-door',kind:'object',place:'room',position:point(1),closed:true,closable:true,
    destroyed:false,fasteners:[{id:'bolt',kind:'lock',engaged:false}]};
  s.units[f.other].position=point(2);
  q.targets=['door'];
  Object.assign(a,{target:'door',object:'oak-door',touch:true,accessible:true});
  f.engine=create(library,scene,[rule]);f.journal=()=>segment(library,scene,s,[rule]);return f;
}
const none=()=>assert.fail('unexpected die');
function paid(f,alter){
  const {s,q,engine}=f,reader=f.journal(),quote=engine.quote(s,q),changed=cold(s);
  alter(changed);
  assert.throws(()=>engine.commit(changed,q,quote,null,none));
  assert.equal(changed.casters[q.actor].pools[quote.pool].remaining,s.casters[q.actor].pools[quote.pool].remaining);
  const out=reader.restore(cold(reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},none)));
  assert.equal(out.casters[q.actor].pools[quote.pool].remaining,s.casters[q.actor].pools[quote.pool].remaining-1);
  return out;
}
module.exports={fixture,paid,scene,none};
if(require.main===module){
  const f=fixture(h);
  add(f,'gold-dust',2500);
  Object.assign(f.a,{allow:[],passwordRef:'phrase-ref'});
  const out=paid(f,n=>n.localChoice.allow.push('ally'));
  assert(!out.casters.hero.components.items.some(i=>i.type==='gold-dust'&&i.quantity>0));
  assert(Objects.canOpen(out,'hero','door'));assert(!Objects.canOpen(out,'ally','door'));
  assert.equal(Objects.difficulty(out,'door',12),22);
  console.log('Arcane Lock · paid dust, sealed access and one retained ward.');
}
