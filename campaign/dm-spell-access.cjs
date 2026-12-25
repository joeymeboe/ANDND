'use strict';
// Private host adapter. Populate records from the authoritative character,
// advancement, inventory and event owners only. Never accept a record, grant,
// serial or projection from a player request. No dice or payment at query time.
const {isDeepStrictEqual:equal}=require('node:util');
const Access=require('./spell-access.cjs'),L=require('./dm-spell-lists.cjs');
const K=require('./dm-spell-learning.cjs'),P=require('./spell-preparation.cjs');
const B=require('./dm-spell-background.cjs'),R=require('./dm-spell-rights.cjs');
const T=require('./dm-spell-traits.cjs'),W=require('./dm-spell-wands.cjs');
const S=require('./dm-spell-staff.cjs'),A=require('./dm-spell-awards.cjs');
const O=require('./dm-spell-objects.cjs');
const staffs=new Set(require('./dm-spell-staff.json').rows.map(t=>t.id));
const wands=new Set(['dmg-item-281','dmg-item-282',...require('./dm-spell-conditions.json').rows
  .filter(t=>t.authority==='held-attuned-wand').map(t=>t.id)]);
const known=['fighter','rogue','bard','sorcerer','ranger','warlock'];
const prepared=['cleric','druid','paladin','artificer','wizard'];
const seats=['hero','ally'];
function need(ok,why){if(!ok)throw Error('Casting record: '+why)}
function sameList(a,b){return equal([...a].sort(),[...b].sort())}
// SCAG p. 126. Only the two selections in this edition's 0–7 index.
// Higher ranks stay with the character owner, never the command.
function mandatory(lib,h,mastery){
  const list=L.lists(lib,h);
  const choices=h.subclass?L.get(h.subclass).routes.filter(t=>t.access==='always-prepared'&&
    t.count&&t.min<=h.level&&(!t.set||t.option===h.choice)):[];
  if(!choices.length){need(mastery===undefined,'unearned mastery');return list.always}
  need(h.subclass==='subclass-scag-cleric-arcana'&&mastery?.verified===true&&
    mastery.actor===h.actor&&mastery.earned===17&&Array.isArray(mastery.picks)&&
    mastery.picks.length===2&&choices.length===2,'mastery receipt');
  for(const [i,t] of choices.entries()){
    const id=mastery.picks[i],s=lib.lookup(id);
    need(t.count===1&&t.spells.includes(id)&&s.level===6+i&&s.classes.includes('wizard')&&
      !s.tags.includes('restricted')&&L.hasSource(s,h.books??[]),'mastery selection');
  }
  return [...list.always,...mastery.picks].sort();
}
function preparedProfile(lib,record){
  const {policy:h,book,mods,background,bonusCantrips=[]}=record;
  const {actor,cls,level,books=[],subclass=null,optional=false}=h;
  const a=book.actor,list=L.lists(lib,h);
  const school=record.school;
  if(school)need(cls==='wizard'&&level>=2&&!subclass&&school.actor===actor&&school.verified===true&&
    /^school-of-(abjuration|conjuration|divination|enchantment|evocation|illusion|necromancy|transmutation)$/.test(school.id),
    'school record');
  need(a.actor===actor&&a.cls===cls&&a.level===level&&a.optional===optional&&
    a.subclass===(school?.id??subclass)&&equal(a.mods,mods)&&
    sameList(a.always,mandatory(lib,h,record.mastery)),'book identity or mandatory list');
  const moon=subclass==='subclass-phb-druid-moon'&&level>=14;
  need(moon?equal(list.bonus,['alter-self']):!list.bonus.length,'outside learned spells');
  const stars=subclass==='subclass-tce-druid-stars'&&level>=2,map=record.starMap;
  if(stars)need(map?.actor===actor&&map.verified===true&&typeof map.held==='boolean'&&
    typeof map.instance==='string'&&/^[a-z][a-z0-9-]{0,45}$/.test(map.instance),'map possession');
  else need(map===undefined,'unearned map');
  const choices=subclass?L.get(subclass).routes.filter(t=>t.min<=level&&t.count&&
    t.access==='known'&&(!t.set||t.option===h.choice)):[];
  const extra=stars&&(!map.held||a.cantrips.includes('guidance'))?[]:[...list.cantrips];
  if(school?.id==='school-of-illusion'||subclass==='subclass-phb-wizard-illusion'){
    const x=record.illusion;
    need(level>=2&&x?.actor===actor&&x.verified===true&&x.earned===2&&
      typeof x.knewMinorIllusion==='boolean','illusion acquisition');
    const ordinary=L.lists(lib,{...h,level:2,subclass:null}).options;
    need(x.knewMinorIllusion?a.cantrips.includes('minor-illusion')&&x.choice!=='minor-illusion'&&
      ordinary.includes(x.choice)&&lib.lookup(x.choice).level===0:x.choice==='minor-illusion','illusion cantrip');
    extra.push(x.choice);
  }else need(!record.illusion,'unexpected illusion grant');
  need(choices.length===bonusCantrips.length,'bonus selections');
  for(const [i,t] of choices.entries()){
    const picks=bonusCantrips[i];
    need(Array.isArray(picks)&&picks.length===t.count&&
      picks.every(id=>t.spells.includes(id)&&lib.lookup(id).level===0&&L.hasSource(lib.lookup(id),books)),
      'bonus cantrip');
    extra.push(...picks);
  }
  const limit=cls==='paladin'?0:({cleric:3,wizard:3,druid:2,artificer:2})[cls]+
    Number(level>=(cls==='artificer'?10:4))+Number(level>=(cls==='artificer'?14:10));
  need(a.cantrips.length===limit,'class cantrip count');
  if(cls==='wizard'&&level<4&&subclass?.startsWith('subclass-egw-wizard-')){
    need(level>=2,'school before selection');
    const first={...h,level:1,subclass:null};
    const initial=background?B.view(lib,first,background):L.view(lib,first);
    const added=a.cantrips.filter(id=>!initial.lookup(id)?.classes.includes('wizard'));
    if(added.length)need(level===3&&books.includes('tce')&&record.practice?.kind==='long-rest'&&
      record.practice.level===3&&Number.isSafeInteger(record.practice.serial)&&record.practice.serial>0&&
      equal(added,record.practice.formula?[record.practice.formula]:[]),'unearned school cantrip');
  }
  const view=background?B.view(lib,h,background):L.view(lib,h);
  if(cls==='wizard'&&!background)L.wizardCheck(lib,h,book.learned,book.copied);
  const input=cls==='wizard'&&background?B.wizardCheck(lib,h,background,book):P.input(view,book);
  input.cantrips.push(...extra);
  if(stars&&!map.held)input.always=input.always.filter(id=>id!=='guiding-bolt');
  const p=Access.derive(lib,input);
  if(moon||stars&&map.held){
    const id=moon?'alter-self':'guiding-bolt',rank=lib.lookup(id).level;
    const pool=moon?null:subclass+'-'+id;
    if(pool)p.pools[pool]={max:p.proficiency,remaining:p.proficiency,reset:'long',spell:id,rank};
    p.grants.push({id,provider:subclass,stat:'wis',attack:p.attack,dc:p.dc,mode:'use',pool,rank});
  }
  return p;
}
function rebuild(lib,record){
  const {edition,revision,policy:h,mods,origins=[],ancestry,feats=[],club}=record;
  const {actor,cls,level,books=[]}=h;
  need(seats.includes(actor)&&edition===lib.edition&&revision===L.digest,'version or actor');
  need(!('always' in record||'grants' in record||'pools' in record||'items' in record),'derived input');
  const simple=known.includes(cls)&&(!['fighter','rogue'].includes(cls)||h.subclass);
  if(!prepared.includes(cls))need(!record.mastery&&!record.starMap&&!record.illusion&&!record.school,'foreign preparation');
  let p;
  if(simple){
    need(!record.book&&!record.bonusCantrips,'known history only');
    p=K.replay(lib,h,record.steps,mods,{},record.training,record.background??undefined).caster;
  }else if(prepared.includes(cls)){
    need(!record.steps,'preparation only');
    p=preparedProfile(lib,record);
  }else{
    need(['fighter','rogue','barbarian','monk','pugilist'].includes(cls)&&!h.subclass&&
      !record.steps&&!record.book&&!record.background&&!record.bonusCantrips,'unbound class');
    p=Access.derive(lib,{actor,cls,level,mods});
  }
  const common={actor,edition,revision,books,mods};
  for(const f of feats)need(books.includes('tce')&&f.actor===actor&&f.verified===true&&
    Number.isSafeInteger(f.since)&&f.since>=1&&f.since<=level,'feat acquisition');
  p=R.bind(lib,p,{...common,ancestry,feats,club});
  p=require('./dm-spell-paths.cjs').bind(lib,p,record);
  p=require('./dm-spell-marks.cjs').bind(lib,p,record);
  p=T.bind(lib,p,{...common,origins});
  p=require('./dm-spell-rituals.cjs').bind(lib,p,record);
  p=require('./dm-spell-additional-feats.cjs').bind(lib,p,record);
  p=require('./dm-spell-planar.cjs').bind(lib,p,record);
  p=require('./dm-spell-insignia.cjs').bind(lib,p,record);
  return require('./dm-spell-legacy.cjs').bind(lib,p,record);
}
function start(lib,records){
  return Object.fromEntries(seats.map(actor=>{
    const p=rebuild(lib,records[actor]);need(p.actor===actor,'swapped sheets');
    return [actor,R.begin(p)];
  }));
}
function restore(lib,host,actor){
  need(seats.includes(actor)&&Number.isSafeInteger(host.revision)&&host.revision>=0,'revision');
  const p=rebuild(lib,host.records[actor]);
  need(p.actor===actor,'swapped policy');
  return R.restore(p,host.balances[actor]);
}
function unique(rows,key){
  need(Array.isArray(rows)&&new Set(rows.map(key)).size===rows.length,'duplicate instance');
}
// No default item on a failed check. A lawful class choice is independent
// of any unrelated unequipped, suppressed or unavailable item.
function query(lib,host,actor,id){
  const base=restore(lib,host,actor);
  need(!host.pending&&!host.interrupt&&lib.lookup(id)?.id===id,'inactive or unknown');
  const routes=[],external=[],items=host.spellItems??[],awards=host.spellAwards??[];
  unique(items,t=>t.instance);unique(awards,t=>t.state.instance);
  function include(kind,p,accept,instance=null){
    for(const grant of Access.funding(p,id).filter(accept)){
      const {rank,mode,provider,pool,dc,attack,stat}=grant;
      const cost=grant.award?.units??grant.charges??Number(!!pool);
      const count=kind==='award'?awards.find(t=>t.state.instance===instance).state.remaining:
        pool?p.pools[pool].remaining:null;
      const choice={revision:host.revision,serial:host.balances[actor].serial,actor,id,
        rank,mode,provider,kind,instance,stat,dc,attack,cost,count,
        ...(grant.ritualBook?{ritualBook:grant.ritualBook}:{}),
        ...(grant.activation?{activation:grant.activation}:{})};
      need(!routes.some(x=>x.provider===provider&&x.mode===mode&&x.rank===rank),'ambiguous origin');
      routes.push(choice);
    }
  }
  include('personal',base,()=>true);
  for(const item of items){
    if(item.held!==true||item.destroyed||item.retired||item.propertiesActive===false)continue;
    const {instance,group}=item;
    if(group==='item-spell-scroll'&&item.owner===actor&&item.identified&&item.quantity===1){
      if(lib.resolve(item.ref).id!==id)continue;
      const policy=host.records[actor].policy;
      if(policy.subclass||policy.discovery||!base.ability||
         !L.lists(lib,{...policy,level:20}).options.includes(id))continue;
      external.push({kind:'scroll',offer:O.scroll(lib,base,{item,policy,revision:host.revision})});
      continue;
    }
    if(item.holder!==actor)continue;
    if(staffs.has(group)){
      if(item.attunedTo!==actor||!item.attunementVerified||!item.propertiesActive||
        !require('./dm-spell-staff.json').rows.find(x=>x.id===group).classes.includes(base.cls)||
        (host.specialActivations!==true&&['conjure-elemental','awaken'].includes(id))||
        !S.offers(base,item).some(x=>x.id===id))continue;
      include('staff',S.project(base,item,id,host.specialActivations),g=>g.staffInstance===instance,instance);
    }else if(wands.has(group)){
      if(!['dmg-item-281','dmg-item-282'].includes(group)&&
        (item.attunedTo!==actor||!item.attunementVerified||!item.spellcasterVerified))continue;
      if(W.offers(item,actor).some(x=>x.id===id))
        include('wand',W.project(base,item,id),g=>g.itemInstance===instance,instance);
    }
  }
  if(host.awardsActive===true&&(id!=='misty-step'||host.specialActivations===true))for(const {proof,state} of awards){
    if(proof.actor!==actor)continue;
    for(const q of A.offers(proof,state,actor))if(q.id===id)
      include('award',A.project(base,proof,state,q,host.specialActivations),g=>!!g.award,state.instance);
  }
  return {routes,external,limits:{rank:base.maxLearnedRank,pact:base.pactRank,
    prepare:prepared.includes(base.cls)?Access.prepareLimit(base,host.records[actor].mods):null}};
}
function project(lib,host,choice){
  const {actor,id,kind,instance}=choice;
  need(query(lib,host,actor,id).routes.some(x=>equal(x,choice)),'expired offer');
  const p=restore(lib,host,actor);
  if(kind==='personal')return p;
  if(kind==='award'){
    const {proof,state}=host.spellAwards.find(x=>x.state.instance===instance);
    const q=A.offers(proof,state,actor).find(t=>t.id===id);
    return A.project(p,proof,state,q,host.specialActivations);
  }
  const item=host.spellItems.find(t=>t.instance===instance);
  return kind==='staff'?S.project(p,item,id,host.specialActivations):W.project(p,item,id);
}
// At the engine's first debit, before any counter. The supplied state pair
// belongs to the transaction writer. Verify the chosen grant again and only
// persist a personal history after removing the transient item projection.
function settle(lib,host,choice,s,paid,draw){
  const {actor,kind}=choice,rebuilt=project(lib,host,choice);
  const before=s.casters[actor],after=paid.casters[actor],q=paid.interrupt?.choice??paid.last?.choice;
  need(q&&['revision','actor','id','provider','mode','rank'].every(k=>q[k]===choice[k])&&
    s.revision===host.revision&&paid.revision===s.revision+1&&!s.pending&&!s.interrupt&&!paid.pending,
    'payment boundary');
  for(const key of Object.keys(rebuilt))need(equal(before[key],rebuilt[key]),'changed profile');
  need(equal(s.spellItems,host.spellItems)&&equal(s.spellAwards,host.spellAwards)&&
    equal(paid.spellItems,s.spellItems)&&equal(paid.spellAwards,s.spellAwards),'changed inventory');
  const expected=Access.spend(before,q);
  for(const key of Object.keys(rebuilt))need(equal(after[key],expected[key]),'unexpected payment');
  const next=structuredClone(host);
  let state=structuredClone(paid),receipt=null;
  if(kind==='award'){
    need(host.awardsActive===true&&s.awardsActive===true,'award inactive');
    const settled=A.settle(s,paid,q);
    state=settled.state;next.spellAwards=structuredClone(state.spellAwards);receipt=settled.cost;
  }else if(kind==='staff'||kind==='wand'){
    const {items,caster,...extra}=(kind==='staff'?S:W).settle(s.spellItems,before,after,q,draw);
    next.spellItems=items;state.spellItems=structuredClone(items);state.casters[actor]=caster;receipt=extra;
  }
  const current=state.casters[actor];
  need(!current.grants.some(g=>g.itemInstance||g.staffInstance||g.award)&&
    !Object.keys(current.pools).some(k=>/^(item|award)-/.test(k)),'leaked projection');
  next.balances[actor]=R.record(host.balances[actor],current,choice.serial);
  next.revision=paid.revision;
  return {host:next,state,receipt};
}
function recover(host,event){
  const {actor}=event;
  need(seats.includes(actor)&&event.verified===true&&!host.pending&&!host.interrupt,'recovery authority');
  const current=host.balances[actor],updated=R.recover(current,event);
  if(equal(current,updated))return structuredClone(host);
  need(event.revision===host.revision,'stale recovery');
  const next=structuredClone(host);
  next.balances[actor]=updated;next.revision++;
  return next;
}
module.exports=Object.freeze({rebuild,start,restore,query,project,settle,recover,mandatory});
