'use strict';
// Local-effect handlers deliberately keep their combat data out of the
// regular hit/save packet. Read only their published template and the
// casting grant. No access to the private decision or defender.
const {count}=require('../../spell-engine/cantrips.cjs');
const {describe}=require('../../spell-preview.cjs');
const saves=require('../pilot/cantrips.cjs').definitions;
const rows=new Map([...saves,...require('../pilot/attacks.cjs').definitions,
  ...require('./combat.cjs').definitions].map(d=>[d.id,d]));
const supported=new Set(['guiding-bolt','eldritch-blast','ray-of-frost',
  'primal-savagery','inflict-wounds','magic-missile','chill-touch','shocking-grasp','thorn-whip',
  ...saves.map(d=>d.id)]);
function local(p,a,effect,known){
  if(!effect.local||!supported.has(a.id))return null;
  const d=rows.get(a.id);
  const grants=p.grants.filter(g=>g.id===a.id&&g.provider===a.provider&&g.rank===a.rank&&g.mode===a.mode);
  if(grants.length!==1||!d||a.rank<d.level)return null;
  if(d.template==='save-cantrip'){
    const dice=count(p.characterLevel);
    const packet={id:a.id,save:{ability:d.ability,half:false},dc:grants[0].dc,
      damage:{type:d.type,count:dice,sides:d.sides}};
    const odds=d.burst?null:known(packet);
    // Both dice are public rules. Never choose a die based on hidden HP.
    const parts=[d.auditory&&'If heard',d.burst&&d.range[2]+' ft radius',
      describe(packet,odds),d.woundedSides&&dice+'d'+d.woundedSides+' instead if wounded'];
    return parts.filter(Boolean).join(' · ');
  }
  if(d.template==='force-darts'){
    const n=a.rank+2;
    return a.targets.length===n?n+' darts · 1d4 + 1 force each (avg 3.5) before defenses':null;
  }
  const beams=d.beams?count(p.characterLevel):1;
  if(a.targets.length!==beams)return null;
  const n=d.beams?1:!d.level?count(p.characterLevel):
    d.template==='melee-spell'?a.rank+2:d.base+a.rank-1;
  const packet={hit:{count:n,sides:d.sides,type:d.type},attack:grants[0].attack};
  const odds=beams===1?known(packet):null;
  const prefix=beams>1?beams+' beams, each ':'';
  return prefix+describe(packet,odds);
}
// Only public rule consequences. Never resolve conditional damage, an
// audience, a creature type, an active defense or any later turn here.
function detail(p,a,effect,known){
  const grant=p.grants.find(g=>g.id===a.id&&g.provider===a.provider&&g.rank===a.rank&&g.mode===a.mode);
  if(!grant)return null;
  const {id,rank}=a;
  switch(id){
    case 'gravity-sinkhole':case 'synaptic-static':{
      // These two damage packets belong to local handlers. A point does
      // not certify any individual roll or even the presence of a target.
      const gravity=id==='gravity-sinkhole';
      const damage=gravity?{type:'force',sides:10,count:rank+1}:{type:'psychic',sides:6,count:8};
      const save={ability:gravity?'con':'int',half:true};
      return describe({id,damage,save,dc:grant.dc});
    }
    case 'vitriolic-sphere':return 'Failed save · Later 5d4 acid (avg 12.5)';
    case 'lightning-bolt':return '100 ft line';
    case 'cone-of-cold':return '60 ft cone';
    case 'investiture-of-flame':return 'Later action · 15 ft line, 4d8 fire, DEX save for half · Contact 1d10 fire';
    case 'investiture-of-ice':return 'Later action · 15 ft cone, 4d6 cold, CON save for half';
    case 'investiture-of-wind':return 'Later action · 15 ft cube, 2d10 bludgeoning, CON save for half';
    case 'investiture-of-stone':return 'Later action · 15 ft radius, DEX save';
    case 'mass-cure-wounds':return effect.selected?'30 ft radius · Selected recipients only':null;
    case 'goodberry':return (p.cls==='cleric'&&p.subclass==='life'?3+rank:1)+' HP per berry';
    case 'aid':return 'Up to +'+(rank-1)*5+' current and maximum HP';
    case 'motivational-speech':return Number.isSafeInteger(effect.temp)?effect.temp+' temporary HP':null;
    case 'guidance':return '+1d4 to one ability check';
    case 'resistance':return '+1d4 to one save';
    case 'bless':return '+1d4 to attacks and saves';
    case 'shield-of-faith':return '+2 AC';
    case 'charm-monster':case 'compulsion':{
      const packet={id,save:{ability:'wis'},dc:grant.dc};
      return describe(packet,known(packet));
    }
    case 'immolation':case 'phantasmal-killer':{
      const d=effect.repeat?.damage;
      if(!d)return null;
      const when=id==='immolation'?'Later failed save':'Only on a failed end-of-turn save';
      return when+' · '+d.count+'d'+d.sides+' '+d.type+' (avg '+d.count*(d.sides+1)/2+')';
    }
    case 'negative-energy-flood':
      return '5d12 necrotic (avg 32.5) · CON save for half · Undead instead gain half as temporary HP';
    case 'power-word-pain':return 'Conditional effect · CON saves later';
    case 'shadow-of-moil':return 'Retaliation within 10 ft · 2d8 necrotic (avg 9)';
    case 'zephyr-strike':return 'Chosen attack on hit · +1d8 force (avg 4.5)';
    case 'blinding-smite':return 'Next melee weapon hit · +3d8 radiant (avg 13.5)';
    case 'staggering-smite':return 'Next melee weapon hit · +4d6 psychic (avg 14)';
    case 'banishing-smite':return 'Next weapon hit · +5d10 force (avg 27.5)';
    case 'lightning-arrow':return 'Primary '+(rank+1)+'d8 lightning, half on miss · Others within 10 ft '+
      (rank-1)+'d8 lightning, DEX save for half';
    default:return null;
  }
}
function estimate(p,a,effect,known){
  const primary=describe({...effect,id:a.id},effect.hit||effect.save?known(effect):null)||
    (a.healing&&'Heal '+a.healing.min+'–'+a.healing.max+' HP')||local(p,a,effect,known);
  const area=effect.target?.area;
  const shape=Number.isSafeInteger(area?.size)&&area.size>0&&(
    area.shape==='sphere'?area.size+' ft radius':area.shape==='cube'?area.size+' ft cube':null);
  return [shape,primary,detail(p,a,effect,known)].filter(Boolean).join(' · ')||null;
}
module.exports=Object.freeze({local,estimate});
