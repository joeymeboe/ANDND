'use strict';
// Public, disposable actors and the lead's registered decision reader.
const assert=require('node:assert/strict');
const {setup,p}=require('../spell-world/travel.cjs');
const {grant,scene:base}=require('../spell-world/authority.cjs');
const library=require('../spell-source-join.cjs');
const timing=require('../../game/spell-timing.js');
const {localRule}=require('../../campaign/spell-build/routes.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const cell=(q,r=0,z=0)=>p(q,r,z);
const piece=(q,props={})=>({kind:'object',place:'room',position:cell(q),occupies:false,
  heldBy:null,wornBy:null,carriedBy:null,secured:false,flammable:true,burning:false,...props});
function scene(s,k){
  const sc=base(s,k);
  sc.links=s.places.room.links;
  for(const e of sc.entities)e.kind=s.units[e.id].kind??'creature';
  return sc;
}
const lookup=(s,actor)=>({pick:{...s.offer,revision:s.revision,actor}});
function reader(d){
  const entry=localRule(d.id);
  assert(entry&&entry.decision===true&&entry.level===d.level,d.id);
  return create;
}
function room(family,id,rank,targets=[],props={},options={}){
  const actor=options.actor??'hero',d=family.definitions.find(x=>x.id===id);
  assert(d,id);
  const {s,other}=setup(actor,id,rank);
  for(const u of Object.values(s.units))Object.assign(u,{hp:50,maxHp:50,grounded:true,size:'medium',
    saves:{dex:0,con:0,str:0,wis:0,int:0,cha:0},conditions:[],conditionImmunities:[],type:'humanoid'});
  const caster=grant(actor,id);
  if(caster.cls==='wizard')caster.components.items.push({id:'book',owner:actor,type:'book',quantity:1});
  s.casters={[actor]:caster};
  Object.assign(s,{context:options.context??'room',turnNo:1,areas:{},effects:[],turn:timing.start(actor,Object.keys(s.units))});
  s.offer={spell:id,place:'room',stamp:'room',rank,subjects:targets,complete:true,reviewed:true,...props};
  const q={schema:1,revision:1,actor,id,provider:'class',mode:options.mode??(rank?'slot':'cantrip'),
    rank,decision:'pick',targets,trigger:null};
  const handler=family.build(JSON.parse(JSON.stringify(d)),options.lookup??lookup);
  const engine=reader(d)(library,options.scene??scene,[handler]);
  const quote=()=>engine.quote(s,q);
  function cast(dice=[],change){
    const before=structuredClone(s),ticket=quote();
    assert.deepEqual(before,s);
    if(change){
      const stale=structuredClone(s);change(stale);
      let drew=false;
      assert.throws(()=>engine.commit(stale,q,ticket,ticket.replace,()=>{drew=true;return 1}));
      assert(!drew);
    }
    const roll=(d,i)=>dice[i]===0?d:dice[i];
    let n=engine.commit(s,q,ticket,ticket.replace,roll);
    if(n.pending)n=engine.progress(n,n.revision,n.pending.remaining,false,roll);
    assert.equal(n.last.rolls.length,dice.length);
    if(!ticket.seconds)assert.equal(n.turn.actions,0);
    if(ticket.pool)assert.equal(n.casters[actor].pools[ticket.pool].remaining,s.casters[actor].pools[ticket.pool].remaining-1);
    assert.deepEqual(s,before);
    return n;
  }
  return {s,q,actor,other,handler,engine,quote,cast};
}
module.exports={room,scene,cell,piece,lookup,library,reader};
