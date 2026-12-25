'use strict';
// Host-only subject selection. A returned plan still needs the reader's real
// quote, component, interrupt, payment, outcome and host return checks.
const {bind,describe}=require('../bind.cjs');
const Support=require('../../spell-support.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const {sceneCapabilities}=require('./world-scene.cjs');
const words=s=>s.trim().split(/\s+/);
const self=new Set(words(`
 detect-magic zephyr-strike blur mirror-image see-invisibility blinding-smite
 crusaders-mantle lightning-arrow aura-of-life aura-of-purity shadow-of-moil
 staggering-smite antilife-shell banishing-smite circle-of-power dispel-evil-and-good
 mislead investiture-of-flame investiture-of-ice investiture-of-stone
 investiture-of-wind primordial-ward`));
const willing=new Set(words(`barkskin darkvision feign-death intellect-fortress
 water-breathing water-walk fly freedom-of-movement stoneskin`));
const ids=Object.freeze([...self,...willing,...words(`
 goodberry bless aid hold-person beacon-of-hope motivational-speech mass-healing-word
 charm-monster compulsion greater-invisibility phantasmal-killer hold-monster
 immolation negative-energy-flood disintegrate fizbans-platinum-shield power-word-pain`)]);
const check=ok=>{if(!ok)throw Error('Unsupported measured subject policy.')};
function eligible(s,actor,id,k,u){
  const current=a=>a?.actor===actor&&a.revision===s.revision&&a.stamp===s.sceneStamp;
  switch(id){
    case 'mislead':
      if(!['self','double'].includes(s.misleadOrigin?.[actor]))return false;
      try{
        require('../../spell-world/geometry.cjs').graph(s.places[u.place]).position(u.position);
        return true;
      }catch{return false}
    case 'goodberry':return actor===k;
    case 'hold-person':return u.type==='humanoid';
    case 'hold-monster':return Conditions.knownType(u.type); // immunity resolved privately
    case 'negative-energy-flood':return Conditions.knownType(u.type)&&!s.floodChoice&&
      Number.isSafeInteger(s.turnSerial)&&s.turnSerial>=0;
    case 'motivational-speech':return s.context==='field'&&s.audible?.[actor]?.[k]===true&&
      !Conditions.list(s,k).some(c=>c.kind==='deafened')&&
      (!(u.temp>0)||['take','keep'].includes(s.speechChoice?.[k]));
    case 'compulsion':return current(s.compulsionHearing)&&s.compulsionHearing.reviewed===true&&
      Array.isArray(s.compulsionHearing.heardBy)&&s.compulsionHearing.heardBy.includes(k)&&u.canHear!==false&&
      !Conditions.list(s,k).some(c=>c.kind==='deafened');
    case 'charm-monster':return current(s.charmCombat)&&typeof s.charmCombat.fighting?.[k]==='boolean'&&
      Array.isArray(u.conditionImmunities)&&Number.isSafeInteger(u.saves?.wis);
    default:return true;
  }
}
function measured(library,selection,targetsFor){
  check(Array.isArray(selection)&&selection.every(id=>ids.includes(id))&&typeof targetsFor==='function');
  const handlers=new Map(bind(library,selection).map(h=>[h.id,h]));
  return selection.map(id=>{
    const row=library.lookup(id),d=describe(row),h=handlers.get(id);
    check(!d.decision&&['direct','standard','support'].includes(d.adapter));
    const caster=self.has(id);
    return {id,offers(s,actor,rank,g){
      if(!['field','board','room'].includes(s.context)||s.context!==g.mode||
        !Number.isSafeInteger(rank)||rank<row.level||rank>7||!s.casters?.[actor]||
        !g.observers?.[actor]?.ids?.includes(actor)||s.units[actor]?.dead)return [];
      const grant={id,rank,characterLevel:s.casters[actor].characterLevel};
      const {target:spec}=d.adapter==='standard'?h.spec(grant):(h??Support).spec(row,grant);
      check(spec.kind===(caster?'self':'creature')&&!spec.link&&!spec.area&&!spec.repeat&&
        (spec.min??1)===1&&(spec.max??1)>=1);
      const needs=['measured-range','clock'];
      if(spec.sight)needs.push('sight');
      if(row.range[1]==='touch')needs.push('touch');
      if(willing.has(id))needs.push('willing');
      // Self descriptors encode no explicit targets. Goodberry instead
      // requires an explicit zero-range creature, always its own caster.
      const choices=caster?[{id:actor,label:'Self'}]:targetsFor(s,actor,id,rank,g);
      const used=new Set(),offers=[];
      for(const choice of choices){
        if(!choice||Object.keys(choice).some(key=>key!=='id'&&key!=='label'))continue;
        const {id:k,label}=choice;
        if(typeof k!=='string'||used.has(k)||typeof label!=='string'||!label.trim()||
          !g.observers[actor].ids.includes(k)||!Object.hasOwn(s.units,k))continue;
        const u=s.units[k];
        if(!u||u.dead||u.destroyed||u.hidden||u.kind==='object'||u.place!==g.id||!eligible(s,actor,id,k,u))continue;
        // House populates unit.willing for both party sheets. A second
        // member still requires the live observer's explicit consent list.
        if(willing.has(id)&&k!==actor&&(s.fieldHost||s.roomHost||g.observers[actor].willing!==undefined)){
          const consent=g.observers[actor].willing;
          if(!Array.isArray(consent)||!consent.includes(k))continue;
        }
        const targets=caster?[]:[k];
        // Measure here once, including on confirmation. Do not generate
        // subsets or conflate an optional second subject with a linked ray.
        if(!sceneCapabilities(s,g,{actor,id,stamp:s.sceneStamp,revision:s.revision,targets,spec,needs}).ready)continue;
        used.add(k);
        offers.push({targets,target:label});
      }
      return offers;
    }};
  });
}
module.exports=Object.freeze({ids,measured});
