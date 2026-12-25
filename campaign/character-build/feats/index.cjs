'use strict';
// Earned previews only. The host supplies the pre-choice record and award.
// The only data accepted from a player is the exact set of choice fields.
const {isDeepStrictEqual:equal}=require('node:util');
const {fields,integer}=require('../../rules-expansion/record.cjs');
const {plain,keyOf,name,strings,unique}=require('../validate.cjs');
const {denial}=require('../templates.cjs');
const {library}=require('../spells.cjs');
const casting=require('../../dm-spell-access.cjs');
const lists=require('../../dm-spell-lists.cjs');
const catalog=require('./catalog.cjs');

let definitions;
function pinned(){
  if(!definitions)definitions=catalog.compile();
  return definitions;
}
const compile=()=>structuredClone(pinned());
function ensure(ok,reason){if(!ok)throw Error(reason)}
const families=['origins','feats','planarFeats','insignia','additionalFeats'];
const mod=score=>Math.floor((score-10)/2);
function gate(row,c){
  const {actor,level,award,acquisition,record:r,lineage:l}=c;
  const {id,data}=row;
  ensure(row.route!=='held'&&c.pin===row.revision&&c.approved.includes(row.source.digest),
    'Missing source approval');
  ensure(['hero','ally'].includes(actor)&&c.seat===actor&&integer(level,data.minLevel,20)&&
    r.policy.actor===actor&&r.policy.level===level,'Wrong actor or level');
  ensure(data.book==='phb'||r.policy.books?.includes(data.book),'Book unavailable');
  ensure(name(acquisition)&&strings(c.spent)&&unique(c.spent)&&!c.spent.includes(acquisition),
    'Choice already spent');
  const racial=award?.kind==='racial-feat';
  ensure(equal(award,{actor,level,id:acquisition,kind:racial?'racial-feat':'feat',verified:true}),
    'A matching earned feat award is required');
  if(racial){
    ensure(data.racial&&c.switches?.racialFeat===true&&level===1&&acquisition==='racial-feat-'+actor,
      'No racial creation allowance');
  }else ensure(c.switches?.feats===true,'Feats are disabled');
  ensure(strings(c.owned)&&unique(c.owned)&&!c.owned.includes(id)&&
    !families.some(k=>r[k]?.some(t=>t.group===id))&&!r.features?.learned?.some(t=>t.group===id),
    'Already acquired or incomplete ownership history');
  if(data.racial){
    const {race,subrace}=row.requires.find(t=>t.lineage).lineage;
    ensure(equal(l,{actor,verified:true,since:1,race,subrace})&&!r.policy.mark,
      'Matching verified lineage required');
  }
  // Validate the original book before deriving any new choices or modifiers.
  const base=casting.rebuild(library,r);
  if(data.racial){
    const ancestry=base.grants.filter(t=>t.provider.startsWith('race-')).map(t=>t.provider);
    if(l.subrace==='Drow')ensure(r.ancestry==='race-phb-elf-drow'&&ancestry.includes(r.ancestry),'Drow origin required');
    if(l.subrace==='High')ensure(ancestry.includes('race-phb-elf-high'),'High Elf origin required');
    if(l.subrace==='Wood')ensure(!ancestry.length&&!r.ancestry,'Conflicting Wood Elf origin');
    if(l.subrace==='Deep')ensure(ancestry.every(k=>k==='race-mpmm-deep-gnome'),'Conflicting gnome origin');
  }
  if(id==='feat-phb-ritual-caster')
    ensure(['int','wis'].some(k=>integer(c.scores?.[k],13,30)&&mod(c.scores[k])===r.mods[k]),
      'Ritual Caster requires Intelligence or Wisdom 13');
  return base;
}
function optionsFor(row,c,base){
  return row.choices.map(field=>{
    if(field.id==='stat'){
      const options=field.options.filter(k=>integer(c.scores?.[k],1,19)&&
        (!Object.hasOwn(c.record.mods,k)||mod(c.scores[k])===c.record.mods[k]));
      ensure(options.length,'No eligible score increase');
      return {...field,options};
    }
    if(field.id==='runes')return {...field,count:Math.floor(base.proficiency/2)};
    return field;
  });
}
function selections(options,picks){
  fields(picks,options.map(o=>o.id));
  for(const {id,count,options:domain} of options){
    const pick=picks[id],multi=['picks','runes','firsts'].includes(id);
    ensure(multi?strings(pick)&&unique(pick)&&pick.length===count:
      name(pick)&&(!domain||domain.includes(pick)),'Invalid '+id+' choice');
  }
}
function acquisition(row,c,picks,r,effects){
  const {actor,level}=c,group=row.id;
  const receipt={actor,group,since:level,verified:true,...picks};
  if(Object.hasOwn(picks,'stat')){
    const {stat}=picks,before=c.scores[stat],after=before+1;
    receipt.increase={stat,before,after};
    delete receipt.stat;
    // Project the actual change once. The modifier is derived, never a
    // second stackable bonus. The prepared reader rechecks its own limits.
    if(Object.hasOwn(r.mods,stat)){
      r.mods[stat]=mod(after);
      if(r.book)r.book.actor.mods[stat]=mod(after);
    }
    effects.push({type:'ability',id:stat,amount:1,before,after,modifier:mod(after)});
  }
  switch(group){
    case 'feat-phb-ritual-caster':
      fields(c.ritualBook,['actor','instance','group','present','inHand']);
      ensure(c.ritualBook.present===true&&c.ritualBook.inHand===true,'Ritual book required');
      receipt.scores=c.scores;
      receipt.book=c.ritualBook;
      break;
    case 'feat-phb-spell-sniper':
      ensure(equal(c.priorCasting,{actor,level,verified:true}),'Prior spellcasting required');
      receipt.priorCasting=true;
      break;
    case 'feat-xge-wood-elf-magic':
      receipt.lineage=c.lineage;
      break;
    case 'feat-mtf-svirfneblin-magic':
      if(!r.origins?.some(x=>x.group==='race-mpmm-deep-gnome'))receipt.lineage=c.lineage;
      break;
    case 'feat-tce-artificer-initiate':
      ensure(strings(c.tools)&&unique(c.tools)&&!c.tools.includes(picks.tool),'Tool training already owned or unknown');
      effects.push({type:'proficiency',category:'tool',id:picks.tool});
      break;
    case 'feat-erlw-aberrant-dragonmark':
      receipt.unmarked=c.unmarked;
      break;
    case 'feat-tce-telekinetic':
      receipt.prior=c.prior;
      break;
    case 'feat-dsotdq-divinely-favored':
      receipt.alignment=c.alignment;
      break;
    case 'feat-bgg-rune-shaper':
      if(c.carver!==undefined)receipt.carver=c.carver;
      break;
    case 'feat-dsotdq-initiate-of-high-sorcery':
      if(c.mage!==undefined)receipt.mage=c.mage;
      break;
  }
  return receipt;
}
function project(family,{row,context:c,picks}){
  let options=[];
  try{
    const definition=pinned().find(t=>t.id===row.id&&t.revision===row.revision);
    ensure(equal(definition,row)&&row.handler==='feat.'+family,'Changed feat definition');
    options=optionsFor(row,c,gate(row,c));
    selections(options,picks);
    const grants=[],r=structuredClone(c.record);
    const receipt=acquisition(row,c,picks,r,grants);
    // Standard XGE p. 74. This is a fixed grant, never an extra choice.
    for(const grant of row.grants)if(grant.type==='language'){
      const known=c.languages??[];
      ensure(strings(known)&&unique(known),'Invalid prior language list');
      if(!known.includes(grant.id))grants.push({...grant});
    }
    (r[family]??=[]).push(receipt);
    // This is the same reconstruction, including the additional, planar
    // and insignia adapters, that verifies class and origin dependencies.
    const projected=casting.rebuild(library,r);
    const rights=projected.grants.filter(g=>g.provider===row.id);
    ensure(rights.length,'No continuing spell right');
    for(const {provider,...right} of rights){
      const s=library.lookup(right.id);
      ensure(s?.id===right.id&&!s.tags.includes('restricted')&&lists.hasSource(s,r.policy.books??[]),
        'Unavailable spell');
      const use=right.mode==='use'&&right.pool?projected.pools[right.pool]:null;
      grants.push({type:'spell',...right,...(use?{max:use.max,reset:use.reset}:{})});
    }
    return {eligible:true,options,grants,reasons:[]};
  }catch(e){
    return denial(e.message||'Invalid feat acquisition',options);
  }
}
const bindings=Object.freeze({
  'feat.origins':args=>project('origins',args),
  'feat.feats':args=>project('feats',args),
  'feat.additionalFeats':args=>project('additionalFeats',args),
  'feat.planarFeats':args=>project('planarFeats',args),
  'feat.insignia':args=>project('insignia',args)
});

// This is an offer, never an award. Every selected entry must still go
// through evaluate, which checks the actual picks with the spell reader.
function racialOptions(context){
  try{plain(context)}catch{return []}
  if(context?.award?.kind!=='racial-feat')return [];
  const out=[];
  for(const row of pinned().filter(t=>t.data.racial)){
    try{
      const c=structuredClone(context);
      optionsFor(row,c,gate(row,c));
      out.push(keyOf(row));
    }catch{ /* Ineligible. Skip the prompt if the list is empty. */ }
  }
  return out;
}

module.exports=Object.freeze({inventory:catalog.inventory,compile,bindings,gaps:catalog.gaps,racialOptions});
