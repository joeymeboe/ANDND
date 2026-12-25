'use strict';
// 2014 DMG pp. 141, 192 and TCE p. 13. Host-only inventory projections.
// One actual paid cast per ring entry. The artificer instead prepares one
// reusable effect. An item user gets neither spell on a personal list.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const L=require('./dm-spell-lists.cjs'),A=require('./spell-access.cjs');
const Components=require('../game/spell-components.js'),Timing=require('../game/spell-timing.js');
const {sync,valid,subject}=require('./spell-rulings/host.cjs');
const Conditions=require('./spell-engine/conditions.cjs'),Focus=require('./spell-focus.cjs');
const Support=require('./spell-support.cjs'),Links=require('./spell-engine/links.cjs');
const {World,series}=require('./dm-spell-instant.cjs');
const ring='item-ring-of-spell-storing',art='artificer-spell-storing-item';
const edition='6d41e6897a3c92b87ca28814f474dbaa4b77927757e1885e8fa2b22e1dc73a8f';
const seat=k=>k==='hero'||k==='ally';
const num=(n,lo,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
const check=(v,m)=>{if(!v)throw Error('Stored spell: '+m)};
const group=new Map([ring,art].map(k=>[k,L.get(k)]));
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function article(s,instance){
  const items=s.spellItems;
  check(valid(instance)&&instance.length<=45&&Array.isArray(items)&&
    new Set(items.map(x=>x.instance)).size===items.length,'duplicate or unknown instance');
  const t=items.find(x=>x.instance===instance);
  check(group.has(t?.group)&&t.verified===true&&t.sourceAllowed===true&&t.quantity===1&&
    !t.destroyed&&!t.retired&&t.propertiesActive===true&&Array.isArray(t.stored)&&
    num(t.serial,0)&&t.serial<Number.MAX_SAFE_INTEGER,'unavailable item');
  return t;
}
function definition(lib,groupId,id){
  const row=lib.lookup(id),g=group.get(groupId);
  const route=g.routes.find(t=>t.rank===row?.level&&t.spells.includes(id));
  check(lib.edition===edition&&row?.id===id&&route?.access==='conditional'&&
    equal(row.casting,[[1,'action']]),'source or casting time');
  return {row,route};
}
function stamp(t,r){
  const {seal,...data}=r;
  // Detect accidental drift during a round trip. Trust comes from the
  // authenticated writer and source receipt, never a client-supplied hash.
  return hash([edition,L.digest,t.instance,t.group,data]);
}
function audit(lib,t){
  const isRing=t.group===ring;
  const keys=new Set();
  let spent=0;
  for(const r of t.stored){
    const {row}=definition(lib,t.group,r.id);
    check(seat(r.origin)&&num(r.serial,1,t.serial)&&!keys.has(r.serial)&&r.seal===stamp(t,r)&&
      num(r.modifier,-5,10)&&num(r.revision,1)&&num(r.proficiency,2,6),'damaged receipt');
    keys.add(r.serial);
    if(isRing){
      check(num(r.rank,row.level,5)&&r.attack===r.modifier+r.proficiency&&r.dc===8+r.attack&&
        ['int','wis','cha','con'].includes(r.ability)&&r.uses===1&&r.max===1,'original caster');
      spent+=r.rank;
    }else check(r.rank===row.level&&r.ability==='int'&&num(r.rest,1)&&num(r.level,11,20)&&
      r.max===Math.max(2,2*r.modifier)&&num(r.uses,1,r.max),'imbue');
  }
  check(isRing?spent<=group.get(ring).capacityRanks:t.stored.length<=1,'capacity');
  return spent;
}
function access(s,k){
  const p=s.casters[k];
  check(seat(k)&&p?.actor===k&&p.edition===edition&&s.effects&&
    !s.pending&&!s.interrupt&&!s.review&&!s.focusSave&&!s.turn.prompt&&!s.pendingContacts&&
    !s.pendingFall&&Conditions.traits(s,k).canAct,'actor or continuation');
  return p;
}
function begin(lib,s,e,kind){
  sync(s,e);
  check(e.kind===kind&&e.reviewed===true&&s.revision<Number.MAX_SAFE_INTEGER,'unreviewed request');
  const p=access(s,e.actor),t=article(s,e.instance);
  const {row,route}=definition(lib,t.group,e.id);
  const used=audit(lib,t);
  return {p,t,row,route,used};
}
function record(t,entry){
  const row={...entry,serial:++t.serial};
  t.stored.push({...row,seal:stamp(t,row)});
}
function permittedCast(s,k){
  check(subject(s,k).mayCast!==false&&!Conditions.active(s,k,'gaseous-form')&&
    !Conditions.active(s,k,'tensers-transformation')&&
    !Object.values(s.counterOffers??{}).some(ids=>ids.includes(k)),'unsupported interruption or cast');
}
// The host supplies its confirmed touch and uninterrupted casting window.
// Unsupported material recipes are rejected before payment. A valid cast
// into an overfull ring still expends the slot, with no ordinary effect.
function deposit(lib,s,e){
  const {p,t,row,used}=begin(lib,s,e,'deposit');
  const {actor,id,rank,mode,provider}=e;
  check(t.group===ring&&e.touch===true&&e.uninterrupted===true&&
    mode==='slot'&&num(rank,row.level,5)&&provider==='class','storage cast');
  permittedCast(s,actor);
  const gs=A.funding(p,id).filter(x=>x.provider===provider&&x.mode===mode&&x.rank===rank);
  const g=gs[0];
  check(gs.length===1&&!p.pools[g.pool].spell&&p.pools[g.pool].rank===rank&&
    g.stat===p.ability&&g.dc===p.dc&&g.attack===p.attack&&num(p.proficiency,2,6)&&
    num(g.attack-p.proficiency,-5,10)&&g.dc===8+g.attack,'unearned original cast');
  const spec={verbal:row.components.includes('V'),somatic:row.components.includes('S')};
  if(row.components.includes('M')){
    const m=e.material;
    check(e.materialReviewed===true&&valid(m?.id)&&(m.minCopper??0)===(row.costCp??0)&&
      !!m.consume===!!row.consumes,'material');
    spec.material=m;
  }else check(!e.material,'foreign material');
  const plan=Components.plan(p,spec),out=structuredClone(s);
  out.turn=Timing.use(out.turn,actor,'action',rank);
  out.casters[actor]=Components.pay(A.spend(out.casters[actor],e),plan);
  const item=article(out,e.instance),stored=used+rank<=group.get(ring).capacityRanks;
  if(stored)record(item,{origin:actor,id,rank,modifier:g.attack-p.proficiency,proficiency:p.proficiency,
    attack:g.attack,dc:g.dc,ability:g.stat,max:1,uses:1,revision:s.revision+1});
  audit(lib,item);
  out.lastStorage={kind:e.kind,actor,id,rank,stored,instance:t.instance};
  out.revision++;
  return out;
}
// A reviewed completed rest receipt belongs to its maker. Replacing an
// earlier object requires the host's complete inventory, even after transfer.
function imbue(lib,s,e){
  const {p,t,row,route}=begin(lib,s,e,'imbue');
  const {actor,id}=e,r=s.completedRests?.[actor];
  check(t.group===art&&t.holder===actor&&e.touch===true&&s.storageComplete===true&&
    t.eligibilityVerified===true&&(t.focusFor===actor||t.eligibleEquipment===true)&&
    p.cls==='artificer'&&p.level===p.characterLevel&&num(p.level,route.makerMin,20)&&
    p.ability==='int'&&num(p.attack-p.proficiency,-5,10)&&num(p.proficiency,2,6)&&
    r?.actor===actor&&r.verified===true&&r.complete===true&&r.kind==='long-rest'&&
    r.revision===s.revision&&num(r.serial,1)&&r.serial===e.rest&&
    (s.lastImbue?.[actor]??0)<r.serial,'maker, item or rest');
  const books=s.storageBooks?.[actor];
  check(Array.isArray(books)&&books.includes('tce')&&L.hasSource(row,books)&&
    L.lists(lib,{actor,cls:p.cls,level:p.level,books}).options.includes(id),'artificer list');
  const out=structuredClone(s);
  for(const x of out.spellItems.filter(x=>x.group===art)){
    audit(lib,x);
    if(x.stored[0]?.origin===actor){x.stored=[];x.serial++}
    if(x.instance===t.instance)check(x.stored.length===0,'other maker');
  }
  const modifier=p.attack-p.proficiency,max=Math.max(2,modifier*2);
  record(article(out,t.instance),{origin:actor,id,rank:row.level,level:p.level,modifier,
    proficiency:p.proficiency,ability:'int',rest:r.serial,max,uses:max,revision:s.revision+1});
  (out.lastImbue??={})[actor]=r.serial;
  out.lastStorage={kind:e.kind,actor,id,instance:t.instance};
  out.revision++;
  return out;
}
function offers(lib,s,actor,instance){
  access(s,actor);
  const t=article(s,instance);
  audit(lib,t);
  check(t.holder===actor,'custody');
  if(t.group===ring)check(t.worn===true&&t.attunedTo===actor&&t.attunementVerified===true,'attunement');
  else check(t.held===true,'not held');
  return t.stored.map(r=>{
    if(t.group===art){
      const owners=s.spellItems.filter(x=>x.group===art&&x.stored?.some(y=>y.origin===r.origin));
      check(s.storageComplete===true&&owners.length===1&&s.lastImbue?.[r.origin]===r.rest,'superseded item');
    }
    check(r.revision<=s.revision,'future receipt');
    const pool='item-'+instance;
    return {actor,stamp:s.sceneStamp,revision:s.revision,group:t.group,id:r.id,rank:r.rank,mode:'use',
      provider:pool,instance,serial:t.serial,entry:r.serial,uses:r.uses,
      grant:{id:r.id,rank:r.rank,mode:'use',provider:pool,pool,charges:1,itemInstance:instance,stat:'item',
        stored:{group:t.group,entry:r.serial,serial:t.serial,origin:r.origin,ability:r.ability,
          modifier:r.modifier,seal:r.seal,casting:t.group===ring},
        // The artificer's text supplies the maker's modifier only. No
        // choice of proficiency for an attack or save is inferred here.
        dc:r.dc??null,attack:r.attack??null}};
  });
}
function validate(lib,s,q){
  sync(s,q);
  const o=offers(lib,s,q.actor,q.instance).find(x=>x.entry===q.entry);
  check(o&&equal(o,q),'stale offer');
  return o.grant;
}
function project(lib,s,q){
  const g=validate(lib,s,q),p=structuredClone(s.casters[q.actor]);
  check(!p.grants.some(t=>t.itemInstance||t.staffInstance||t.award)&&!Object.hasOwn(p.pools,g.pool),
    'duplicate projection');
  p.grants.push(g);
  const r=article(s,q.instance).stored.find(t=>t.serial===q.entry);
  p.pools[g.pool]={max:r.max,remaining:r.uses,reset:'never',spell:r.id,rank:r.rank};
  return p;
}
function exempt(lib,s,actor,g,debit){
  const offer=offers(lib,s,actor,g.itemInstance).find(x=>x.entry===g.stored?.entry);
  check(offer&&equal(offer.grant,g)&&A.funding(s.casters[actor],g.id).some(v=>equal(v,g))&&
    debit.pool===g.pool&&debit.before===offer.uses&&debit.after===debit.before-1&&debit.units===1,
    'physical payment');
  return true;
}
// Compare the entire transient grant and balances before consuming one
// article use. Drop the temporary projection rather than saving its pool.
function settle(lib,s,q,before,after){
  const p=project(lib,s,q);
  check(equal(before,p)&&equal(A.spend(p,q),after),'debit');
  const items=structuredClone(s.spellItems),t=items.find(x=>x.instance===q.instance);
  const r=t.stored.find(x=>x.serial===q.entry);
  t.serial++;
  if(--r.uses===0)t.stored=t.stored.filter(x=>x.serial!==q.entry);
  else r.seal=stamp(t,r);
  audit(lib,t);
  return {items,caster:structuredClone(s.casters[q.actor])};
}
// A bounded effect adapter uses existing support rules. Re-evaluate the
// current scene and custody before consuming an action or item. Other
// effects require a host resolver, never a fallback to ordinary casting.
function activate(lib,s,e,scene,draw){
  sync(s,e);
  const {actor,offer:q,targets}=e;
  check(e.kind==='activate'&&e.reviewed===true&&q.actor===actor&&s.turn.active===actor&&
    s.turn.actions>0&&scene.revision===s.revision&&Array.isArray(targets),'activation');
  const p=project(lib,s,q),g=q.grant,cast=g.stored.casting;
  const effect=Support.spec(lib.lookup(q.id),g);
  if(effect.heal&&effect.heal.flat===null)effect.heal.flat=g.stored.modifier;
  const cmd={actor,id:q.id,rank:q.rank,mode:q.mode,provider:q.provider,targets};
  if(Object.hasOwn(e,'condition'))cmd.condition=e.condition;
  if(cast){
    permittedCast(s,actor);
    check(e.uninterrupted===true&&p.components.armorProficient===true,'ring casting');
  }
  World.bind(scene,actor,effect.target,targets);
  Support.validate(s,cmd,effect);
  const focus=effect.focus&&Focus.current(s,actor);
  check((focus?.instance??null)===e.replace,'focus confirmation');
  const staged={...s,casters:{...s.casters,[actor]:p}};
  exempt(lib,staged,actor,g,{pool:g.pool,units:1,before:q.uses,after:q.uses-1});
  const paid=settle(lib,s,q,p,A.spend(p,q)),out=structuredClone(s),rolls=[];
  if(focus)Focus.release(out,actor);
  out.spellItems=paid.items;
  if(cast)out.turn=Timing.use(out.turn,actor,'action',q.rank);
  else out.turn.actions--;
  Support.apply(out,cmd,effect,series(rolls,draw));
  out.lastStorage={kind:e.kind,actor,id:q.id,rank:q.rank,instance:q.instance,entry:q.entry,cast,rolls};
  out.revision++;
  return Links.reconcile(s,out);
}
module.exports=Object.freeze({ring,art,deposit,imbue,offers,project,exempt,settle,activate});
