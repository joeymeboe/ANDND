'use strict';
// Disposable, host-supplied events. A result is a proposed change, never
// permission to observe a fact, spend a resource or update an actor.
const {check,fields,strings,unique,name}=require('../../validate.cjs');
const {Origins}=require('./starter.cjs');
const within=(feet,range)=>Number.isFinite(feet)&&feet>=0&&feet<=range;
const whole=(n,cap)=>Number.isSafeInteger(n)&&n>=0&&n<=cap;
function rest(e,long=false){
  check(e.completed===true&&(e.rest==='long'||(!long&&e.rest==='short')),'Expected a completed rest');
}
function knowledge(p,f,e){
  rest(e,true);
  check(Array.isArray(e.choices)&&e.choices.length===f.count&&strings(e.languages)&&unique(e.languages),
    'Check temporary training choices and permitted languages');
  const allowed={skills:Object.keys(p.skillBonuses),tools:Object.keys(Origins.toolOptions),languages:e.languages};
  const temporary={skills:[],tools:[],languages:[]};
  for(const choice of e.choices){
    fields(choice,['kind','id']);
    const {kind,id}=choice;
    check(f.options.includes(kind)&&allowed[kind].includes(id)&&
      !p.training[kind].includes(id)&&!temporary[kind].includes(id),'Unavailable temporary training');
    temporary[kind].push(id);
  }
  return {temporary,until:f.reset};
}
function preview(p,f,e,row){
  switch(f.id){
    case 'telepathy':
      check(e.visible===true&&within(e.distanceFeet,f.rangeFeet)&&
        (e.understandsLanguage===true||e.telepathic===true),'Unavailable telepathic recipient');
      return {direction:'outgoing'};
    case 'strength-of-mind': {
      rest(e);
      check(e.save===null||f.options.includes(e.save),'Choose an eligible replacement save');
      const selected=e.save??f.replace;
      const saves={...p.saves,[f.replace]:p.mods[f.replace],[selected]:p.mods[selected]+p.proficiency};
      return {proficiencies:['int',selected],saves,until:f.reset};
    }
    case 'avatar-of-battle':
      check(e.ally===true&&name(e.target)&&e.target!==p.actor&&e.seesActor===true&&e.incapacitated===false&&
        within(e.distanceFeet,f.rangeFeet),'Ineligible initiative bonus');
      return {target:e.target,initiativeBonus:f.initiative};
    case 'psionic-investigation':
      check(e.available===true&&e.held===true&&e.uninterrupted===true&&e.minutes===f.minutes&&
        typeof e.sensor==='boolean','Incomplete or unavailable investigation');
      // Supply the query boundaries only. No event or witness records enter this reader.
      return {pointOfView:'object',holderHours:f.holderHours,eventHours:f.eventHours,rangeFeet:f.rangeFeet,
        senses:['sight','hearing'],sensorHours:e.sensor?f.sensorHours:0,reset:f.reset};
    case 'psionic-resilience':
      check(e.turnStart===true&&whole(e.hp,p.hp)&&e.hp>=f.requiresHp&&whole(e.temporaryHp,Number.MAX_SAFE_INTEGER),
        'Check turn and health');
      return {temporaryHp:Math.max(e.temporaryHp,p.mods.int,f.minimum)};
    case 'breadth-of-knowledge':
      return knowledge(p,f,e);
    case 'memory-of-one-thousand-steps':
      check(e.pendingHit===true&&e.reaction===true&&e.available===true&&e.vacant===true&&
        whole(e.previousTurnStart,e.now)&&Number.isSafeInteger(e.now)&&name(e.map)&&name(e.destination)&&
        Array.isArray(e.visits)&&e.visits.some(v=>v.actor===p.actor&&v.map===e.map&&v.cell===e.destination&&
          whole(v.tick,e.now)&&v.tick>=e.previousTurnStart),'Ineligible return destination or reaction');
      return {destination:e.destination,hit:false,timing:f.timing,reset:f.reset};
    case 'soul-knife': {
      check(f.options.includes(e.choice)&&e.bonusAction===true&&e.incapacitated===false&&
        e.manifested===(e.choice!=='manifest')&&e.handsClear===true,'Check hands, current form and bonus action');
      return {timing:f.timing,manifested:e.choice!=='dismiss',...(e.choice==='parry'?
        {acBonus:f.parryAC,until:[...f.parryEnds]}:{})};
    }
    case 'hone-the-blade': {
      const tier=f.prices.find(t=>t.psi===e.cost);
      check(tier&&whole(e.remaining,row.psi)&&e.remaining>=tier.psi,'Unknown or unaffordable enhancement');
      return {cost:tier.psi,minutes:f.minutes,attackBonus:tier.bonus,damageBonus:tier.bonus};
    }
    case 'elemental-attunement':
      check(e.owner===p.actor&&e.source==='discipline'&&e.resisted===true&&e.immune===false&&
        name(e.target)&&whole(e.cost,row.limit-f.psi)&&e.cost>0&&
        whole(e.remaining,row.psi-e.cost)&&e.remaining>=f.psi,'Ineligible resistance bypass');
      return {cost:f.psi,total:e.cost+f.psi,ignoreResistanceFor:e.target};
    default: throw Error('No event preview for this grant');
  }
}
module.exports={preview};
