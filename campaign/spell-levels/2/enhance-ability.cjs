'use strict';
// PHB p. 237. One chosen enhancement per casting. Touch is required for
// every additional creature. Check advantage does not modify saving throws.
const {isDeepStrictEqual:equal}=require('node:util');
const {ceremony,check,Conditions}=require('../../dm-spell-ceremony.cjs');
const {creature,dice}=require('../../dm-spell-instant.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const id='enhance-ability';
const abilities=Object.freeze({'bears-endurance':'con','bulls-strength':'str','cats-grace':'dex',
  'eagles-splendor':'cha','foxs-cunning':'int','owls-wisdom':'wis'});
function inspect(s,q,o,scene,frame){
  check(Object.hasOwn(abilities,o.mode)&&scene.id===o.place&&scene.revision===s.revision&&
    equal(q.targets,o.subjects)&&o.touch===true&&q.targets.length<=q.rank-1&&
    key(s.units[q.actor].position)===key(frame.positions[0]));
  const ability=abilities[o.mode];
  const members=q.targets.map((target,i)=>{
    const u=creature(s,target);
    check(u.place===o.place&&key(u.position)===key(frame.positions[i+1])&&
      !s.effects.some(r=>r.spell===id&&r.target===target&&r.caster!==q.actor&&Conditions.inTime(s,r)));
    if(ability!=='con')return {target};
    const temp=u.temp??0;
    check(Number.isSafeInteger(temp)&&temp>=0&&!s.floodChoice&&
      !s.effects.some(r=>r.target===target&&r.pausedTemp!==undefined));
    const replaced=u.tempSource?.spell===id&&u.tempSource.caster===q.actor;
    const choice=temp&&!replaced?o.temp?.[target]:'take';
    check(['take','keep'].includes(choice));
    return {target,temp,choice,source:u.tempSource??null,speech:u.speechTemp??null};
  });
  return {ability,members,positions:frame.positions};
}
function apply(s,c,{ability,members},die){
  s.last.events=[];
  for(const {target,choice} of members){
    const source={spell:id,caster:c.actor,instance:c.instance};
    const link={...source,target,rank:c.rank,ability,concentration:true,start:s.clock,until:s.clock+3600};
    const event={id:target,ability};
    if(ability==='con'){
      const packet=dice(die,6,2);
      event.temporary={...packet,choice};
      if(choice==='take'){
        const u=s.units[target];
        if(u.speechTemp!==undefined)require('../3/motivational-speech.cjs').replace(s,target);
        u.tempSource=source;u.temp=packet.sum;
      }
    }
    s.effects.push(link);s.last.events.push(event);
  }
}
function active(s,k,ability){
  return s.effects.some(r=>r.spell===id&&r.target===k&&r.ability===ability&&
    !r.suppressed&&Conditions.inTime(s,r));
}
function advantage(s,k,ability){return Number(active(s,k,ability))}
function capacity(s,k,ordinary){
  check(Number.isFinite(ordinary)&&ordinary>=0);
  return active(s,k,'str')?ordinary*2:ordinary;
}
function preventsFallDamage(s,k,feet){
  check(Number.isFinite(feet)&&feet>=0);
  return feet<=20&&active(s,k,'dex')&&!Conditions.traits(s,k).incapacitated;
}
// A writer replacing temporary HP must replace its provenance as well.
// Leave a replacement pool intact even if its total happens to be identical.
function sync(s){
  for(const [k,u] of Object.entries(s.units)){
    const source=u.tempSource;
    if(source?.spell!==id)continue;
    const r=s.effects.find(x=>x.spell===id&&x.ability==='con'&&x.target===k&&
      x.caster===source.caster&&x.instance===source.instance&&Conditions.inTime(s,x));
    if(!r||u.temp===0&&r.pausedTemp===undefined){
      u.temp=0;delete u.tempSource;
    }else if(r.pausedTemp!==undefined){
      check(u.temp===0);
      if(!r.suppressed){u.temp=r.pausedTemp;delete r.pausedTemp}
    }else if(r.suppressed){
      r.pausedTemp=u.temp;u.temp=0;
    }
  }
}
const cast=ceremony({id,level:2,casting:[1,'action'],material:'fur-or-feather',
  range:['point','touch',null],target:{kind:'creature',range:5,sight:false,max:6},focus:true,
  duration:['timed','hour',1],seconds:3600,inspect,apply});
function spec(row,grant){
  const result=cast.spec(row),rank=grant?.rank??2;
  check(Number.isSafeInteger(rank)&&rank>=2&&rank<=7);
  result.target.max=rank-1;
  return result;
}
module.exports=Object.freeze({...cast,spec,abilities,advantage,capacity,preventsFallDamage,sync});
