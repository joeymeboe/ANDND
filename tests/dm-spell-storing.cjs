'use strict';
// Two independent disposable inventory histories. Each entry is generated
// by an earned depositor or maker and travels with its physical instance.
const assert=require('node:assert/strict');
const S=require('../campaign/dm-spell-storing.cjs'),X=require('../campaign/dm-spell-access.cjs');
const {library:lib,pilot,scene}=require('./spell-engine/pilot.cjs');
const {source}=require('./dm-spell-eligibility.cjs'),{earned}=require('./dm-spell-earned.cjs');
const {record}=require('./dm-spell-access.cjs');
const {current}=require('../campaign/spell-focus.cjs');
const Timing=require('../game/spell-timing.js');
const cold=s=>JSON.parse(JSON.stringify(s)),rows=[];
let refused=0;
function deny(fn){assert.throws(fn);refused++}
function setup(maker){
  const {state:s}=pilot();
  s.sceneStamp='room';
  s.storageComplete=true;s.storageBooks={hero:['tce']};
  s.units.ally.position.q=1;
  const user=X.rebuild(lib,record('ally','fighter',2));
  for(const [key,p] of [['hero',maker],['ally',user]]){
    s.casters[key]={...p,components:s.casters[key].components};
    Object.assign(s.units[key],{hp:5,maxHp:80});
  }
  return s;
}
function item(instance,group,extra={}){
  return {instance,group,holder:'hero',sourceAllowed:true,verified:true,propertiesActive:true,quantity:1,
    serial:0,stored:[],...extra};
}
const event=(s,kind,actor='hero')=>({kind,reviewed:true,actor,revision:s.revision,stamp:s.sceneStamp});
function next(s,actor='hero'){
  return {...cold(s),revision:s.revision+1,turn:Timing.next(s.turn,actor)};
}
function hand(s,actor,i=0){
  const out=next(s,actor),t=out.spellItems[i];t.holder=actor;
  if(t.group===S.ring)Object.assign(t,{worn:true,attunedTo:actor,attunementVerified:true});
  else t.held=true;
  return out;
}
const menu=(s,k=s.turn.active,i=0)=>S.offers(lib,s,k,s.spellItems[i].instance);
function use(s,offer,replace=null){
  const cmd={...event(s,'activate',offer.actor),offer,uninterrupted:true,replace,
    targets:offer.id==='detect-magic'?[]:[offer.actor]};
  return S.activate(lib,s,cmd,{...scene(s),revision:s.revision},()=>1);
}
function log(q,paid){
  const {group,actor,id,rank,grant:g}=q;
  rows.push({actor,group,id,rank,origin:g.stored.origin,modifier:g.stored.modifier,
    kind:g.stored.casting?'cast':'effect',usesBefore:q.uses,usesAfter:paid.spellItems[0].stored
      .find(t=>t.serial===q.entry)?.uses??0});
}
function ring(){
  const s=setup(cold(earned('hero','cure-wounds').caster));
  s.spellItems=[item('band',S.ring)];
  const load=(s,rank,extra={})=>S.deposit(lib,s,{...event(s,'deposit'),instance:'band',touch:true,
    uninterrupted:true,id:'cure-wounds',provider:'class',mode:'slot',rank,...extra});
  deny(()=>load(s,6));
  deny(()=>load(s,1,{touch:false}));
  deny(()=>load(s,1,{actor:'ally'}));
  const charged=load(s,4);
  assert.equal(charged.casters.hero.pools['slot-4'].remaining,s.casters.hero.pools['slot-4'].remaining-1);
  assert.equal(charged.turn.actions,0);
  assert.deepEqual(charged.units,s.units);
  const full=load(next(charged),1),overflow=load(next(full),1);
  assert.equal(overflow.lastStorage.stored,false);
  assert.equal(overflow.casters.hero.pools['slot-1'].remaining,full.casters.hero.pools['slot-1'].remaining-1);
  assert.deepEqual(overflow.spellItems,full.spellItems);
  deny(()=>menu(full));
  const ready=hand(overflow,'hero'),high=menu(ready)[0];
  const held=hand(ready,'ally'),[up,low]=menu(held);
  assert.equal(up.grant.dc,s.casters.hero.dc);
  assert.equal(up.grant.attack,s.casters.hero.attack);
  assert.equal(up.grant.stored.ability,'wis');
  deny(()=>use(held,high));
  deny(()=>menu(held,'hero'));
  const broken=cold(held);broken.spellItems[0].stored[0].attack++;
  deny(()=>menu(broken));
  const wrong=cold(held);wrong.spellItems[0].attunedTo='hero';
  deny(()=>use(wrong,up));
  const duplicate=cold(held);duplicate.spellItems.push(duplicate.spellItems[0]);
  deny(()=>menu(duplicate));
  const p=S.project(lib,held,up);
  deny(()=>S.settle(lib,held,up,p,p));
  const paid=use(cold(held),cold(up));
  assert.equal(paid.turn.otherCast,true);
  assert.equal(paid.units.ally.hp,held.units.ally.hp+4+up.grant.stored.modifier);
  assert.deepEqual(paid.casters,held.casters);log(up,paid);
  deny(()=>use(next(paid,'ally'),low));
  const again=hand(paid,'hero'),last=menu(again)[0];
  const empty=use(again,last);log(last,empty);
  assert.deepEqual(menu(empty),[]);
  assert.equal(empty.units.hero.hp,again.units.hero.hp+1+last.grant.stored.modifier);
  deny(()=>use(next(empty),last));
}
function imprint(s,rest,id='detect-magic',index=0){
  const a=cold(s);
  a.completedRests={hero:{actor:'hero',verified:true,complete:true,kind:'long-rest',serial:rest,revision:a.revision}};
  return S.imbue(lib,a,{...event(a,'imbue'),rest,id,touch:true,instance:a.spellItems[index].instance});
}
function artisan(){
  const maker=X.rebuild(lib,source('hero','artificer',11));
  assert(!maker.lists.prepared.includes('detect-magic'));
  const s=setup(maker);
  s.spellItems=[item('first',S.art,{eligibilityVerified:true,focusFor:'hero'}),
    item('second',S.art,{eligibilityVerified:true,focusFor:'hero'})];
  const junior=cold(s);
  junior.casters.hero=X.rebuild(lib,source('hero','artificer',10));
  deny(()=>imprint(junior,1));
  deny(()=>imprint(s,1,'alarm'));
  deny(()=>imprint(s,1,'fly'));
  const invalid=cold(s);invalid.spellItems[0].focusFor='ally';
  deny(()=>imprint(invalid,1));
  const stored=imprint(s,1);
  assert.deepEqual(stored.casters,s.casters);
  deny(()=>imprint(stored,1,'cure-wounds',1));
  deny(()=>menu(stored));
  const lent=hand(stored,'ally'),offer=menu(lent)[0];
  assert.equal(offer.uses,6);
  assert.equal(offer.grant.stored.modifier,3);
  const owner=hand(lent,'hero');
  deny(()=>use(owner,offer));
  const paid=use(cold(lent),cold(offer));log(offer,paid);
  assert.equal(paid.turn.actions,0);
  assert.equal(paid.turn.otherCast,false);
  assert.deepEqual(paid.casters,lent.casters);
  assert.equal(current(paid,'ally').spell,'detect-magic');
  assert(!current(paid,'hero'));
  const changed=imprint(next(paid),2,'cure-wounds',1);
  assert.deepEqual(menu(changed,'ally'),[]);
  assert.equal(changed.spellItems[1].stored[0].id,'cure-wounds');
  const kept=hand(paid,'hero'),active=use(kept,menu(kept)[0]);
  log(menu(kept)[0],active);
  assert.equal(current(active,'hero').spell,'detect-magic');
  assert.equal(current(active,'ally').spell,'detect-magic');
  const missing=next(active);deny(()=>use(missing,menu(missing)[0]));
  let history=active;
  // Spend the remaining uses on separate legal actions, preserving one
  // shared count when custody changes. No mutated counter fixtures.
  for(let left=4;left>0;left--){
    const n=next(history),q=menu(n)[0];
    assert.equal(q.uses,left);
    history=use(n,q,current(n,'hero').instance);
  }
  assert.deepEqual(menu(history),[]);
  assert.deepEqual(history.casters,s.casters);
  assert(current(history,'hero'));
}
ring();artisan();
assert.equal(new Set(rows.map(r=>r.group)).size,2);
console.log(JSON.stringify({edition:lib.edition,groups:2,rows,refused,ring:{capacity:5,overflowPaid:true},
  maker:{level:11,initial:6,remaining:0,superseded:true}},null,2));
