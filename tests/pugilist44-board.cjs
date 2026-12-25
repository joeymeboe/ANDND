'use strict';
// Public square plus explicit disposable level entitlements. Never load a play.
const assert=require('node:assert/strict');
const {Characters:C,Square:S,Area,createTactics}=require('../campaign/game-runtime.cjs');
const K=C.creator2,copy=structuredClone,eq=assert.deepStrictEqual;
const doc={...require('../campaign/square.json'),startLevel:1,start:{hero:[2,1],ally:[2,2]}};
const cold=x=>JSON.parse(Area.canonical(x));
const act=(action,target)=>({kind:'act',aim:{action,...(target===undefined?{}:{target})}});
const enemy=action=>act(action,'guardian');
function grow(a,level,path){
 for(let n=2;n<=level;n++){
  const {picks}=C.growth.options(a,n,{'growth-subclass':[path]});
  a=C.growth.apply(a,{level:n,picks});
 }
 return a;
}
function fixture(path,level=3,{id='hero',seed=1356,solo=false,edit,kit,partner}={}){
 const cls=path=>path==='mastermind'?'rogue':'pugilist';
 const make=k=>{
  const d=K.defaults(k===id?cls(path):partner?cls(partner):'fighter');
  if(k===id&&kit)Object.assign(d.picks,kit);
  return K.adjust({...d,name:k==='hero'?'Lark':'River'});
 };
 const s=require('./class-board54.cjs').actors(doc,seed,make('hero').cls,K.party(make('hero'),make('ally')));
 if(solo)s.members=['hero'];
 s.actors[id]=grow(s.actors[id],level,path);
 if(partner){
  const other=id==='hero'?'ally':'hero';
  s.actors[other]=grow(s.actors[other],level,partner);
 }
 edit?.(s.actors[id]);
 const map=S.map(doc).adapter(s),T=createTactics(map);
 function validate(b){
  if(b.result)return;
  const actors=copy(s.actors);
  for(const k of s.members){
    const u=b.units[k],a=actors[k];
    for(const name of ['hp','dead','potions','wind','surge','slots','resources'])a[name]=copy(u[name]);
    K.syncAmmo(a,u);K.syncLoadout(a,u);K.syncClass(a,u);
    C.validate(a);
  }
  T.validate(cold(b),{...s,actors});
 }
 const b=T.create(s,s.floor);
 eq(T.create(cold(s),s.floor,null,cold(b.rolls)),b);
 validate(b);
 function step(board,cmd){
   const actor=T.owner(board),before=cold(board);
   const next=T.step(board,actor,cmd);
   eq(before,board);
   const tape=next.rolls.slice(board.rolls.length);
   eq(T.step(before,actor,cold(cmd),cold(tape)),next);
   validate(next);
   return next;
 }
 return {T,s,b,step,validate,map};
}
module.exports={fixture,act,enemy,grow,assert,eq,copy,C,K,cold};
