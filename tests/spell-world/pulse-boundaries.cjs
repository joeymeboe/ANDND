'use strict';
const assert=require('node:assert/strict');
const {fixture,scene,pay,none}=require('./authority.cjs');
const {cold,hash}=require('./knowledge.cjs');
const {p}=require('./travel.cjs');
const {force}=require('../../campaign/spell-rulings/bursts.cjs');
const {wall}=require('../../campaign/spell-world/space.cjs');
const glyph=require('../../campaign/spell-levels/3/glyph-of-warding.cjs');
const harm=require('../../campaign/spell-levels/6/harm.cjs');
function cast(actor,id){
  const h=require('../../campaign/spell-levels/3/'+id+'.cjs');
  const f=fixture(actor,id,3,{build:h.handler,counter:true});
  const {s,q,other,engine,a}=f;
  const aura=id==='aura-of-vitality';
  if(aura)q.targets=[];
  s.units[other].ac=13;s.units[actor].hp=2;
  const {next:n,reader,rec}=pay(f);
  const cmd=engine.offers(n).find(x=>x.kind==='pass');
  assert(cmd);
  const draw=d=>d===20?16:3;
  a.changed=true;assert.throws(()=>engine.respond(n,cmd,draw));delete a.changed;
  const resumed=reader.append(cold(rec),{kind:'respond',command:cmd},draw);
  const end=reader.restore(cold(resumed));assert.deepEqual(end,resumed.state);
  assert(end.effects.some(e=>e.spell===id&&e.caster===actor));
  assert.equal(end.units[actor].hp,aura?2:6);
  assert.equal(end.units[other].hp,aura?15:6);
  const cancel=engine.offers(n).find(x=>x.kind==='counter');
  assert(cancel);const stopped=engine.respond(n,cancel,none);
  assert(stopped.last.countered);assert.deepEqual(stopped.effects,[]);
  return hash(resumed);
}
function edge(k){
  const f=fixture(k,harm.id,6,{build:harm.handler}),{s,other}=f;
  Object.assign(s.units[other],{temp:40,conSave:0,saves:{con:0}});
  s.effects.push({spell:'aura-of-life',caster:other,target:other,concentration:true,rank:4,start:90,until:190,instance:9});
  const {next}=pay(f,d=>d===20?1:4);
  assert.equal(next.units[other].hp,15);assert.equal(next.units[other].temp,12);
  assert.equal(next.units[other].maxHp,15);
  const tmp=cold(s);
  tmp.shelters={a:{place:'room',actor:other,cells:[p(1,0)],guests:[other],items:[],until:600}};
  force(tmp,{moves:[{id:other,path:[p(2,0)]}]},[{id:other,test:{passes:false}}]);
  assert.deepEqual(tmp.shelters,{});
  const field=wall(s,s.revision,'barrier',{place:'room',edges:[[p(1,0),p(2,0)]]});
  for(const u of Object.values(field.units))u.saves.dex=0;
  field.wards={'ward-9':{instance:9,place:'room',center:p(1,0),origin:p(1,0),caster:k,start:90,until:null,
    spell:glyph.id,type:'cold',anchor:'box',rank:3,dc:14,trigger:'touch',rule:'one',observed:[]}};
  const e={kind:'trigger',anchor:'box',trigger:'touch',place:'room',at:p(1,0),actor:k,turn:1,instance:9,
    reviewed:true,rule:'one',matches:true,exempt:false,revision:field.revision,stamp:'room',complete:true,
    witnessed:true,cover:{[k]:0,[other]:0}};
  const impact=glyph.trigger(field,e,scene(field,k),d=>d===20?18:1);
  assert.equal(impact.lastGlyph.events.length,2);assert.equal(impact.units.watcher.hp,15);
  assert.throws(()=>glyph.carry(field,{...e,kind:'carry',continuous:true,to:p(0,0),toPlace:'hall'}));
  return hash([tmp,next,impact]);
}
console.log(JSON.stringify(['hero','ally'].map(k=>({actor:k,edge:edge(k),
  aura:cast(k,'aura-of-vitality'),drain:cast(k,'vampiric-touch')}))));
