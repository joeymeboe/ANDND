'use strict';
// Read-only diagnostics for the four held spell families. No provider,
// permission, usable grant, spend, or persistent feat is returned.
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C}=require('../../game-runtime.cjs');
const {create}=require('../engine.cjs');
const {check,plain,fields,strings,unique,name,keyOf}=require('../validate.cjs');
const {library}=require('../spells.cjs');
const legacy=create([require('./index.cjs')]);
const N=require('./nieb-next.cjs');
const lists=require('../../dm-spell-lists.cjs');
const access=require('../../dm-spell-access.cjs');
const rituals=require('../../dm-spell-rituals.cjs');
const prep=require('../../spell-preparation.cjs');
const deny=()=>({eligible:false,grants:[],inspected:false});
const valid=v=>check(v,'Unverified spell feat');
const mental=['int','wis','cha'];
const limits=['acid','cold','fire','lightning','thunder'];
function checkSheet(c){
  const a=c.sheet;
  valid(c.actor===a.id&&['hero','ally'].includes(c.actor)&&c.actor===c.seat&&
    a.creator===2&&c.level===a.level&&c.level===1&&['fighter','wizard'].includes(a.cls)&&
    a.origin==='Human'&&!a.racialAward&&c.switches?.feats===true&&
    name(c.acquisition)&&strings(c.spent)&&unique(c.spent)&&!c.spent.includes(c.acquisition)&&
    equal(c.award,{actor:c.actor,kind:'feat',verified:true,id:c.acquisition,level:c.level})&&
    equal(c.owned,[])&&c.record===undefined&&strings(c.approved)&&c.approved.includes(lists.digest));
  C.validate(a);
  const p=C.profile(a),mods={...p.mods};
  const policy={actor:a.id,cls:a.cls,level:1,subclass:null,books:[]};
  const record={edition:library.edition,revision:lists.digest,policy,mods};
  if(a.cls==='wizard')record.book=prep.create(lists.view(library,policy),{actor:a.id,cls:a.cls,level:1,
    cantrips:a.cantrips,mods},{learned:a.learned,prepared:a.prepared});
  access.rebuild(library,record);
  return {a,p,record};
}
function elemental(revised,d,{a,p},hit){
  fields(d,revised?['element','cantrip','casting','increase']:['element']);
  valid(limits.includes(d.element));
  const result={element:d.element};
  if(revised){
    const s=library.lookup(d.cantrip);
    valid(s?.id===d.cantrip&&s.source==='phb'&&s.level===0&&s.damageTypes?.includes(d.element)&&
      !a.cantrips.includes(d.cantrip)&&mental.includes(d.casting)&&[p.casting,d.casting].includes(d.increase)&&
      mental.includes(d.increase)&&a.scores[d.increase]<20);
    result.score={id:d.increase,after:a.scores[d.increase]+1};
  }else valid(mental.includes(p.casting)&&a.cantrips.length);
  if(hit){
    fields(hit,['spell','sides','faces','treatOnes','resistant','immune']);
    const s=library.lookup(hit.spell);
    valid(s?.id===hit.spell&&[...a.cantrips,...a.prepared,...(revised?[d.cantrip]:[])].includes(hit.spell)&&
      s.damageTypes?.length===1&&s.damageTypes[0]===d.element&&
      [4,6,8,10,12].includes(hit.sides)&&Array.isArray(hit.faces)&&hit.faces.length&&hit.faces.length<=32&&
      hit.faces.every(n=>Number.isInteger(n)&&n>=1&&n<=hit.sides)&&
      [hit.treatOnes,hit.resistant,hit.immune].every(b=>typeof b==='boolean'));
    // Host supplies the authorized roll, never build a damage roll here.
    result.dice=hit.faces.map(n=>hit.treatOnes&&n===1?2:n);
    result.ignoreResistance=hit.resistant&&!hit.immune;
  }
  return result;
}
function read(pin,key,c,picks,trigger=null){
  try{
    plain(key);plain(c);plain(picks);plain(trigger);
    const reader=N.open(pin),row=reader.rows.find(r=>r.id===key.id);
    valid(row?.route==='held'&&equal(key,keyOf(row))&&c.pin===pin.revision&&c.approved.includes(row.source.digest));
    const verified=checkSheet(c),{a,p,record}=verified,revised=c.pin==='nieb';
    const output=details=>({eligible:false,grants:[],inspected:true,details});
    if(row.data.slug==='elemental-adept')return output(elemental(revised,picks,verified,trigger));
    const ritual=row.data.slug==='ritual-caster',sniper=row.data.slug==='spell-sniper';
    valid(ritual||sniper||row.data.slug==='magic-initiate');
    if(revised&&!ritual)valid(['bard','cleric','sorcerer','warlock','wizard'].includes(picks.list));
    if(sniper)valid(mental.includes(p.casting)&&a.cantrips.length&&(!revised||a.scores[p.casting]<20));
    const old=legacy.evaluate({...key,revision:'2014'},{...c,pin:'2014',scores:a.scores,record,
      ...(sniper?{priorCasting:{actor:c.actor,level:1,verified:true}}:{})},picks);
    valid(old.eligible&&old.grants.length);
    const effects=old.grants.map(g=>g.effect);
    valid(effects.every(e=>e.type==='spell'&&library.lookup(e.id)?.source==='phb'));
    const result={priorModes:effects.map(x=>x.mode)};
    if(ritual){
      valid(effects.length===2&&effects.every(e=>e.mode==='ritual'));
      if(trigger){
        fields(trigger,['revision','source','budget','window']);
        const {revision,source,budget,window}=trigger;
        const origin={actor:c.actor,group:key.id,since:1,verified:true,...picks,scores:a.scores,book:c.ritualBook};
        const state={revision,source,budget,group:key.id,record:{...record,origins:[origin]}};
        const q=rituals.plan(library,state);
        result.cost=q.cost;
        if(window!==null){
          const finished=rituals.finish(library,state,q,window);
          const after=access.rebuild(library,finished.state.record);
          valid(after.grants.some(g=>g.origin===key.id&&g.id===source.ref.id&&
            g.ritualBook===c.ritualBook.instance&&g.mode==='ritual'));
          result.after=finished.state.budget;
        }
      }
    }else if(sniper){
      valid(effects.length===1&&effects[0].mode==='cantrip'&&!a.cantrips.includes(effects[0].id));
      if(revised)result.score={id:p.casting,after:a.scores[p.casting]+1};
      if(trigger){
        fields(trigger,['spell','cover']);
        const s=library.lookup(trigger.spell);
        valid(s?.id===trigger.spell&&[effects[0].id,...a.cantrips,...a.prepared].includes(trigger.spell)&&
          s.attack?.includes('R')&&s.range[0]==='point'&&s.range[1]==='feet'&&
          Number.isInteger(s.range[2])&&['none','half','three-quarters'].includes(trigger.cover));
        result.rangeFeet=s.range[2]*2;result.ignorePartialCover=trigger.cover!=='none';
      }
    }else{
      valid(trigger===null&&effects.filter(x=>x.mode==='cantrip').length===2&&
        effects.some(x=>x.id===picks.first&&x.mode==='use'&&x.max===1)&&
        !picks.picks.some(k=>a.cantrips.includes(k)));
      result.revisedFundedRanks=revised?a.slots.flatMap((n,i)=>n>0?[i+1]:[]):[];
    }
    return output(result);
  }catch{return deny()}
}
module.exports=Object.freeze({read});
