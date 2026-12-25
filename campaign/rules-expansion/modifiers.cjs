'use strict';
// Offline arithmetic for already adjudicated 2014 effects. The host supplies
// eligibility, effective circumstances, optional choices and actual dice.
const {createRules}=require('./index.cjs');
const {check,fields,list,integer,key}=require('./record.cjs');
const flags=['alternate','expertise','jack','trainedTool','help','poisoned','frightened','restrained',
  'dodge','paralyzed','stunned','blinded','deafened','guidance','resistance','bless','bane','lucky'];
const bonus=['guidance','resistance','bless','bane','inspiration'];
const active=plan=>['ability','skill'].includes(plan.kind);

function createModifiers(C){
  const base=createRules(C);
  function preview(actor,spec,effects={}){
    fields(spec,['kind','ability','dc'],['skill','advantage','disadvantage']);
    fields(effects,[],[...flags,'exhaustion','sense','inspiration','toolId']);
    const e=effects;
    for(const f of flags)if(Object.hasOwn(e,f))check(e[f]===true);
    if(Object.hasOwn(e,'sense'))check(['sight','hearing'].includes(e.sense));
    if(Object.hasOwn(e,'exhaustion'))check(integer(e.exhaustion,1,5));
    if(Object.hasOwn(e,'inspiration'))check([6,8,10,12].includes(e.inspiration));
    const {kind,ability}=spec,save=kind==='save',passive=kind==='passive';
    const skill=Object.hasOwn(spec,'skill')?spec.skill:null;
    check(C.abilities.includes(ability));
    if(skill!==null)check(typeof skill==='string'&&Object.hasOwn(C.skillAbilities,skill));
    const alternate=skill!==null&&C.skillAbilities[skill]!==ability;
    check(!!e.alternate===alternate);
    // Ask the pilot to validate the unmodified pairing and source counts.
    const plan=base.preview(actor,alternate?{...spec,ability:C.skillAbilities[skill]}:spec);
    if(e.trainedTool)check(kind==='ability');
    const p=C.profile(actor),trained=!!e.trainedTool||skill!==null&&p.trained.includes(skill);
    if(save)check(!e.jack&&!e.help&&!e.sense&&!e.guidance);
    else check(!e.resistance&&!e.bless&&!e.bane);
    if(passive)check(!e.lucky&&!bonus.some(k=>e[k]));
    if(Object.hasOwn(e,'toolId'))check(e.trainedTool&&e.expertise&&e.toolId==='thieves'&&
      p.cls==='rogue'&&p.expertise.includes(e.toolId));
    if(e.expertise)check(trained&&(!e.trainedTool||Object.hasOwn(e,'toolId')));
    if(e.dodge)check(!e.restrained&&!e.stunned&&!e.paralyzed&&!(e.exhaustion>=5));
    if(!save){
      const proficiency=trained?p.proficiency*(e.expertise?2:1):e.jack?Math.floor(p.proficiency/2):0;
      plan.modifier=p.mods[ability]+proficiency;
    }
    const dex=ability==='dex';
    const plus=!!(spec.advantage||e.help||(save&&dex&&e.dodge));
    const minus=!!(spec.disadvantage||
      (save?(e.exhaustion>=3||dex&&e.restrained):
       (e.exhaustion||e.poisoned||e.frightened||dex&&skill==='Stealth'&&
        (p.creator===2?p.stealthDisadvantage:p.cls==='fighter'))));
    const autoFail=!!(save?((dex||ability==='str')&&(e.paralyzed||e.stunned)):
      (e.sense==='sight'&&e.blinded||e.sense==='hearing'&&e.deafened));
    const mode=plus===minus?'normal':plus?'advantage':'disadvantage';
    return {...plan,ability,mode,autoFail,dice:passive||autoFail?0:mode==='normal'?1:2};
  }

  function resolve(actor,spec,effects,roll){
    const plan=preview(actor,spec,effects);
    const e=effects===undefined?{}:effects;
    fields(roll,['faces'],plan.dice?['reroll',...bonus]:[]);
    list(roll.faces,plan.dice,plan.dice);
    const dice=[...roll.faces];
    check(dice.every(d=>integer(d,1,20)));
    if(Object.hasOwn(roll,'reroll')){
      const r=roll.reroll;
      fields(r,['index','face']);
      check(e.lucky&&integer(r.index,0,dice.length-1)&&dice[r.index]===1&&integer(r.face,1,20));
      dice[r.index]=r.face;
    }
    const used=[];
    if(plan.autoFail)return {...plan,selected:null,total:null,success:false,used};
    const selected=!plan.dice?null:plan.mode==='advantage'?Math.max(...dice):Math.min(...dice);
    const passive=10+(plan.mode==='normal'?0:plan.mode==='advantage'?5:-5);
    let total=(selected??passive)+plan.modifier;
    for(const k of bonus){
      if(!Object.hasOwn(roll,k)){check(k!=='bane'||!e.bane);continue;}
      check(e[k]&&integer(roll[k],1,k==='inspiration'?e[k]:4));
      total+=k==='bane'?-roll[k]:roll[k];
      if(['inspiration','guidance','resistance'].includes(k))used.push(k);
    }
    return {...plan,selected,total,success:total>=plan.dc,used};
  }
  function joint(entries){
    list(entries,2,8);
    const seen=new Set();
    return entries.map(item=>{
      fields(item,['actor','check','roll'],['effects']);
      const {actor,check:spec,effects,roll}=item;
      check(key(actor.id)&&!seen.has(actor.id));
      seen.add(actor.id);
      const result=resolve(actor,spec,effects,roll);
      check(active(result));
      return result;
    });
  }
  function contest(left,right){
    const results=joint([left,right]);
    // Contests use the opposed totals, never a DC comparison. Situations in
    // which someone cannot participate require separate host adjudication.
    for(const r of results){check(!r.autoFail);delete r.success;delete r.dc;}
    const diff=results[0].total-results[1].total;
    return {winner:diff===0?'tie':diff>0?'left':'right',results};
  }
  function group(entries){
    const results=joint(entries);
    check(results.every(r=>['kind','ability','skill','dc'].every(k=>r[k]===results[0][k])));
    const passed=results.filter(r=>r.success).length;
    return {success:passed*2>=results.length,passed,results};
  }
  const api={preview,resolve,contest,group};
  return Object.freeze({...api,session:scope=>require('./grants.cjs').session(C,api,scope)});
}
module.exports={createModifiers};
