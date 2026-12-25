'use strict';
// Only resolved rule data and separately witnessed facts may cross this
// boundary. No scene, target, defense lookup, random draws or host callbacks.
const abilities=['str','dex','con','int','wis','cha'];
const types=['acid','bludgeoning','cold','fire','force','lightning','necrotic',
  'piercing','poison','psychic','radiant','slashing','thunder'];
const integer=Number.isSafeInteger;
const positive=n=>integer(n)&&n>0;
const join=parts=>parts.filter(Boolean).join(' · ');

// For one witnessed defense only. AC or save modifier already includes
// cover and all fixed modifiers. No bonus dice, automatic outcomes or hidden
// modifiers may be outstanding. If unsure, the caller must pass null.
// {kind:'attack',roll:'normal',ac:15} or {kind:'save',roll:'normal',modifier:2}
function chance(effect,known){
  const attack=!!effect.hit;
  const unknown=attack?'Hit chance unknown':'Save chance unknown';
  if(!known||known.kind!==(attack?'attack':'save')||Object.keys(known).length!==3||
    !['normal','advantage','disadvantage'].includes(known.roll))return unknown;
  const mod=attack?effect.attack:known.modifier,dc=attack?known.ac:effect.dc;
  if(!integer(mod)||!integer(dc))return unknown;
  // A natural one and twenty override totals for attacks only.
  const wins=Math.min(attack?19:20,Math.max(attack?1:0,21+mod-dc));
  const pairs=known.roll==='advantage'?400-(20-wins)**2:
    known.roll==='disadvantage'?wins**2:wins*20;
  return pairs/4+'% to '+(attack?'hit':'save');
}
function damage(d,attack,id){
  if(!d||!positive(d.count)||!positive(d.sides)||!types.includes(d.type)||
    !integer(d.count*(d.sides+1)))return '';
  const fixed=id==='disintegrate';
  if(fixed){
    if(attack||d.type!=='force'||d.sides!==6||![10,13].includes(d.count)||d.flat!==40)return '';
  }else if(Object.hasOwn(d,'flat'))return '';
  const flat=fixed?d.flat:0;
  const dice=d.count+'d'+d.sides+(flat?' + '+flat:'')+' '+d.type;
  const average=' (avg '+(d.count*(d.sides+1)/2+flat)+')';
  return attack?dice+' on hit'+average+', '+2*d.count+'d'+d.sides+' on crit':dice+average;
}
function duration({seconds,focus}){
  if(!positive(seconds))return '';
  const time=seconds%60?seconds+' s':seconds%3600?seconds/60+' min':seconds/3600+' h';
  return (focus?'Concentration up to ':'Up to ')+time;
}
function healing(h){
  if(!h||!integer(h.flat)||!integer(h.count)||h.count<0||!integer(h.sides)||h.sides<0)return '';
  const lo=Math.max(0,h.count+h.flat),hi=Math.max(0,h.count*h.sides+h.flat);
  return 'Heal '+(lo===hi?lo:lo+'–'+hi)+' HP';
}
function describe(effect,known=null){
  const {id,target,hit,save,hold,heal,dc}=effect;
  if(id==='goodberry')return '10 berries · Last 24 h';
  if(hit){
    const shots=target?.repeat&&target.min===target.max&&positive(target.max)?target.max+' rays, each ':'';
    const detail=damage(hit,true,id);
    return join([detail&&shots+detail,chance(effect,known)]);
  }
  if(save){
    const area=target?.area;
    const shape=id==='fireball'?'20 ft radius':
      area?.shape==='cylinder'&&positive(area.size)&&positive(area.height)?
        area.size+' ft radius, '+area.height+' ft high':'';
    const packets=Array.isArray(effect.damage)?effect.damage:[effect.damage];
    const amounts=packets.map(d=>damage(d,false,id));
    const rule=abilities.includes(save.ability)&&integer(dc)?
      save.ability.toUpperCase()+' save DC '+dc+(save.half?' for half':
        hold?.condition==='paralyzed'?' or paralyzed':''):'';
    return join([shape,amounts.every(Boolean)&&amounts.join(' + '),rule,
      chance(effect,known),duration(effect)]);
  }
  return join([healing(heal),duration(effect)]);
}
module.exports={describe};
