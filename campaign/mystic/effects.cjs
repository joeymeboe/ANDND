'use strict';
const {check,integer,fields}=require('../rules-expansion/record.cjs');
const F=require('../mystic10/n75-focus.cjs');
const Rolls=require('../spell-engine/rolls.cjs');
const space=require('../spell-world/geometry.cjs');
const social=require('../spell-build/integration/knowledge-social.cjs');
const disguise=require('../spell-build/integration/knowledge.cjs').definitions.find(d=>d.id==='disguise-self');
const ua=require('../character-build/mystic/ua-powers/index.cjs');
const {isDeepStrictEqual:equal}=require('node:util');

// 2014 Basic Rules, Monsters S. Only the host may place an entity. Do not
// fold nonmagical resistance into a blanket resistance to physical damage.
const shadow={
  type:'undead',size:'medium',ac:12,hp:16,maxHp:16,speed:40,darkvision:60,passive:10,
  scores:{str:6,dex:14,con:13,int:6,wis:10,cha:8},stealth:4,dimStealth:6,
  resist:['acid','cold','fire','lightning','thunder'],nonmagicalResist:['bludgeoning','piercing','slashing'],
  immune:['necrotic','poison'],vulnerable:['radiant'],
  conditionImmunities:['exhaustion','frightened','grappled','paralyzed','petrified','poisoned','prone','restrained'],
  traits:['amorphous','shadow-stealth','sunlight-weakness'],actions:['strength-drain']
};
function shadows(s,o){
  const u=s.units[o.actor],cells=o.cells;
  check(o.combat===true&&Array.isArray(cells)&&cells.length===2);
  const occupied=new Set(Object.values(s.units).filter(x=>x.place===u.place).map(x=>space.key(x.position)));
  return cells.map(({position,visible,open,clear},i)=>{
    const id='shadow-'+s.revision+'-'+i;
    check(!Object.hasOwn(s.units,id)&&visible===true&&open===true&&clear===true&&
      [position.q,position.r,position.z??0].every(Number.isSafeInteger)&&
      space.distance(u.position,position)<=60&&!occupied.has(space.key(position)));
    occupied.add(space.key(position));
    return {id,...structuredClone(shadow),controller:o.actor,position:structuredClone(position),place:u.place,commands:'verbal'};
  });
}
// Use the registered spell's actual appearance constraints, duration and
// observer hooks. This is not a spellbook entry or a casting pool.
function face(s,o){
  const actor=o.actor,u=s.units[actor];
  check(o.canSpeak===true&&o.freeHand===true&&o.castingAllowed===true);
  const scene={revision:s.revision,id:u.place,cells:[u.position],
    entities:[{id:actor,position:u.position,kind:'creature',team:'ally'}],
    knownPoint:()=>false,ray:()=>({visible:true,clear:true,cover:0}),
    known:(a,b)=>a===actor&&b===actor};
  const data=social.inspect(disguise,{s,q:{actor,targets:[]},a:o,scene,stats:{dc:s.seats[actor].dc}});
  return ()=>{
    social.apply(disguise,s,{actor,id:disguise.id,rank:1,instance:'face-'+s.revision},data);
    return {instance:s.effects.at(-1).instance};
  };
}
function exchange(u,v){
  const a=v.hp*u.maxHp/v.maxHp,b=u.hp*v.maxHp/u.maxHp;
  check(integer(a,1,u.maxHp)&&integer(b,1,v.maxHp)&&!u.noHealing&&!v.noHealing);
  return ()=>{u.hp=a;v.hp=b;return {casterHp:a,targetHp:b}};
}
function reroll(s,o){
  const {kind,prior,source,target,pending,revision}=o.trigger;
  check(pending===true&&revision===s.revision&&target===o.actor&&source!==target&&
    Object.hasOwn(s.units,source)&&s.units[source].hp>0&&s.units[source].place===s.units[target].place&&
    (kind==='attack'&&prior.passes===true||kind==='save'&&prior.passes===false));
  const spec={kind,mod:prior.mod,dc:prior.dc};
  check(equal(Rolls.resolve(spec,()=>prior.die[0]),prior));
  return draw=>{
    const roll=Rolls.resolve(spec,draw);
    const old=s.tables.find(e=>e.source===source);
    if(old)old.turns=2;
    else s.tables.push({source,turns:2});
    return {source,kind,roll};
  };
}
function modifiers(s,kind,actor,target){
  const marked=id=>s.tables.some(row=>row.source===id);
  const guile=kind==='check'&&typeof target==='string'&&F.advantage(s.seats[actor]?.focus,target);
  return {advantage:Number(guile||kind==='attack'&&marked(target)),
    disadvantage:Number(kind==='save'&&marked(actor))};
}
function allowedAttack(s,actor,target){
  return s.provoked.every(row=>row.target!==actor||row.caster===target);
}
function direct(s,p,o,sheet,unit,draw){
  const {id,mode,cost}=p;
  const mods=modifiers(s,'save',o.target);
  const opts={advantage:!!o.advantage,disadvantage:!!(mods.disadvantage||o.disadvantage)};
  if(o.type!==undefined)opts.type=o.type;
  const focus=s.seats[o.actor].focus;
  if(focus&&!focus.startsWith('exp-'))opts.focus=focus;
  const {target,record,...result}=ua.resolve({id,mode,cost,level:sheet.level,
    intelligence:sheet.profile.scores.int},protect(unit,s.seats[o.target]?.focus,o.type??p.info.effect.damage?.type),draw,opts);
  if(result.damage){
    const hits=result.damage.entries.map(({type,raw})=>({type,sum:raw})),savedHalf=!!result.save?.passes;
    const bonus=require('./n214-impact.cjs').extra(s,unit,hits,savedHalf);
    if(bonus){
      const hit=result.damage=Rolls.damage(protect(unit,s.seats[o.target]?.focus,bonus.type),hits,{savedHalf},bonus);
      target.hp=hit.afterHP;target.temp=hit.afterTemp;
    }
  }
  if(unit.resist===undefined)delete target.resist;else target.resist=unit.resist;
  Object.assign(unit,target);
  if(s.school?.awake)require('./n231-delirium.cjs').hit(s,unit,result.damage);
  return result;
}
function save(s,o,ability,draw){
  const {disadvantage}=modifiers(s,'save',o.target);
  return Rolls.resolve({kind:'save',mod:s.units[o.target].saves[ability],dc:s.seats[o.actor].dc,
    advantage:Number(!!o.advantage),disadvantage:disadvantage+Number(!!o.disadvantage)},draw);
}
function protect(v,id,type){
  return F.resists(id,type)?{...v,resist:[...new Set([...(v.resist??[]),type])]}:v;
}
function harm(u,type,sum,savedHalf=false,focus,s){
  const damage=Rolls.damage(protect(u,focus,type),[{type,sum}],{savedHalf},require('./n214-impact.cjs').extra(s,u,[{type,sum}],savedHalf));
  Object.assign(u,{hp:damage.afterHP,temp:damage.afterTemp});
  if(s?.school?.awake)require('./n231-delirium.cjs').hit(s,u,damage);
  return damage;
}
function strike(s,p,o,v,draw){
  const effect=p.info.effect,saveRoll=save(s,o,effect.save,draw);
  const {count,type,sides}=effect.damage;
  const die=v.hp*2<=v.maxHp?effect.sidesIfAtMostHalfHp??sides:sides;
  const roll=Rolls.dice(draw,die,count);
  const damage=harm(v,type,roll.sum,saveRoll.passes,s.seats[o.target]?.focus,s);
  if(p.mode==='exp-provoke'&&!saveRoll.passes&&v.hp>0){
    s.provoked.push({caster:o.actor,target:o.target});
  }
  return {save:saveRoll,roll,damage};
}
function drawStream(o){
  const rolls=o.dice??[];
  let i=0;
  return {draw:sides=>{
    const value=rolls[i++];
    check(integer(value,1,sides));
    return value;
  },done:()=>check(Array.isArray(rolls)&&i===rolls.length)};
}
function rest(s,o,v){
  const C=require('../game-runtime.cjs').Characters;
  check(o.restApproved===true&&o.allied===true&&o.actor!==o.target&&!v.hibernate&&v.native&&
    v.native.id===o.target&&v.native.hp===v.hp&&C.profile(v.native).maxHp===v.maxHp);
  fields(o.options??{},[],['dice','recover','cards']);
  return draw=>{
    const after=C.shortRest(v.native,o.options,draw);
    v.native=after;
    v.maxHp=C.profile(after).maxHp;
    v.hp=after.hp;
    v.hibernate=true;
    return {hp:v.hp,hitDice:after.hitDice};
  };
}
module.exports={face,exchange,shadows,reroll,modifiers,allowedAttack,direct,save,harm,strike,drawStream,rest,
  appearance:social.hooks(disguise)};
