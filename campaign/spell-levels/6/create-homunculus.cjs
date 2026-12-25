// XGE p. 152. Isolated host contract. Creature form and roster insertion
// remain the shared actor engine's job. Never construct a stat block here.
'use strict';
const {check,subject,choice,sync,valid,begin}=require('../../spell-rulings/host.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const id='create-homunculus',level=6;
const component={verbal:true,somatic:true,material:{alternatives:[[
  {id:'jewelled-dagger',minCopper:100000,quantity:1,consume:false},
  ...['clay','ash','mandrake-root'].map(id=>({id,minCopper:0,quantity:1,consume:true}))
]]}};
function prepare(s,e,receipt,draw){
  const next=begin(s,e,id,level,0,0);
  check(receipt.actor===e.actor&&receipt.form==='mm-homunculus'&&receipt.reviewed===true&&
    receipt.completed===s.clock&&receipt.started>=0&&s.clock-receipt.started===3600&&receipt.components===true);
  if(s.homunculi?.[e.actor]&&!subject(s,s.homunculi[e.actor].unit).dead)return {state:next,request:null};
  const creator=subject(next,e.actor),event={id:e.actor};
  check(!creator.dead&&creator.hp>0&&!s.homunculi?.[e.actor]?.loan);
  const part={type:'piercing',...dice(draw,4,2)};
  // XGE bars reductions. Vulnerability is an increase and still applies.
  const kinds=['immune','resist'];
  for(const k of kinds)if(creator[k])creator[k]=creator[k].filter(x=>x!=='piercing');
  damage(next,event,part,{},draw);
  for(const k of kinds)if(s.units[e.actor][k])creator[k]=[...s.units[e.actor][k]];
  return {state:next,event,request:creator.dead||creator.hp===0?null:{actor:e.actor,form:receipt.form,instance:e.instance}};
}
function settle(s,e){
  sync(s,e);
  const next=structuredClone(s),bond=choice(next.homunculi,e.actor);
  const u=subject(next,e.actor),v=subject(next,bond.unit);
  if(bond.form==='mm-homunculus'){
    require('../../spell-world/homunculus.cjs').identity(next,e.actor,bond);
    if(!u.dead&&!v.dead)check(e.reviewed===true&&e.instance===bond.instance&&
      !s.pending&&!s.interrupt&&!s.review&&!s.turn?.prompt&&!s.focusSave&&!s.fight&&!s.encounter&&
      !bond.rests?.includes(e.rest)&&!s.controlled?.order.length&&!s.controlled?.prompt);
  }
  if(u.dead){v.hp=0;v.dead=true}
  check(v.dead||e.kind==='long-rest'&&e.completed===true&&valid(e.rest)&&e.rest!==bond.rest);
  if(bond.loan){
    check(v.maxHp>bond.loan);u.maxHp+=bond.loan;v.maxHp-=bond.loan;v.hp=Math.min(v.hp,v.maxHp);
    delete bond.loan;
  }
  if(v.dead){
    delete next.homunculi[e.actor];
    if(bond.form==='mm-homunculus'&&next.controlled){
      const c=next.controlled;
      delete c.actors[bond.unit];c.order=c.order.filter(k=>k!==bond.unit);
      if(c.prompt?.target===bond.unit)delete c.prompt;
      if(!Object.keys(c.actors).length)delete next.controlled;
    }
  }else if(bond.form==='mm-homunculus'){
    (bond.rests??=[]).push(e.rest);
    bond.rest=e.rest;bond.window=s.clock;bond.election=s.revision+1;bond.mayChoose=u.plane===v.plane&&!!u.plane;
  }
  else{bond.rest=e.rest;bond.mayChoose=true}
  next.revision++;return next;
}
function transfer(s,e,draw){
  sync(s,e);
  const next=structuredClone(s),bond=choice(next.homunculi,e.actor);
  const u=subject(next,e.actor),v=subject(next,bond.unit),pool=u.hitDice;
  check(!u.dead&&!v.dead&&bond.mayChoose===true&&bond.rest===e.rest&&!bond.loan&&u.plane&&u.plane===v.plane&&
    Number.isSafeInteger(e.count)&&e.count>0&&Number.isSafeInteger(pool.total)&&Number.isSafeInteger(pool.remaining)&&
    pool.remaining>=e.count&&pool.remaining<=pool.total&&e.count*2<=pool.total&&Number.isSafeInteger(u.conMod));
  if(bond.form==='mm-homunculus'){
    require('../../spell-world/homunculus.cjs').identity(next,e.actor,bond);
    check(bond.election===s.revision&&bond.window===s.clock&&e.instance===bond.instance&&e.reviewed===true&&
      pool.owner===e.actor&&pool.total===s.casters[e.actor].characterLevel&&
      !s.controlled?.order.length&&!s.controlled?.prompt);
  }
  // A heterogeneous pool is usable only with explicit, distinct earned
  // die IDs. Never infer sides from class level or choose dice for a player.
  const legal=d=>[6,8,10,12].includes(d);
  let amount;
  if(pool.dice!==undefined){
    check(bond.form==='mm-homunculus'&&pool.sides===undefined&&Array.isArray(pool.dice)&&
      pool.dice.length===pool.total&&pool.dice.every(d=>valid(d.id)&&legal(d.sides)&&typeof d.spent==='boolean')&&
      new Set(pool.dice.map(d=>d.id)).size===pool.total&&pool.dice.filter(d=>!d.spent).length===pool.remaining&&
      Array.isArray(e.dice)&&e.dice.length===e.count&&new Set(e.dice).size===e.count);
    const picked=e.dice.map(id=>pool.dice.find(d=>d.id===id));
    check(picked.every(d=>d&&!d.spent));
    amount=0;
    for(const d of picked){
      const value=dice(draw,d.sides,1,u.conMod).sum;
      check(value>=0);amount+=value;d.spent=true;
    }
  }else{
    check(!Object.hasOwn(e,'dice')&&(bond.form!=='mm-homunculus'||legal(pool.sides)));
    amount=dice(draw,pool.sides,e.count,u.conMod*e.count).sum;
  }
  check(amount>0&&u.maxHp>amount);pool.remaining-=e.count;
  u.maxHp-=amount;u.hp=Math.min(u.hp,u.maxHp);v.maxHp+=amount;v.hp+=amount;
  bond.loan=amount;bond.mayChoose=false;next.revision++;return next;
}
module.exports={id,level,component,prepare,settle,transfer};
