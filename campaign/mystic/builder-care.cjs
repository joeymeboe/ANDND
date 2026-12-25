'use strict';
// A first narrow use of an earned discipline by a Creator 2 actor. The
// campaign supplies the turn and reach proof. Never post a previewed amount,
// a caller-computed balance or a free action back to the character reader.
const R=require('./index.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const {fields,check,integer,key,plain}=require('../rules-expansion/record.cjs');
const {distance}=require('../spell-world/geometry.cjs');
const copy=structuredClone;
function care(builder,sheets,offer){
  const {C}=builder;
  plain(offer);
  const {actor,target,clock,serial,cost,place,positions,id,dice}=copy(offer);
  check(offer.verified===true&&offer.actionAvailable===true&&offer.inReach===true&&offer.clear===true&&
    offer.healingAllowed===true&&offer.quiet===true&&key(id)&&key(place)&&integer(serial,1,1000000)&&
    integer(clock,0,1000000000)&&['hero','ally'].includes(actor)&&target===(actor==='hero'?'ally':'hero'));
  const base=copy(sheets),owner=base[actor];
  const units={};
  for(const k of [actor,target]){
    const a=base[k],p=C.profile(a);
    check(a.id===k&&a.creator===2&&a.hp>0&&!a.dead&&[positions[k].q,positions[k].r,positions[k].z??0].every(Number.isSafeInteger));
    units[k]={hp:a.hp,maxHp:p.maxHp,saves:p.saves,position:positions[k],place};
  }
  // A plain, immediate heal with no other on-spend or triggered effects.
  // Bind the listed tier against the *current* native balance. The isolated
  // book is only a verifier for this action. Its fresh pool never replaces it.
  check(distance(positions[actor],positions[target])<=5&&owner.cls==='mystic'&&
    !['unbound','ascetic'].includes(owner.subclass)&&integer(cost,1,owner.resources.psi)&&
    units[target].hp<units[target].maxHp);
  const book=R.open({units,roster:{[actor]:builder.context(owner)},clock,offers:{
    turn:{actor,kind:'start',event:true,verified:true,revision:0,clock,serial},
    heal:{actor,kind:'power',verified:true,revision:1,allowed:true,id:'psionic-restoration',mode:'mend-wounds',
      target,targetApproved:true,inReach:true,clear:true,cost,dice}
  }});
  const before=book.observe(book.start(),{actor,offer:'turn',request:'begin',revision:0});
  const select={actor,offer:'heal',revision:1,request:'confirm'};
  const q=book.quote(before,select);
  check(q.paid===cost&&q.timing==='action');
  const quote={id,actor,target,serial,paid:cost,before:owner.resources.psi,after:owner.resources.psi-cost};
  let receipt;
  return Object.freeze({quote:()=>copy(quote),commit(current,command){
    fields(command,['id','actor','serial']);
    check(command.id===id&&command.actor===actor&&command.serial===serial);
    if(receipt&&equal(receipt.sheets,current))return copy(receipt);
    check(equal(base,current));
    if(!receipt){
      const after=book.send(before,select),next=copy(base);
      next[actor].resources.psi-=q.paid;
      next[target].hp=after.units[target].hp;
      C.validate(next[actor]);C.validate(next[target]);
      receipt={quote,sheets:next,actionSpent:true,healed:next[target].hp-base[target].hp,
        rolls:after.entries.at(-1).result.result.roll.values};
    }
    return copy(receipt);
  }});
}
module.exports={care};
