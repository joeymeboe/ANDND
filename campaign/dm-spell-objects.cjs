'use strict';
// 2014 DMG p. 200. Host supplies the real, identified item, authorized class
// books, inventory revision, ability and any modified check. No client data.
const lists=require('./dm-spell-lists.cjs');
const {resolve}=require('./spell-engine/rolls.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const check=(ok,msg)=>{if(!ok)throw Error('Spell object: '+msg)};
const table=[13,13,13,15,15,17,17,18];
function scroll(lib,p,host){
  const {item,policy,revision}=host;
  check(p.edition===lib.edition&&policy.actor===p.actor&&policy.level===p.level&&policy.cls===p.cls,'caster');
  check(Number.isSafeInteger(revision)&&revision>=0&&item?.group==='item-spell-scroll'&&
    item.owner===p.actor&&item.held===true&&item.identified===true&&item.quantity===1&&
    typeof item.instance==='string'&&/^[a-z][a-z0-9-]{0,45}$/.test(item.instance),'scroll');
  const row=lib.resolve(item.ref);
  // Class membership is independent of the present slot ceiling. Exclude
  // off-list grants, subclass imports and discoveries in this first reader.
  check(p.ability&&policy.subclass==null&&!policy.discovery&&['cleric','wizard','druid','bard',
    'ranger','paladin','sorcerer','artificer','warlock'].includes(p.cls),'ordinary caster');
  check(lists.lists(lib,{...policy,level:20}).options.includes(row.id),'list');
  const dc=table[row.level],eligible=Math.max(p.maxLearnedRank,...p.arcanum);
  return {actor:p.actor,edition:p.edition,revision,instance:item.instance,id:row.id,
    rank:row.level,time:row.casting,attack:dc-8,dc,checkDC:row.level>eligible?10+row.level:null,
    modifier:p.attack-p.proficiency,ability:p.ability};
}
function readScroll(lib,p,host,approved,draw){
  const offer=scroll(lib,p,host);
  check(equal(offer,approved),'stale approval');
  const result=offer.checkDC===null?null:resolve({kind:'check',dc:offer.checkDC,
    mod:offer.modifier,advantage:host.advantage,disadvantage:host.disadvantage,bonus:host.bonus},draw);
  // The enclosing action calls this once when casting finishes, including
  // failed over-level checks. Interruption discards an uncommitted quote.
  return {item:{...structuredClone(host.item),quantity:0},success:result?.passes??true,result};
}
// Original class, ordinary hand payment only. The existing card engine
// determines paid rank. Hold out pending choices and exhaustion transfers.
function card(lib,runtime,sheet,revision,id,cardId){
  const {Characters:C,TarocchiDeck44:D,ExpandedClasses44:X}=runtime;
  C.validate(sheet);
  check(Number.isSafeInteger(revision)&&revision>=0&&sheet.cls==='tarocchi'&&sheet.creator===2,'card owner');
  const p=X.profile(C.profile(sheet)),v=D.view(sheet.cards,p),row=lib.lookup(id);
  check(v.box==='intact'&&!v.choice.length&&v.hand.includes(cardId),'card');
  check(row?.id===id&&(row.level?sheet.learned:sheet.cantrips).includes(id)&&
    lists.get('andnd-tarocchi').routes.some(t=>t.min<=p.level&&t.spells.includes(id)),'earned card spell');
  const cmd={kind:'cast',card:cardId,slot:row.level};
  const {effect}=D.step(sheet.cards,p,cmd);
  check(!effect.exhaustion&&effect.slot<=7,'special consequence');
  return {edition:lib.edition,revision,actor:sheet.id,id,card:cardId,ability:'cha',rank:effect.slot,
    cantripLevel:effect.cantripLevel};
}
function playCard(lib,runtime,sheet,revision,approved){
  const offer=card(lib,runtime,sheet,revision,approved.id,approved.card);
  check(equal(offer,approved),'stale card');
  const next=structuredClone(sheet),{Characters:C,TarocchiDeck44:D,ExpandedClasses44:X}=runtime;
  const profile=X.profile(C.profile(sheet));
  next.cards=D.step(sheet.cards,profile,{kind:'cast',card:offer.card,slot:lib.lookup(offer.id).level}).state;
  C.validate(next);return next;
}
module.exports=Object.freeze({scroll,readScroll,card,playCard});
