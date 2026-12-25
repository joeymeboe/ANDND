'use strict';
// Host-only isolated cost and reaction cases. Reconstruct the sheet on
// replay. Only the trusted host owns the offers, outcomes and current head.
// A slot receipt pays for a confirmed cast. It does not resolve its spell.
const {journal,check,integer,fields,plain,key}=require('../../rules-expansion/record.cjs');
const {Characters:C}=require('../../game-runtime.cjs');
const access=require('../../spell-access.cjs');
const {library}=require('../spells.cjs');
const {resolve}=require('../../spell-engine/rolls.cjs');
function open(config){
  plain(config);
  const {sheet,offers}=structuredClone(config),{id,level,cls,subclass}=sheet;
  check(C.growth.coreFive(cls,subclass,level)&&sheet.hp>0&&!sheet.dead);
  const p=C.profile(sheet);
  const initial=()=>({actor:structuredClone(sheet),turn:0,reaction:false,consumed:[]});
  function apply(s,c){
    fields(c,['request','revision','actor','offer']);
    check(c.actor===id&&key(c.offer)&&Object.hasOwn(offers,c.offer));
    const o=offers[c.offer],a=s.actor;
    check(o.actor===id&&o.confirmed===true&&o.revision===s.revision&&key(o.event)&&!s.consumed.includes(o.event));
    s.consumed.push(o.event);
    if(o.kind==='turn'){
      check(o.turn===s.turn+1);s.turn++;s.reaction=true;
      return {turn:s.turn};
    }
    check(s.turn>0&&o.turn===s.turn&&o.eligible===true);
    let receipt;
    if(o.kind==='slot'){
      const grant={actor:id,id:o.spell,provider:'class',mode:'slot',rank:o.rank};
      const from=access.fromSheet(library,C,a);
      const paid=access.spend(from,grant);
      const pool=cls==='warlock'?'pact':'slot-'+o.rank;
      const left=paid.pools[pool].remaining;
      check(a.slots[o.rank-1]===left+1);a.slots[o.rank-1]=left;
      receipt={...grant,pool,left};
    }else if(o.kind==='stunning-strike'){
      check(p.features.includes(o.kind)&&cls==='monk'&&o.meleeWeaponHit===true&&
        key(o.target)&&o.target!==id&&a.resources.ki>0&&integer(o.d20,1,20)&&Number.isSafeInteger(o.conSave));
      const dc=8+p.proficiency+p.mods.wis;
      const save=resolve({kind:'save',dc,mod:o.conSave},()=>o.d20);
      receipt={target:o.target,save,remaining:--a.resources.ki,
        stunnedUntil:save.passes||o.immune?null:{actor:id,turn:s.turn+1,phase:'end'}};
    }else if(o.kind==='bardic-inspiration'){
      check(cls==='bard'&&o.bonusAvailable===true&&o.hears===true&&key(o.target)&&o.target!==id&&
        integer(o.feet,0,60)&&s.inspiredTurn!==s.turn&&a.resources[o.kind]>0);
      s.inspiredTurn=s.turn;
      receipt={target:o.target,die:level===5?8:6,seconds:600,remaining:--a.resources[o.kind]};
    }else{
      check(s.reaction&&integer(o.damage,1,1000000)&&p.features.includes(o.kind));
      if(o.kind==='slow-fall'){
        check(cls==='monk'&&o.falling===true);
        receipt={damage:Math.max(0,o.damage-5*level)};
      }else{
        check(o.kind==='uncanny-dodge'&&cls==='rogue'&&o.visible===true&&o.attackHit===true);
        receipt={damage:Math.floor(o.damage/2)};
      }
      s.reaction=false;
    }
    C.validate(a);
    return receipt;
  }
  const book=journal({version:1,sheet,offers},initial,apply);
  function submit(s,c,turn){
    plain(c);fields(c,['request','revision','actor','offer']);
    check(Object.hasOwn(offers,c.offer)&&(offers[c.offer].kind==='turn')===turn);
    return book.send(s,c);
  }
  return Object.freeze({...book,observe:(s,c)=>submit(s,c,true),send:(s,c)=>submit(s,c,false)});
}
module.exports={open};
