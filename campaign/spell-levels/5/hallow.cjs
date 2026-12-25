'use strict';
// PHB 249. One surveyed site, no custom riders. Gates and traits are
// additional restrictions or modifiers for the host, never travel grants.
const {ceremony,check,valid,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {integer,distance,key,save,coords}=require('../../dm-spell-containment.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {ledger}=require('../shared/bonus.cjs');
const id='hallow';
const barred=['celestial','elemental','fey','fiend','undead'];
const mental=['charmed','frightened','possessed'];
const energy=['acid','cold','fire','force','lightning','necrotic','poison','psychic','radiant','thunder'];
const creatures=['courage','energy-protection','energy-vulnerability','extradimensional-interference','fear','tongues'];
const area=['darkness','daylight','everlasting-rest','silence'];
function rider(x){
  if(x===null)return null;
  check(x&&typeof x==='object'&&!Array.isArray(x));
  const mode=x.mode;
  if(area.includes(mode)){check(Object.keys(x).length===1);return {mode}}
  check(creatures.includes(mode));
  const z={mode,scope:x.scope};
  if(x.scope==='type'){check(Conditions.knownType(x.type));z.type=x.type}
  else if(x.scope==='followers'){check(valid(x.leader));z.leader=x.leader}
  else check(x.scope==='all');
  if(mode.startsWith('energy-')){check(energy.includes(x.damage));z.damage=x.damage}
  check(Object.keys(z).length===Object.keys(x).length);
  return z;
}
function active(s,place){
  return s.effects.filter(t=>t.spell===id&&t.place===place&&!t.suppressed&&Conditions.inTime(s,t));
}
function at(s,place,p){
  const point=measured(s,place,p);
  const rows=active(s,place).filter(t=>distance(point,t.origin)<=t.radius);
  check(rows.length<=1);
  return rows[0]??null;
}
function here(s,k){
  const u=subject(s,k);check((u.width??1)===1);
  return at(s,u.place,u.position);
}
function forbidden(t,u){
  check(Conditions.knownType(u.type));
  return barred.includes(u.type)&&!t.exclude.includes(u.type);
}
function blocksEntry(s,k,place,to){
  const row=at(s,place,to);
  return !!row&&here(s,k)!==row&&forbidden(row,subject(s,k));
}
function prevents(s,k,source,kind){
  check(mental.includes(kind));
  const row=here(s,k);
  return !!row&&forbidden(row,subject(s,source));
}
function applies(t,u){
  const x=t.extra;
  if(!x||!creatures.includes(x.mode))return false;
  if(x.scope==='type'){check(Conditions.knownType(u.type));return x.type===u.type}
  if(x.scope==='followers'){check(Array.isArray(u.follows));return u.follows.includes(x.leader)}
  return true;
}
function traits(s,k){
  const t=here(s,k);
  if(!t||!applies(t,subject(s,k))||t.ignore.includes(k))return {};
  const {mode,damage}=t.extra;
  switch(mode){
    case 'energy-protection':return {resist:[damage]};
    case 'energy-vulnerability':return {vulnerable:[damage]};
    case 'extradimensional-interference':return {blocks:['teleport','planes','extradimensional']};
    case 'fear':return Conditions.immunities(s,k).has('frightened')?{}:{frightened:true};
    case 'courage':return {cannotBeFrightened:true};
    case 'tongues':return {tongues:true};
  }
}
function understands(s,listener,speaker){
  return !!traits(s,listener).tongues&&here(s,listener)===here(s,speaker);
}
// Read both ends of a sound path. A darkness/daylight threshold is
// exclusive and refers to spell level, never the class level of its caster.
function field(s,place,p){
  const t=at(s,place,p);
  switch(t?.extra?.mode){
    case 'silence':return {soundIn:false,soundWithin:false};
    case 'everlasting-rest':return {blocksRaisingInterred:true};
    case 'darkness':return {dark:true,noOrdinaryLight:true,blocksLightBelow:t.rank};
    case 'daylight':return {bright:true,blocksDarknessBelow:t.rank};
    default:return {};
  }
}
// Attach to one completed host movement leg or one real start of turn.
// Compare the two frames; no move, new turn, or extra revision is generated.
function boundary(before,after,e,scene,draw){
  sync(before,e);
  const k=e.actor,entry=e.kind==='move',start=e.kind==='turn-start';
  check(after.revision===before.revision+1&&after.sceneStamp===before.sceneStamp&&
    e.reviewed===true&&integer(e.turn)&&after.turnNo===e.turn&&scene.revision===after.revision&&
    typeof e.attempt==='boolean'&&!after.pending&&!after.interrupt&&!after.turn.prompt&&
    (entry&&before.turnNo===after.turnNo||start&&before.turnNo+1===after.turnNo&&after.turn.active===k));
  const n=structuredClone(after),from=here(before,k),to=here(n,k);
  const old=subject(before,k),u=subject(n,k),changed=from?.instance!==to?.instance;
  check(!u.dead&&u.kind!=='object'&&(entry?changed:!changed&&to&&old.place===u.place&&
    key(old.position)===key(u.position)));
  const events=[],{die,rolls}=ledger(draw);
  if(entry&&from){
    const prior=active(n,from.place).find(r=>r.instance===from.instance);
    check(prior);
    prior.ignore=prior.ignore.filter(t=>t!==k);
  }
  if(to){
    check(to.instance===e.instance&&active(before,to.place).some(t=>t.instance===to.instance));
    if(entry){
      check(!forbidden(to,u));
      for(const c of Conditions.list(n,k)){
        if(!mental.includes(c.kind))continue;
        if(!prevents(n,k,c.caster,c.kind))continue;
        // A linked transfer of control also needs its own body-return
        // adapter. Never discard such a link as if it were a sheet flag.
        check(!n.effects.some(t=>t.target===k&&t.conditionId===c.id&&t.spell==='magic-jar'));
        Conditions.remove(n,k,c.id);
        events.push({removed:c.id});
      }
    }
  }else check(from?.instance===e.instance);
  if(to&&applies(to,u)&&!to.ignore.includes(k)){
    const field=entry?'entries':'starts';
    const previous=to[field][k]??-1;
    check(previous<e.turn||entry&&previous===e.turn&&!e.attempt);
    to[field][k]=e.turn;
    if(e.attempt){
      const result=save(n,scene,k,'cha',to.dc,0,die,to.extra.mode==='fear'?['frightened']:[]);
      if(result.passes)to.ignore.push(k);
      events.push({save:result});
    }
  }else check(!e.attempt);
  n.lastHallow={actor:k,kind:e.kind,instance:e.instance,turn:e.turn,rolls,events};
  return n;
}
const handler=ceremony({id,level:5,casting:[24,'hour'],range:['point','touch',null],
  target:{kind:'point',range:5,sight:false},duration:['permanent',null,null],
  material:'herbs-oils-incense',copper:100000,consume:true,
  inspect(s,q,a){
    const origin=coords(measured(s,a.place,q.point)),{radius,exclude}=a;
    check(a.touch===true&&a.surveyed===true&&a.clearVolume===true&&key(origin)===key(a.origin)&&
      integer(radius)&&radius>0&&radius<=60&&radius%5===0&&Array.isArray(exclude)&&
      exclude.every(t=>barred.includes(t))&&new Set(exclude).size===exclude.length);
    const grant=s.casters[q.actor].grants.find(g=>g.id===id&&g.rank===q.rank&&
      g.provider===q.provider&&g.mode===q.mode);
    check(integer(grant?.dc)&&grant.dc>0);
    const overlap=active(s,a.place).some(t=>distance(origin,t.origin)<=radius+t.radius);
    return {place:a.place,origin,radius,exclude:exclude.slice(),extra:rider(a.extra),overlap,dc:grant.dc};
  },
  apply(s,c,{overlap,...details}){
    s.last.events=[{overlap}];
    if(!overlap)s.effects.push({spell:id,instance:c.instance,caster:c.actor,target:c.actor,
      rank:c.rank,start:s.clock,until:null,concentration:false,...details,ignore:[],entries:{},starts:{}});
  }});
module.exports=Object.freeze({...handler,blocksEntry,prevents,traits,understands,field,boundary});
