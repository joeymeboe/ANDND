'use strict';
// Authoring tool only. No scene access, spending, learned powers, spell
// grants or lasting state. The host owns all of those decisions.
const {check,plain}=require('../../validate.cjs');
const {count}=require('../../../spell-engine/cantrips.cjs');
const Rolls=require('../../../spell-engine/rolls.cjs');
const talents=require('./talents.cjs');
const disciplines=[...require('./avatar.cjs'),...require('./awakened.cjs'),
  ...require('./immortal.cjs'),...require('./nomad.cjs'),...require('./wu-jen.cjs')];
const source={
  edition:'2014',locator:'https://media.wizards.com/2017/dnd/downloads/UAMystic3.pdf#page=9',
  digest:'b079101671f5712836eedd14198a10631730c40bd29c8f070dc3e05d644ab302'
};
const integer=Number.isSafeInteger;

// Called with one reviewed item after the host checks the exact price.
// Additional sources can use these same mechanical scaling expressions.
function scale(item,cost,level){
  check(integer(level)&&level>=1&&level<=5,'Mystic level outside preview');
  check(integer(cost)&&cost>=0&&cost<=[2,2,3,3,5][level-1],'Mystic price outside level limit');
  function value(x){
    if(x===null||typeof x!=='object')return x;
    if(Array.isArray(x))return x.map(value);
    if(Object.hasOwn(x,'perPsi'))return x.perPsi*cost+(x.offset??0);
    if(Object.hasOwn(x,'byPsi')){
      check(Object.hasOwn(x.byPsi,cost),'missing Mystic price entry');
      return value(x.byPsi[cost]);
    }
    if(x.talentDice===true)return count(level);
    return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,value(v)]));
  }
  return value(item);
}
function preview(input){
  plain(input);
  const {id,mode=null,cost=0,level,intelligence}=input;
  check(integer(intelligence)&&intelligence>=1&&intelligence<=30,'Mystic Intelligence score');
  const discipline=disciplines.find(d=>d.id===id),focus=mode==='focus';
  const item=discipline?(focus?discipline.focus:discipline.modes.find(m=>m.id===mode)):
    mode===null?talents.find(t=>t.id===id):null;
  check(item&&(focus?cost===0:item.costs.includes(cost)),'Mystic power or price');
  const info=scale(item,cost,level);
  const mod=Math.floor((intelligence-10)/2);
  const attack=mod+(level===5?3:2);
  if(focus&&id==='mantle-of-awe')info.effect.chaChecks=Math.max(1,Math.floor(mod/2));
  return {...info,id,mode,cost,level,attack,dc:8+attack};
}

// One measured recipient of a direct effect. A host supplies effective
// defenses, an ordered draw stream and (for Energy Beam) the chosen type.
// This is a calculation, not a target selector or an area/turn simulator.
// Repeat saves, geometry and rider durations remain on the preview record.
function resolve(input,target,draw,options={}){
  const record=preview(input);
  plain(target);
  plain(options);
  const {effect:e,mode,id,dc}=record;
  const out={record,target:structuredClone(target)};
  check(typeof draw==='function'&&target&&typeof target==='object','Mystic calculation inputs');
  check(!record.holds?.length&&!record.requiresMode&&!e.when&&!e.whenDamage&&!e.attack&&
    (e.damage||e.save||e.heal||e.temp),'Mystic effect needs a separate decision');
  const variable=Array.isArray(e.damage?.type);
  check(variable?e.damage.type.includes(options.type):options.type===undefined,'Mystic damage type');
  const type=variable?options.type:e.damage?.type;
  const sizes=['tiny','small','medium','large','huge','gargantuan'];
  const sizeRider=id==='mind-slam'||id==='psychic-hammer';
  if(sizeRider)check(sizes.includes(target.size),'Mystic target size');
  check(!options.focus||disciplines.some(d=>d.id===options.focus),'Mystic focus');
  if(e.damage||e.heal||e.temp){
    check(integer(target.hp)&&integer(target.maxHp)&&target.hp>=0&&target.maxHp>0&&target.hp<=target.maxHp&&
      integer(target.temp??0)&&(target.temp??0)>=0,'Mystic target hit points');
  }
  const conditionImmune=condition=>condition&&target.conditionImmune?.includes(condition);
  if(conditionImmune(e.immuneIf))return {...out,immune:true};
  if(e.save){
    if(conditionImmune(e.autoSaveIfImmune))out.save={passes:true,automatic:true};
    else out.save=Rolls.resolve({kind:'save',mod:target.saves?.[e.save],dc,
      advantage:Number(!!options.advantage),disadvantage:Number(!!options.disadvantage||
        (e.saveDisadvantage==='heavy-armor'&&target.heavyArmor===true))},draw);
    if(out.save.passes&&e.onSave!=='half')return out;
  }
  if(e.damage){
    const boosted=(type==='fire'&&options.focus==='mastery-of-fire')||
      (type==='psychic'&&mode===null&&options.focus==='psychic-assault');
    const flat=boosted?2:0;
    out.roll=Rolls.dice(draw,e.damage.sides,e.damage.count,flat);
    out.damage=Rolls.damage(target,[{type,sum:out.roll.sum}],{savedHalf:!!out.save?.passes});
    Object.assign(out.target,{hp:out.damage.afterHP,temp:out.damage.afterTemp});
    if(out.save?.passes)return out;
    if(sizeRider&&out.damage.damage>0&&sizes.indexOf(target.size)<=3){
      if(id==='mind-slam'&&!conditionImmune('prone'))out.condition='prone';
      if(id==='psychic-hammer')out.move={straightMax:10,allowLift:!!(target.airborne||target.underwater)};
    }
  }
  if(e.condition&&!conditionImmune(e.condition))out.condition=e.condition;
  if(e.heal){
    out.roll=Rolls.dice(draw,e.heal.sides,e.heal.count);
    out.healed=Rolls.heal(out.target,out.roll.sum);
  }
  if(e.temp)out.target.temp=Math.max(target.temp??0,e.temp);
  return out;
}
module.exports={source,disciplines,talents,scale,preview,resolve};
