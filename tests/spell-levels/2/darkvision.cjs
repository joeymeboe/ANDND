'use strict';
const assert=require('node:assert/strict');
const {fixture,scene,none}=require('../../spell-world/authority.cjs');
const {cold,p}=require('../../spell-world/travel.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const h=require('../../../campaign/spell-levels/2/darkvision.cjs');
function ready(rule){
  const f=fixture('hero',rule.id,2,{build:()=>rule});
  delete f.q.decision;
  if(rule.id!=='darkvision')f.q.targets=[];
  assert.equal(f.s.casters.hero.cls,'wizard');
  return f;
}
function cast({s,q,engine,journal}){
  const before=cold(s),quote=engine.quote(s,q),reader=journal();
  const rec=reader.append(reader.begin(),{kind:'confirm',choice:q,quote,replace:null},none);
  const out=reader.restore(cold(rec));
  assert.deepEqual(out,rec.state);
  assert.deepEqual(before,s);
  assert.equal(out.turn.actions,0);
  assert.equal(out.casters.hero.pools['slot-2'].remaining,s.casters.hero.pools['slot-2'].remaining-1);
  assert.deepEqual(out.casters.hero.components,s.casters.hero.components);
  assert.deepEqual(out.last.rolls,[]);
  assert(!out.effects.at(-1).concentration);
  return out;
}
const suppress=n=>Links.event(n,{kind:'suppress',reviewed:true,revision:n.revision,
  source:n.effects.at(-1),by:'zone',until:n.clock+6},none);
const fact=(n,k)=>({audience:k,stamp:n.sceneStamp,revision:n.revision,permitted:true,
  clear:true,seeable:true,feet:60});
function run(){
  const f=ready(h),{s,q,other,engine}=f;
  const refused=cold(s);refused.units[other].willing=false;
  assert.throws(()=>engine.quote(refused,q));
  const distant=cold(s);distant.units[other].position=p(2,0);
  assert.throws(()=>engine.quote(distant,q));
  const n=cast(f);
  const sight=(fields={})=>h.sight(n,other,{...fact(n,other),light:'dark',magicalDarkness:false,...fields});
  assert.deepEqual(sight(),{light:'dim',monochrome:true});
  assert.deepEqual(sight({light:'dim'}),{light:'bright',monochrome:false});
  assert.equal(sight({feet:65}),null);
  assert.equal(sight({magicalDarkness:true}),null);
  assert.equal(sight({clear:false}),null);
  assert.equal(sight({audience:'hero'}),null);
  assert.equal(h.range(n,'hero'),0);
  const innate=cold(n);innate.units[other].senses={darkvision:90};
  assert.equal(h.range(innate,other),90);
  assert.equal(h.range(suppress(n),other),0);
  assert.equal(h.range(Links.advance(n,28799),other),60);
  assert.equal(h.range(Links.advance(n,28800),other),0);
  console.log('Darkvision · Wizard paid replay, willing touch, 60 feet, grayscale, darkness and wall vetoes, stronger sense, 8-hour expiry');
}
if(require.main===module)run();
module.exports={ready,cast,scene,cold,suppress,fact,Links};
