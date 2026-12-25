'use strict';
// These readers also run in the shared links, turn and attack owners.
// Avoid importing those owners during registration.
const definitions=require('./durations-data.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const rules=new Map(definitions.map(d=>[d.id,d]));
const minimum=Object.freeze(Object.fromEntries(definitions.map(d=>[d.id,d.level])));
const protection='protection-from-evil-and-good';
const warded=['aberration','celestial','elemental','fey','fiend','undead'];
const threats=['charmed','frightened','possessed'];
const int=Number.isSafeInteger;
const check=ok=>{if(!ok)throw Error('Unavailable spell duration.')};
const now=(s,r)=>require('../../spell-engine/conditions.cjs').inTime(s,r);
const same=(a,b)=>a?.spell===b.spell&&a.caster===b.caster&&a.instance===b.instance;
function audit(s,r){
  const d=rules.get(r.spell);
  check(d&&int(r.instance)&&r.instance>0&&int(r.rank)&&r.rank>=d.level&&r.rank<=(d.level?7:0)&&
    r.concentration===!!d.focus&&int(r.start)&&r.start>=0&&now(s,r)&&s.units[r.target]&&
    (d.range!=='self'&&r.spell!=='shillelagh'||r.target===r.caster));
  if(d.seconds===null)check(r.until===null&&int(r.through));
  else check(r.until===r.start+d.seconds);
  if(r.spell==='heroism')check(int(r.amount)&&r.amount>=0&&int(r.lastTurn));
  if(r.spell==='shillelagh')check(int(r.mod)&&['wis','cha','int'].includes(r.ability)&&
    ['club','quarterstaff'].includes(r.weapon)&&typeof r.item==='string'&&typeof r.serial==='string');
  if(r.spell===protection)check(Array.isArray(r.existing));
  return true;
}
function held(s,r){
  const item=s.casters[r.caster]?.components.items.find(i=>i.id===r.item);
  return item?.type==='melee-weapon'&&item.instance===r.serial&&item.owner===r.caster&&
    item.quantity===1&&item.held===true&&item.wooden===true&&item.weapon===r.weapon;
}
function persists(s,r){
  if(!now(s,r))return false;
  if(r.spell==='shillelagh')return held(s,r);
  if(r.spell==='mage-armor')return s.units[r.target].armored===false;
  return true;
}
function active(s,id,k){
  return s.effects.find(r=>r.spell===id&&r.target===k&&!r.suppressed&&persists(s,r));
}
function fearless(s,k){return !!active(s,'heroism',k)}
function speed(s,k,feet){
  check(Number.isFinite(feet)&&feet>=0);
  return feet+(active(s,'longstrider',k)?10:0);
}
function baseArmor(u){
  const dex=u.scores?.dex;
  check(u.armored===false&&typeof u.shield==='boolean'&&int(dex)&&dex>=1&&dex<=30);
  return 13+Math.floor((dex-10)/2)+(u.shield?2:0);
}
function armor(s,k,ac){
  if(!active(s,'mage-armor',k))return ac;
  check(int(ac));
  return Math.max(ac,baseArmor(s.units[k]));
}
function resist(s,k,weapon){
  return weapon===true&&active(s,'blade-ward',k)?['bludgeoning','piercing','slashing']:[];
}
function studied(s,r,actor,target){
  return r.spell==='true-strike'&&r.caster===actor&&r.target===target&&s.turnNo===r.through&&
    s.turn.active===actor&&!r.suppressed&&now(s,r);
}
function covered(type){
  check(require('../../spell-engine/conditions.cjs').knownType(type));
  return warded.includes(type);
}
function modifiers(s,actor,target){
  return {advantage:Number(s.effects.some(r=>studied(s,r,actor,target))),
    disadvantage:Number(!!active(s,protection,target)&&covered(s.units[actor]?.type))};
}
// Called on the staged effects array, including for a miss or cancelled advantage.
function spend(s,actor,target){
  const index=s.effects.findIndex(r=>studied(s,r,actor,target));
  if(index>=0)s.effects.splice(index,1);
}
function prevents(s,target,kind,source){
  return threats.includes(kind)&&!!active(s,protection,target)&&covered(s.units[source]?.type);
}
// Conditions already present at casting remain. Only subsequent saves
// against these exact sources gain advantage.
function conditions(s,k){
  const sheet=(s.units[k].conditions??[]).filter(c=>threats.includes(c.kind));
  const links=s.effects.filter(r=>r.target===k&&threats.includes(r.condition)&&now(s,r))
    .map(r=>({id:r.conditionId,kind:r.condition,caster:r.caster,instance:r.instance}));
  return [...sheet,...links].map(c=>{
    check(typeof c.id==='string'&&c.id.length&&require('../../spell-engine/conditions.cjs').unique(s,k,c.id));
    const type=c.sourceType??s.units[c.caster]?.type;
    return {id:c.id,kind:c.kind,source:c.caster??null,instance:c.instance??null,warded:covered(type)};
  });
}
function saveAdvantage(s,k,conditionId){
  const r=active(s,protection,k);
  if(!r)return 0;
  const current=conditions(s,k).find(c=>c.id===conditionId);
  return Number(!!current?.warded&&r.existing.some(c=>equal(c,current)));
}
function pool(s,k,choice){
  const u=s.units[k],temp=u.temp??0;
  check(int(temp)&&temp>=0&&!s.floodChoice&&!s.effects.some(r=>r.target===k&&r.pausedTemp!==undefined));
  if(temp)check(['take','keep'].includes(choice));
  // Agathys tracks a balance separately. Replacing that pool with an
  // identical total must not retain its damage rider.
  if(choice!=='keep')check(!s.effects.some(r=>r.target===k&&r.spell==='armor-of-agathys'&&now(s,r)));
  return {temp,source:u.tempSource??null,speech:u.speechTemp??null,choice:temp?choice:'take'};
}
function grant(s,r,amount){
  const u=s.units[r.target];
  if(u.speechTemp!==undefined)require('../../spell-levels/3/motivational-speech.cjs').replace(s,r.target);
  u.temp=amount;
  u.tempSource={spell:r.spell,caster:r.caster,instance:r.instance};
}
function syncPool(s,k,u){
  const owner=u.tempSource;
  if(!['false-life','heroism'].includes(owner?.spell))return;
  const r=s.effects.find(t=>t.target===k&&same(owner,t));
  // These writers store provenance on their own link rather than tempSource.
  // Preserve a replacement even when the new balance happens to be equal.
  if(s.effects.some(t=>t.target===k&&t.instance===s.revision&&
      (t.spell==='armor-of-agathys'&&t.remaining===u.temp||
       t.spell==='motivational-speech'&&u.speechTemp===t.instance))){
    check(r?.pausedTemp===undefined);
    delete u.tempSource;
    return;
  }
  if(!r||!u.temp&&r.pausedTemp===undefined){
    u.temp=0;delete u.tempSource;
  }else if(r.pausedTemp!==undefined){
    check(!u.temp);
    if(!r.suppressed){u.temp=r.pausedTemp;delete r.pausedTemp}
  }else if(r.suppressed){
    r.pausedTemp=u.temp;u.temp=0;
  }
}
// Dash adds movement for this turn. It survives loss of the spell after use.
function dashes(s,k){
  return Number(s.retreatDash?.actor===k&&s.retreatDash.turn===s.turnNo);
}
function allowance(s,k){
  const u=s.units[k];
  check(int(s.turnNo)&&s.turnNo>=0&&!dashes(s,k)&&require('../../spell-engine/conditions.cjs').traits(s,k).canMove);
  if(s.stride){
    const {refresh}=require('../../spell-world/stride.cjs');
    check(s.stride.subject===k);
    const feet=refresh({...s,stride:{...s.stride,spent:0}}).units[k].remaining;
    check(feet>0);
    return {feet,spent:s.stride.spent};
  }
  // Outside the optional stride ledger the host supplies effective speed.
  check(int(u.speedFeet)&&u.speedFeet>0&&int(u.remaining)&&u.remaining>=0&&int(u.remaining+u.speedFeet));
  return {feet:u.speedFeet,remaining:u.remaining};
}
function dash(s,k){
  const {feet}=allowance(s,k);
  s.retreatDash={actor:k,turn:s.turnNo};
  if(s.stride)s.units[k].remaining=require('../../spell-world/stride.cjs').refresh(s).units[k].remaining;
  else s.units[k].remaining+=feet;
  return feet;
}
function reconcile(before,after){
  if(!after.retreatDash&&![...before.effects,...after.effects].some(r=>rules.has(r.spell)))return after;
  const s=structuredClone(after);
  if(s.retreatDash?.turn!==s.turnNo)delete s.retreatDash;
  s.effects=s.effects.filter(r=>!rules.has(r.spell)||persists(s,r));
  for(const r of s.effects){
    if(!rules.has(r.spell))continue;
    audit(s,r);
    if(r.spell===protection&&!r.suppressed){
      const old=conditions(before,r.target);
      for(const c of conditions(s,r.target))if(c.warded)
        check(old.some(t=>equal(c,t)));
    }
  }
  for(const [k,u] of Object.entries(s.units))syncPool(s,k,u);
  s.effects=s.effects.filter(r=>r.spell!=='false-life'||same(s.units[r.target].tempSource,r));
  return s;
}
module.exports=Object.freeze({minimum,audit,held,active,fearless,speed,baseArmor,armor,resist,modifiers,spend,
  prevents,conditions,saveAdvantage,pool,grant,dashes,allowance,dash,reconcile});
