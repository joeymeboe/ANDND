'use strict';
// Test driver only. Commands, costs, progression, effects and validation stay
// with the same offline session that owns the player's journal.
const assert=require('node:assert/strict');
const hash=value=>require('node:crypto').createHash('sha256').update(JSON.stringify(value)).digest('hex');
const data=require('../shared-world/index.cjs'),{Characters:C}=require('../game-runtime.cjs');
const frozen=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  for(const item of Object.values(value))frozen(item);
  Object.freeze(value);
 }
 return value;
};
function model(id){
 assert(['mine','house'].includes(id),'Unregistered campaign');
 const mine=id==='mine',dm=require('../dm-house43.cjs').open(),src=data.catalog();
 const {generation}=require('../offline/pack/read.cjs');
 const engine=require('../offline/sync/engine.cjs').bind(dm,generation);
 const pack=src.data.pack,content=src.adventure;
 const areas=pack.areas.filter(a=>!!a.sourceId===mine).map(a=>a.id);
 const links=pack.links.filter(l=>areas.includes(l.from));
 const rows=[...src.records.values()].filter(a=>areas.includes(a.area)).concat(links);
 const inventory={areas,actions:rows.map(r=>r.id),gates:Object.fromEntries(rows.map(r=>[r.id,r.gate?[r.gate]:r.requires||[]])),
  triggers:mine?[]:Object.keys(pack.rules.events||{}),endings:['complete'],conditions:[],
  scope:'Registered public area actions and links. Confirmed selections only. Private rooms, repeated triggers, distinct narrative endings and arbitrary creator builds are not enumerated.'};
 const revision=hash([id,engine.scope,src.identity,mine?content.revision:null]);
 const p={id,revision,links:links.map(({id,to})=>({id,to}))};
 const known=new WeakMap(),views=new WeakMap();
 function project(cp){
  const {state,view,stamp}=engine.inspect(cp),s=state.play,active=s.actor;
  assert.equal(s.campaign,mine?'mine':undefined);
  const area=s.members[active].place;
  const areaId=areas.includes(area)?area:hash([id,area]);
  const mode=s.ending==='Defeat'?'defeat':view.outcome?'complete':s.fight?'combat':'exploration';
  const commands=s.history.map(row=>row.id);
  const wrapped=frozen({cp,areaId,mode,active,commands,done:s.journey?.done||[],world:{fired:s.journey?.state?.fired||{}}});
  known.set(wrapped,{state,view,stamp});
  return wrapped;
 }
 function start({seed,party='standard'}){
  assert(['standard','reverse'].includes(party));
  const K=C.house43.creator,pair=['mystic','pugilist'].map(cls=>K.defaults(cls));
  if(party==='reverse')pair.reverse();
  const play=hash([id,seed,party]).slice(0,32);
  return project(engine.entry(null,{op:'new',play,width:390,operation:hash([play,'new']).slice(0,32),seed,
   draft:K.party(...pair),...(mine?{campaign:id}:{})}).next);
 }
 function view(s){
  if(views.has(s))return views.get(s);
  const {state,view:v}=known.get(s),b=state.play;
  const authored=dm.scene(state).actions;
  const carry=dm.carry(state,s.cp.prefs.values.carry);
  const actions=[];
  for(const offer of v.actions){
   // An approach label is not an issued at-site command. Individual
   // authorized walking steps remain available to the search.
   if(offer.atSite===false||carry.choices[offer.id]?.blocked)continue;
   const a=authored.find(x=>x.id===offer.id);
   const op=a?.op??offer.verb;
   const kind=op==='step'?'walk':op==='go'?'link':op;
   const target=op==='confirm'?b.pending?.key:undefined;
   const coverageId=inventory.actions.find(x=>x===target||src.token(x)===target);
   actions.push({id:offer.id,kind,...(coverageId?{coverageId}:{})});
  }
  const result=frozen({areaId:s.areaId,mode:s.mode,active:s.active,round:b.fight?.round??0,clock:b.clock,
   actors:['hero','ally'].map(k=>({hp:dm.member(state,k).hp})),actions});
  views.set(s,result);return result;
 }
 function act(s,choice){
  const offer=view(s).actions.find(a=>a.id===choice);assert(offer,'Unissued ID');
  const {state,stamp}=known.get(s),cp=s.cp;
  const q={op:'choose',play:cp.play,width:390,operation:hash([cp.digest,choice]).slice(0,32),choice,stamp,routine:0};
  if(offer.kind==='advance'){
   const member=dm.member(state,s.active),level=member.level+1;
   q.advance={level,picks:C.house43.level(member,level).picks};
  }
  return project(engine.entry(cp,q).next);
 }
 function save(s){assert(known.has(s));return {revision,cp:s.cp}}
 function restore(json){
  const saved=JSON.parse(json);assert.equal(saved.revision,revision);
  return project(saved.cp);
 }
 return {p,inventory,reader:{start,act,view,save,restore},key:s=>s.cp.digest,outcome:s=>s.mode==='complete'?['complete']:[]};
}
module.exports={model};
