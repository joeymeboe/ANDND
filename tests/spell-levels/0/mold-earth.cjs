'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,scene,none}=require('../../spell-world/authority.cjs');
const {cold,hash}=require('../../spell-world/knowledge.cjs');
const {p}=require('../../spell-world/travel.cjs');
const {area}=require('../../../campaign/spell-world/movement.cjs');
const stride=require('../../../campaign/spell-world/stride.cjs');
const motion=require('../../../campaign/spell-world/motion.cjs');
const h=require('../../../campaign/spell-levels/0/mold-earth.cjs');
function soil(k,mode){
  const f=fixture(k,h.id,0,{build:h.handler}),{s,q,a}=f,t=p(2,0);
  Object.assign(q,{targets:[],mode:'cantrip',point:t});
  Object.assign(a,{mode,token:'bank',subjectInstance:2,revisionOfSoil:3});
  const site=s.places.room;
  site.soil={bank:{position:t,instance:2,revision:3,material:'earth',cubeFeet:5,
    approved:true,exposed:true,ground:true,loose:true}};
  site.soilPatterns={stripe:{token:'bank',artist:k,approved:true,kind:'both',appearance:'ochre-wave'}};
  site.deposits={east:{token:'bank',revision:3,position:p(3,0),approved:true,alongGround:true,
    validSupport:true,nonstructural:true,contactFree:true,footingUnchanged:true}};
  if(mode==='terrain')a.difficult=true;
  if(mode==='excavate')a.deposit='east';
  if(mode==='pattern')a.pattern='stripe';
  return f;
}
function pay(f){
  const {engine,journal,s,q}=f,before=hash(s),quote=engine.quote(s,q),log=journal();
  const rec=log.append(log.begin(),{kind:'confirm',choice:q,quote,replace:null},none);
  const n=log.restore(cold(rec));eq(n,rec.state);eq(n.casters,s.casters);eq(n.turn.actions,0);eq(hash(s),before);
  assert(!JSON.stringify(quote).includes('bank'));return n;
}
function move(st,k){
  const s=stride.begin({...st,turn:{...st.turn,active:k},turnNo:st.turnNo+1},k,30);
  const {world,events}=motion.leg(s,{actor:k,to:p(2,0),kind:'walk',turn:s.turnNo,
    stamp:s.sceneStamp,reviewed:true,revision:s.revision},{scene},none);
  eq(events,[]);eq(world.areas,s.areas);return world.stride.spent;
}
const rows=[];
for(const k of ['hero','ally']){
  const f=soil(k,'terrain'),{s,a,q,engine,other}=f;
  const raised=pay(f);eq(move(raised,other),10);
  eq(move({...raised,clock:raised.clock+3600},other),5);
  const onTurn={...raised,turn:{...raised.turn,actions:1}},cancel={actor:k,instance:2,
    reviewed:true,revision:raised.revision,stamp:raised.sceneStamp};
  const clear=h.dismiss(onTurn,cancel);eq(clear.turn.actions,0);eq(move(clear,other),5);
  assert.throws(()=>h.dismiss(onTurn,{...cancel,actor:other}));
  assert.throws(()=>h.dismiss(clear,cancel));
  for(const hold of ['pendingContacts','spellPath','focusSave','pendingFall','review'])
    assert.throws(()=>engine.quote({...s,[hold]:{}},q));
  const restored=soil(k,'terrain');restored.a.difficult=false;
  restored.s.places.room.soil.bank.area='hill';
  restored.s.areas.hill={...area([p(2,0)],{difficult:true}),place:'room',natural:true,soil:'bank'};
  const flat=pay(restored);eq(move(flat,other),5);
  flat.areas.other=area([p(2,0)],{difficult:true});eq(move(flat,other),10);
  const pattern=soil(k,'pattern');pattern.s.places.room.soil.bank.material='stone';
  const paint=pay(pattern);eq(paint.effects[0].element.appearance,'ochre-wave');
  const crowded=cold(s);crowded.effects=[1,2].map((value,i)=>({...paint.effects[0],instance:value,
    suppressed:!!i,element:{...paint.effects[0].element,token:'other-'+value}}));
  assert.throws(()=>engine.quote(crowded,q));
  const dig=soil(k,'excavate'),moved=pay(dig);
  eq(moved.units,dig.s.units);eq(moved.effects,[]);eq(moved.places.room.soil.bank.position,p(3,0));
  eq(moved.places.room.soil.bank.revision,4);assert(!moved.places.room.deposits.east);
  for(const fn of [st=>st.places.room.soil.bank.loose=false,st=>st.units.watcher.position=p(3,0),
    st=>st.places.room.soil.bank.material='stone',st=>st.places.room.deposits.east.position=p(4,0),
    st=>st.places.room.soil.bank.cubeFeet=6,st=>st.blocked=2,st=>st.places.room.soil.bank.revision++]){
    const b=cold(dig.s);fn(b);assert.throws(()=>dig.engine.quote(b,dig.q));
  }
  const seal=engine.quote(s,q);a.difficult=false;assert.throws(()=>engine.commit(s,q,seal,null,none));
  rows.push({actor:k,terrain:hash(raised),flat:hash(flat),pattern:hash(paint),excavate:hash(moved)});
}
console.log(JSON.stringify(rows));

