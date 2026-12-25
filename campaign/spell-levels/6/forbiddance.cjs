// PHB 2014 p. 243. The travel prohibition is independent of selected
// creature types and the host's attested password response.
'use strict';
const W=require('../../spell-world/wards.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {knownType,traits}=require('../../spell-engine/conditions.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {key,graph}=require('../../spell-world/geometry.cjs');
const {location}=require('../../spell-world/relocation.cjs');
const id='forbiddance';
const material=variant=>({alternatives:[['holy-water','rare-incense','ruby-powder'].map(name=>
  W.item(name,name==='ruby-powder'?100000:0,variant.final===true))]});
function inspect(s,a,f,variant){
  const floor=W.floor(s,a,f,1600),site={floor,height:30};
  check(typeof a.password==='boolean'&&['radiant','necrotic'].includes(a.damage));
  for(const t of Object.values(s.wards??{}))if(t.spell===id&&t.place===f.place&&W.live(s,t)){
    check(!t.floor.some(p=>W.inside(site,p))&&!floor.some(p=>W.inside(t,p)));
  }
  const seq=W.sequence(s,[id,a.actor,f.place,floor.map(key).sort()],30);
  check((variant.final===true)===!!seq?.complete);
  return {...site,types:W.types(a.types),damage:a.damage,password:a.password,seq};
}
function apply(n,row,{seq,...data}){
  W.record(n,row,seq);
  W.install(n,row,{...data,entered:{},started:{},welcome:[]});
}
function permits(s,place,point,method){
  graph(location(s,place)).position(point);
  check(['walk','teleport','portal','planar','ethereal','astral','feywild','shadowfell'].includes(method));
  return method==='walk'||!Object.values(s.wards??{}).some(t=>t.spell===id&&t.place===place&&
    W.live(s,t)&&W.inside(t,point));
}
// Call after each actual boundary change, including leaving the area, or
// once when initiative begins. No password or comparison text is exposed.
function contact(s,e,draw){
  const t=W.get(s,e,id),u=subject(s,e.actor);
  check(knownType(u.type)&&!u.dead&&u.kind!=='object'&&['enter','start','leave'].includes(e.reason));
  const here=u.place===t.place&&W.inside(t,u.position);
  check(here===(e.reason!=='leave'));
  if(e.reason==='start')check(s.turn.active===e.actor);
  else{
    graph(location(s,e.fromPlace)).position(e.from);
    check((e.fromPlace===t.place&&W.inside(t,e.from))!==here);
  }
  const world=structuredClone(s),row=world.wards[W.ref(e.instance)];
  world.revision++;
  if(e.reason==='leave'){
    row.welcome=row.welcome.filter(k=>k!==e.actor);return {world};
  }
  if(e.reason==='enter'&&e.verifiedWord===true){
    check(t.password&&traits(s,e.actor).canSpeak);
    if(!row.welcome.includes(e.actor))row.welcome.push(e.actor);
  }
  const ledger=e.reason==='start'?row.started:row.entered;
  if(ledger[e.actor]===e.turn)return {world};
  ledger[e.actor]=e.turn;
  if(!t.types.includes(u.type)||row.welcome.includes(e.actor))return {world};
  const event={id:e.actor};
  damage(world,event,{type:t.damage,...dice(draw,10,5)},{},draw);
  return {world,event};
}
module.exports={...W.rule({id,level:6,range:null,minutes:10,ritual:true,cost:100000,material,inspect,apply}),
  permits,contact};
