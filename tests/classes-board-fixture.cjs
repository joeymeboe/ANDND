'use strict';
// Shared public square and spell choices. No actual game journal.
const {Characters:C,Square:S,createTactics}=require('../campaign/game-runtime.cjs');
const doc={...require('../campaign/square.json'),startLevel:1,rest:true};
const m={...doc,encounter:{...doc.encounter,at:[2,4]}},K=C.house43.creator;
const mk=(cls,level=1,path=null,id='hero',known=null)=>{
 let d=K.defaults(cls);if(known)d.picks['class-known'][1]=known;
 let a=K.actor(d,id);
 for(let n=2;n<=level;n++)a=C.growth.apply(a,{level:n,picks:C.house43.level(a,n,path?{'growth-subclass':[path]}:{}).picks});
 return a
};
const board=(cls,level,path,seed=1832,ally='fighter',custom=m,solo=false,known=null,retreat=false)=>{
 let d=K.defaults(cls),other=K.defaults(ally);other.name='Nova';
 const s=require('./class-board54.cjs').actors(custom,seed,cls,K.party(d,other));
 if(level>1)s.actors.hero={...mk(cls,level,path,'hero',known),dead:false,potions:0};
 if(cls==='tarocchi')C.creator2.seedPack(s.actors.hero,seed);
 if(solo)s.members=['hero'];
 const map=S.map(custom).adapter(s);
 const T=createTactics(!retreat?map:{...map,ai:(b,id)=>({...map.ai(b,id),path:[{q:3,r:2},{q:3,r:3}]})});
 let b=T.create(s,s.floor); const ids=()=>T.actions(b).filter(x=>!x.reason).map(x=>x.id);
 function check(){
 for(const k of s.members){let a=s.actors[k],u=b.units[k];
 for(const key of ['hp','dead','slots','potions','wind','surge','resources'])if(u[key]!==undefined)a[key]=structuredClone(u[key]);
 C.creator2.syncClass(a,u);C.creator2.syncAmmo(a,u);C.creator2.syncLoadout(a,u);
 C.validate(a)}
 if(!b.result)T.validate(structuredClone(b),s)
 }
 check();function step(intent){b=T.step(b,T.owner(b),intent);check();return b}
 function act(action,x={}){return step({kind:'act',aim:{action,...x}})}
 return {act,step,ids,s,T,map,get b(){return b}}
};const target={target:'guardian'};

const missile={slot:1,targets:['guardian']};
const hands=()=>[
   [405,31,'two-pair-9-ray-of-frost','ray-of-frost',target,2,3],
   [29624,11,'four-of-a-kind','ray-of-frost',{targets:['guardian']},4,1],
   [216082,35,'straight-flush','magic-missile',missile,5,0],
   [925,35,'full-house','heroism',{target:'hero',slot:1},3,0],
   [928,32,'straight','thunderwave',{cell:{q:2,r:4},slot:1},3,2]
];
module.exports={doc,m,K,mk,board,target,missile,hands};
