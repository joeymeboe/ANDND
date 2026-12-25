'use strict';
// These outcomes have a private host continuation. An ordinary step or
// change of turn cannot replace the verdict, impact or landing command.
function settled(s){
  return !s.suspendedShunt&&!s.shuntVerdict&&!s.pendingLevitation?.length&&!s.pendingBlast&&
    !s.pendingWhirlwindThrow&&!s.pendingWhirlwindFalls?.length;
}
// The general cast menu cannot clear a pending world event. The owner
// resolves it on the original revision before another ordinary decision.
// A roster held for expiry must be reconciled before changing the clock.
function ordinary(s,seconds=0){
  if(!settled(s)||s.jauntPassage||s.shunted?.[s.turn?.active])return false;
  return require('./roster.cjs').ready(s,seconds);
}
// Paid one-minute casts, granted only to the reviewed scene and slot.
const minuteSlots=new Map([
  ['motivational-speech',{room:[3,4,5,6,7],board:[3,4,5,6,7]}],
  ['regenerate',{room:[7],board:[7]}],
  ['symbol',{room:[7],board:[7]}],
  ['gift-of-alacrity',{room:[1,2,3,4,5,6,7],board:[1,2,3,4,5,6,7]}],
  ['alarm',{room:[1,2,3,4,5,6,7],board:[1,2,3,4,5,6,7]}],
  ['snare',{room:[1,2,3,4,5,6,7],board:[1,2,3,4,5,6,7]}],
  ['magic-circle',{room:[3,4,5,6,7],board:[3,4,5,6,7]}],
  ['commune',{room:[5,6,7],board:[5,6,7]}],
  ['contact-other-plane',{room:[5,6,7],board:[5,6,7]}],
  ['dream',{room:[5,6,7],board:[5,6,7]}],
  ['magic-jar',{room:[6,7],board:[6,7]}],
  ['fortunes-favor',{room:[2,3,4,5,6,7],board:[2,3,4,5,6,7]}],
  ['commune-with-nature',{room:[5,6,7],board:[5,6,7]}],
  ['geas',{room:[5,6,7],board:[5,6,7]}],
  ['teleportation-circle',{room:[5,6,7],board:[5,6,7]}],
  ['distort-value',{room:[1,2,3,4,5,6,7],board:[1,2,3,4,5,6,7]}],
  ['augury',{room:[2,3,4,5,6,7],board:[2,3,4,5,6,7]}],
  ['leomunds-tiny-hut',{room:[3,4,5,6,7],board:[3,4,5,6,7]}],
  ['wind-walk',{room:[6,7],board:[6,7]}],
  ['mordenkainens-magnificent-mansion',{room:[7],board:[7]}],
  ['gate-seal',{room:[4,5,6,7],board:[4,5,6,7]}],
  ['find-the-path',{room:[6,7],board:[6,7]}],
  ['flock-of-familiars',{room:[2,3,4,5,6,7],board:[2,3,4,5,6,7]}],
  ['conjure-minor-elementals',{room:[4,5,6,7],board:[4,5,6,7]}],
  ['conjure-celestial',{room:[7],board:[7]}],
  ['identify',{room:[1,2,3,4,5,6,7],board:[1,2,3,4,5,6,7]}],
  ['drawmijs-instant-summons',{room:[6,7],board:[6,7]}],
  ['phantom-steed',{room:[3,4,5,6,7],board:[3,4,5,6,7]}],
  ['creation',{room:[5,6,7],board:[5,6,7]}],
  ['conjure-fey',{room:[6,7],board:[6,7]}],
  ['illusory-script',{room:[1,2,3,4,5,6,7],board:[1,2,3,4,5,6,7]}],
  ['magic-mouth',{room:[2,3,4,5,6,7],board:[2,3,4,5,6,7]}],
  ['infernal-calling',{room:[5,6,7],board:[5,6,7]}],
  ['conjure-elemental',{room:[5,6,7],board:[5,6,7]}],
  ['animate-dead',{room:[3,4,5,6,7],board:[3,4,5,6,7]}],
  ['create-undead',{room:[6,7],board:[6,7]}],
  ['tiny-servant',{room:[3,4,5,6,7],board:[3,4,5,6,7]}],
]);
// Paid ten-minute casts, granted only to the reviewed scene and slot.
const longSlots=new Map([
  ['heroes-feast',{room:[6,7],board:[6,7]}],
  ['contingency',{room:[6,7],board:[6,7]}],
  ['clairvoyance',{room:[3,4,5,6,7],board:[3,4,5,6,7]}],
  ['mordenkainens-private-sanctum',{room:[4,5,6,7],board:[4,5,6,7]}],
  ['guards-and-wards',{room:[6,7],board:[6,7]}],
  ['legend-lore',{room:[5,6,7],board:[5,6,7]}],
  ['druid-grove',{room:[6,7],board:[6,7]}],
  ['mirage-arcane',{room:[7],board:[7]}],
  ['galders-tower',{room:[3,4,5,6,7],board:[3,4,5,6,7]}],
  ['hallucinatory-terrain',{room:[4,5,6,7],board:[4,5,6,7]}],
  ['scrying',{room:[5,6,7],board:[5,6,7]}],
  ['forbiddance',{room:[6,7],board:[6,7]}],
  ['dream-of-the-blue-veil',{room:[7],board:[7]}],
  ['find-steed',{room:[2,3,4,5,6,7],board:[2,3,4,5,6,7]}],
  ['find-greater-steed',{room:[4,5,6,7],board:[4,5,6,7]}],
  ['planar-ally',{room:[6,7],board:[6,7]}],
  ['prayer-of-healing',{room:[2,3,4,5,6,7],board:[2,3,4,5,6,7]}],
  ['fabricate',{room:[4,5,6,7],board:[4,5,6,7]}],
]);
const rites=new Map([
  ['gentle-repose',{seconds:606,rank:2,board:true,room:true}],
  ['wristpocket',{seconds:606,rank:2,board:true,room:true}],
  ['detect-magic',{seconds:606,rank:1,board:true,room:true}],
  ['feign-death',{seconds:606,rank:3,board:true,room:true}],
  ['water-breathing',{seconds:606,rank:3,board:true,room:true}],
  ['water-walk',{seconds:606,rank:3,board:true,room:true}],
  ['alarm',{"seconds":660,"rank":1,"board":true,"room":true}],
  ['animal-messenger',{"seconds":606,"rank":2,"board":true,"room":true}],
  ['augury',{"seconds":660,"rank":2,"board":true,"room":true}],
  ['beast-sense',{"seconds":606,"rank":2,"board":true,"room":true}],
  ['commune',{"seconds":660,"rank":5,"board":true,"room":true}],
  ['commune-with-nature',{"seconds":660,"rank":5,"board":true,"room":true}],
  ['comprehend-languages',{"seconds":606,"rank":1,"board":true,"room":true}],
  ['contact-other-plane',{"seconds":660,"rank":5,"board":true,"room":true}],
  ['detect-poison-and-disease',{"seconds":606,"rank":1,"board":true,"room":true}],
  ['divination',{"seconds":606,"rank":4,"board":true,"room":true}],
  ['drawmijs-instant-summons',{"seconds":660,"rank":6,"board":true,"room":true}],
  ['forbiddance',{"seconds":1200,"rank":6,"room":true,"board":true}],
  ['identify',{"seconds":660,"rank":1,"board":true,"room":true}],
  ['illusory-script',{"seconds":660,"rank":1,"board":true,"room":true}],
  ['leomunds-tiny-hut',{"seconds":660,"rank":3,"board":true,"room":true}],
  ['locate-animals-or-plants',{"seconds":606,"rank":2,"board":true,"room":true}],
  ['magic-mouth',{"seconds":660,"rank":2,"board":true,"room":true}],
  ['meld-into-stone',{"seconds":606,"rank":3,"board":true,"room":true}],
  ['phantom-steed',{"seconds":660,"rank":3,"room":true,"board":true}],
  ['purify-food-and-drink',{"seconds":606,"rank":1,"board":true,"room":true}],
  ['rarys-telepathic-bond',{"seconds":606,"rank":5,"board":true,"room":true}],
  ['silence',{"seconds":606,"rank":2,"board":true,"room":true}],
  ['skywrite',{"seconds":606,"rank":2,"board":true,"room":true}],
  ['speak-with-animals',{"seconds":606,"rank":1,"board":true,"room":true}],
  ['tensers-floating-disk',{"seconds":606,"rank":1,"board":true,"room":true}],
  ['unseen-servant',{"seconds":606,"rank":1,"board":true,"room":true}],
]);
const hours=new Map([
  ['raise-dead',{seconds:3600,slot:{room:[5,6,7],board:[5,6,7]}}],
  ['reincarnate',{seconds:3600,slot:{room:[5,6,7],board:[5,6,7]}}],
  ['resurrection',{seconds:3600,slot:{room:[7],board:[7]}}],
  ['awaken',{"seconds":28800,"slot":{"board":[5,6,7],"room":[5,6,7]}}],
  ['ceremony',{"seconds":3600,"ritual":{"board":[1],"room":[1]},"slot":{"board":[1,2,3,4,5,6,7],"room":[1,2,3,4,5,6,7]}}],
  ['create-homunculus',{"seconds":3600,"slot":{"board":[6,7],"room":[6,7]}}],
  ['create-magen',{"seconds":3600,"slot":{"board":[7],"room":[7]}}],
  ['find-familiar',{"seconds":3600,"ritual":{"board":[1],"room":[1]},"slot":{"board":[1,2,3,4,5,6,7],"room":[1,2,3,4,5,6,7]}}],
  ['glyph-of-warding',{"seconds":3600,"slot":{"board":[3,4,5,6,7],"room":[3,4,5,6,7]}}],
  ['hallow',{"seconds":86400,"slot":{"board":[5,6,7],"room":[5,6,7]}}],
  ['linked-glyphs',{"seconds":3600,"slot":{"board":[3,4,5,6,7],"room":[3,4,5,6,7]}}],
  ['planar-binding',{"seconds":3600,"slot":{"board":[5,6,7],"room":[5,6,7]}}],
  ['plant-growth',{"seconds":28800,"slot":{"board":[3,4,5,6,7],"room":[3,4,5,6,7]}}],
  ['simulacrum',{"seconds":43200,"slot":{"board":[7],"room":[7]}}],
  ['temple-of-the-gods',{"seconds":3600,"slot":{"room":[7],"board":[7]}}],
]);
function castSeconds(id,mode){
  if(hours.has(id))return hours.get(id).seconds+(mode==='ritual'?600:0);
  if(mode==='ritual')return rites.get(id)?.seconds;return longSlots.has(id)?600:60}
function minuteAllowed(id,mode,rank,scene){
  if(!['room','board'].includes(scene))return false;
  if(hours.has(id))return ['ritual','slot'].includes(mode)&&hours.get(id)[mode]?.[scene]?.includes(rank)===true;
  if(mode==='ritual')return rites.get(id)?.[scene]===true&&rites.get(id).rank===rank;
  if(id==='mending')return mode==='cantrip'&&rank===0;
  return mode==='slot'&&(longSlots.get(id)??minuteSlots.get(id))?.[scene]?.includes(rank)===true;
}
module.exports={settled,ordinary,minuteAllowed,castSeconds};
