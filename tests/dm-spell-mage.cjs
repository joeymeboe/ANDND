'use strict';
// Earn the test spell through an ordinary, version-pinned Wizard spellbook.
const assert=require('node:assert/strict');
const {library:lib,pilot}=require('./spell-engine/pilot.cjs');
const Learn=require('../campaign/dm-spell-lists.cjs');
const Prep=require('../campaign/spell-preparation.cjs');
const Access=require('../campaign/spell-access.cjs');
const {create}=require('../campaign/spell-decision.cjs');
const {cold}=require('./dm-spell-upper.cjs');
const p=(q,r=0,z=0)=>({q,r,z});
const cache=new Map();
function caster(actor,id){
  const key=actor+'/'+id;
  if(cache.has(key))return cold(cache.get(key));
  const host={actor,cls:'wizard',level:13,books:['xge']};
  let state;
  for(let n=1;n<=host.level;n++){
    const h={...host,level:n},v=Learn.view(lib,h);
    const a={actor,cls:h.cls,level:n,mods:{int:4},
      cantrips:['light','mage-hand','ray-of-frost','fire-bolt','message'].slice(0,3+Number(n>=4)+Number(n>=10))};
    const options=Learn.lists(lib,h).options.filter(x=>lib.lookup(x).level>0&&!state?.learned.flat().includes(x));
    if(options.includes(id))options.unshift(...options.splice(options.indexOf(id),1));
    const learned=options.slice(0,n===1?6:2);
    state=n===1?Prep.create(v,a,{learned,prepared:learned.slice(0,5)}):Prep.advance(v,state,a,learned);
  }
  const view=Learn.view(lib,host);
  Learn.wizardCheck(lib,host,state.learned,[]);
  const book=state.learned.flat();
  assert(book.includes(id));
  const prepared=[id,...book.filter(k=>k!==id)].slice(0,17);
  state=Prep.prepare(view,state,prepared,{kind:'long-rest',complete:true,bookAvailable:true,minutes:180}).state;
  const c=Access.derive(lib,Prep.input(view,cold(state)));
  c.components={freeHands:1,canSpeak:true,armorProficient:true,focusTypes:[],
    items:[{id:'pouch',type:'components',owner:actor,quantity:1}]};
  cache.set(key,c);return cold(c);
}
function scene(s){
  return {id:'scene',revision:s.revision,cells:s.cells,known:(_,k)=>!s.units[k].hidden,knownPoint:()=>true,
    entities:Object.entries(s.units).map(([id,u])=>({id,position:u.position,kind:'creature',team:id==='guardian'?'enemy':'ally'})),
    ray:(_a,b)=>b.q===s.barrier?{clear:false,visible:false,cover:Infinity}:{clear:true,visible:true,cover:0},
    isGround:x=>x.z===0};
}
function start(h,actor,rank,context){
  const {state:s,other,choice}=pilot(actor);
  s.casters[actor]=caster(actor,h.id);
  s.context=context;s.turnNo=2;s.areas={};
  for(const u of Object.values(s.units)){
    Object.assign(u,{maxHp:100,hp:100,position:p(u.position.q),saves:{dex:0,con:0}});
  }
  s.cells=Array.from({length:68},(_,i)=>p(i));
  return {state:s,other,q:{...choice,id:h.id,rank,targets:[]},engine:create(lib,scene,[h])};
}
module.exports={caster,start,p,scene};
