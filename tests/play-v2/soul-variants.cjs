'use strict';
// Probe the production tactical boundary on independent copies. No edits to
// the session or its issued history. The earned inventory supplies requests,
// while fixed level-one rules and known rolls supply the expected answers.
const {isDeepStrictEqual:same}=require('node:util');
const {tiers}=require('../../campaign/character-build/mystic/powers.cjs');
const {library}=require('../../campaign/character-build/spells.cjs');
const board=require('../../campaign/dm-house-board43.cjs').bind(
 require('../../campaign/combat-space.cjs').read().x.profiles.profiles.armor);
const power='exp-soul-harvest';
function offers(play){
 const rows=[];
 board.options(play,(_,intent)=>rows.push(intent));
 return rows;
}
function deny(play,intent,message){
 const prior=structuredClone(play),rows=[];
 try{board.advance(play,intent,rows);return false}
 catch(error){
   if(error.message!==message)throw error;
   return same(play,prior)&&!rows.length;
 }
}
function generate(f,first,spec,check){
 const base=f.state,k=spec.seat,actor=base.sheets[k];
 const learned=actor.picks['mystic-disciplines'];
 const tier=tiers.find(t=>learned.includes(t.power)&&t.mode===power);
 const command=f.offers().find(a=>a.target?.mode===power&&a.target.cost===2).target;
 check('inventory',{id:'exp-soul-reaper',costs:[1,2,3,4,5],levelOne:[1,2]},
   ()=>({id:tier.power,costs:tier.costs,levelOne:tier.levels[actor.level-1]}));
 const reject=(p,q)=>deny(p,q,'Unavailable Mystic action.');
 // The opening balance can pay three points. The level-one limit is still
 // two, so this refusal isolates the limit from insufficient funds.
 check('over-limit',{psi:4,offered:false,refused:true},()=>{
   const p=structuredClone(first),menu=offers(p),cost=tier.costs.find(n=>n>2);
   const q={...menu.find(r=>r.mode===power),cost};
   return {psi:p.sheets[k].resources.psi,offered:menu.some(r=>same(r,q)),refused:reject(p,q)};
 });
 for(const cost of [0,...tier.costs]){
   const valid=cost===1||cost===2;
   const rolled=spec.dice.slice(0,cost).reduce((a,b)=>a+b,0);
   const loss=spec.face>=18?Math.floor(rolled/2):rolled;
   check('cost-'+cost,valid?{offered:true,psi:2-cost,enemy:spec.enemy-loss,action:false}:
       {offered:false,refused:true},()=>{
     const p=structuredClone(base),q={...command,cost};
     const offered=offers(p).some(r=>same(r,q));
     if(!valid)return {offered,refused:reject(p,q)};
     board.advance(p,q,[]);
     return {offered,psi:p.sheets[k].resources.psi,enemy:p.fight.hp[0],action:p.fight.board.units[k].action};
   });
 }
 for(const balance of [0,1]){
   check('insufficient-'+balance,{prices:balance?[1]:[],refused:true},()=>{
     const p=structuredClone(base);
     p.sheets[k].resources.psi=p.fight.board.units[k].resources.psi=balance;
     const prices=offers(p).filter(r=>r.mode===power).map(r=>r.cost);
     return {prices,refused:reject(p,command)};
   });
 }
 for(const target of ['hero','ally']){
   check('invalid-'+target,{offered:false,refused:true},()=>{
     const p=structuredClone(base),q={...command,target};
     return {offered:offers(p).some(r=>same(r,q)),refused:reject(p,q)};
   });
 }
 // Another usable grant in this loadout is the high elf's cantrip.
 // Resolve the picked ID through the edition book, then require the real
 // legal zero-slot offer and reject the same shape aimed at a party member.
 const [grant]=actor.picks['origin-cantrip'];
 // The same d20 stream opens this DEX save (+0, DC 13). Seed 5 fails
 // and the d6 rolls 5. Seed 11 saves and consumes no damage roll.
 const rolls=k==='hero'?[['dex',20,6],['acid-splash',6,5]]:[['dex',20,19]];
 check('cantrip',{id:'acid-splash',level:0,psi:2,action:false,allyRefused:true,
   enemy:spec.enemy-(k==='hero'?5:0),rolls},()=>{
   const {id,level}=library.lookup(grant),p=structuredClone(base);
   const q=offers(p).find(r=>r.aim?.action===id&&r.aim.target==='guardian'&&r.aim.slot===0);
   if(!q)throw Error('Missing granted cantrip');
   const allyRefused=deny(p,{...q,aim:{...q.aim,target:k==='hero'?'ally':'hero'}},'Select an opponent.');
   board.advance(p,q,[]);
   return {id,level,psi:p.sheets[k].resources.psi,action:p.fight.board.units[k].action,allyRefused,
     enemy:p.fight.hp[0],rolls:p.fight.board.rolls.slice(base.fight.board.rolls.length).map(r=>[r.kind,r.sides,r.value])};
 });
}
module.exports={generate};
