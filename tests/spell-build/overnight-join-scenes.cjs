'use strict';
// Public synthetic records only. Reuse the geometry and reviewed decisions
// from the original quotes, discard their isolated spell profiles.
const assert=require('node:assert/strict');
const {library}=require('../spell-engine/pilot.cjs');
const {prepare,mage}=require('./overnight-dispatch.cjs');
const S=require('./overnight-selector.cjs');
const Area=require('./overnight-world-area.cjs');
const D=require('../../campaign/spell-build/integration/overnight-dispatch.cjs');
const A=require('../../campaign/spell-build/integration/overnight-world-area.cjs');
const {record}=require('../dm-spell-access.cjs');
const {pick}=require('../dm-spell-learning.cjs');
const K=require('../../campaign/dm-spell-learning.cjs');
const P=require('../../campaign/spell-preparation.cjs'),L=require('../../campaign/dm-spell-lists.cjs');
const actor='hero';
function history(id,rank){
  const row=library.lookup(id);
  if(id==='mind-sliver'){
    const r=require('../dm-spell-access.cjs').wizard(actor);
    r.policy.optional=true;
    r.book=P.create(L.view(library,r.policy),{...r.book.actor,cantrips:[id,'light','message'],optional:true},
      {learned:r.book.learned[0],prepared:r.book.prepared});
    return r;
  }
  if(['intellect-fortress','tashas-mind-whip','spirit-shroud'].includes(id)||row.source==='egw')return require('./overnight-remaining-field.cjs').history(id);
  if(row.classes.includes('wizard')){
    if(rank>row.level)return mage(actor,[id,...({3:['haste'],4:['dimension-door'],5:['cone-of-cold'],6:['disintegrate']})[rank]]);
    return mage(actor,[id]);
  }
  const cls=['cleric','druid','paladin','bard','ranger','sorcerer','warlock'].find(k=>row.classes.includes(k));
  const sub={cleric:'phb-cleric-life',druid:'phb-druid-moon',paladin:'phb-paladin-devotion',
    ranger:'xge-ranger-gloom-stalker',sorcerer:'tce-sorcerer-clockwork-soul',warlock:'phb-warlock-fiend',bard:'phb-bard-lore'}[cls];
  const level=cls==='warlock'?Math.max(1,2*rank-1):['paladin','ranger'].includes(cls)?Math.max(5,4*rank-3):Math.max(5,2*rank-1);
  const r=record(actor,cls,level,'subclass-'+sub);
  r.policy.books=[...new Set(['tce','xge',row.source].filter(x=>x!=='phb'))];
  if(['cleric','druid','paladin'].includes(cls)){
    const {always,options}=L.lists(library,r.policy);
    const pool=options.filter(k=>library.lookup(k).level>0&&!always.includes(k));
    const count=cls==='paladin'?Math.floor(level/2)+r.mods.cha:level+r.mods.wis;
    const cantrips=options.filter(k=>library.lookup(k).level===0);
    const put=(xs,n)=>[...new Set([...xs.includes(id)?[id]:[],...xs])].slice(0,n);
    const draft={actor,cls,level,mods:r.mods,subclass:r.policy.subclass,always,
      cantrips:put(cantrips,cls==='paladin'?0:(cls==='cleric'?4:3)+Number(level>=10))};
    r.book=P.create(L.view(library,r.policy),draft,{prepared:put(pool,count)});
    return r;
  }
  r.steps=[];
  for(let i=1;i<=level;i++){
    const opt=K.options(library,r.policy,r.steps),ch=pick(opt);
    if(opt.school.includes(id)&&opt.newCount)ch.learn=[id,...ch.learn.filter(x=>x!==id)].slice(0,opt.newCount);
    if(opt.cantripOptions.includes(id)&&opt.cantripCount)ch.cantrips=[id,...ch.cantrips.filter(x=>x!==id)].slice(0,opt.cantripCount);
    r.steps.push(ch);
  }
  return r;
}
function fixture(id){
  const row=library.lookup(id),selected=S.table.has(id),area=A.areaIds.includes(id)||['mass-cure-wounds','chain-lightning','scorching-ray'].includes(id);
  const src=selected?S.sample(id):area?Area.fixture(id):null;
  const rank=src?.choice?.rank??row.level;
  const base=prepare('field',history(id,rank),[id]);
  let {s,g,history:ledger}=base;
  const sources={};
  if(src){
    const {casters,...room}=src.s;
    s={...s,...room};g=src.g;
    s.casters.hero.components=casters.hero.components;
    if(selected){
      sources.approvedFor=()=>src.offered;
      if(id==='jims-magic-missile')assert.equal(src.record.royalty.copper,300-200);
    }else{
      sources.choicesFor=()=>[src.choice];sources.groundFor=src.ground;
    }
  }else{
    const proof={actor,id,rank,stamp:g.stamp,revision:s.revision,reviewed:true};
    s.misleadOrigin={hero:'self'};
    s.audible={hero:{ally:true}};s.charmCombat={...proof,fighting:{ally:false}};
    s.compulsionHearing={...proof,reviewed:true,heardBy:['ally']};
    for(const [k,u] of Object.entries(s.units)){
      Object.assign(u,{hp:k==='ally'?20:80,maxHp:100,ac:12,temp:0,immune:[],resist:[]});
    }
    g.observers.hero.willing=['ally'];
    const subject=id==='goodberry'?{id:actor,label:'Caster'}:id==='fire-bolt'||id==='blight'?
      {id:'guardian',label:'Opponent'}:{id:'ally',label:'Companion'};
    if(id.endsWith('-restoration')){
      const kind=id==='greater-restoration'?'petrified':'poisoned';
      s.units.ally.conditions=[{kind,id:'affliction'}];subject.condition='affliction';
    }
    sources.subjectsFor=()=>({...proof,place:g.id,subjects:[subject]});
    for(const type of ['gem-encased-undead-eye','diamond-dust','platinum-plated-dragon-scale'])
      s.casters.hero.components.items.push({type,id:type,owner:actor,quantity:1,copper:50000});
  }
  if(!s.casters.hero.components.items.some(i=>i.type==='components'))
    s.casters.hero.components.items.push({id:'supplies',type:'components',owner:actor,quantity:1});
  const config=D.create(library,()=>g,[id],sources);
  return {s,g,config,ledger,rank};
}
module.exports={fixture,history};
