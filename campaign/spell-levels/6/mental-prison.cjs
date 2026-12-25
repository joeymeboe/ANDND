// Xanathar's Guide p. 161. The psychic damage on the initial save is the
// same on either result. Only the subject perceives the illusory boundary.
'use strict';
const {subject,check}=require('../../spell-rulings/host.cjs');
const H=require('../../spell-rulings/influence.cjs');
const {condition}=require('../../spell-rulings/upper-influence.cjs');
const {immunities,prevents}=require('../../spell-engine/conditions.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {save}=require('../../spell-engine/saves.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const id='mental-prison',level=6;
function inspect(s,k){
  const t=subject(s,k),immune=immunities(s,k).has('charmed');
  check(immune||Number.isSafeInteger(t.saves?.int));
  return {immune,free:immunities(s,k).has('restrained')||prevents(s,k,'restrained',true)};
}
function hit(s,event,n,draw){
  damage(s,event,{type:'psychic',...dice(draw,10,n)}, {},draw);
}
function apply(s,r,facts,draw){
  const k=r.target,t=subject(s,k),test=facts.immune?{automatic:true,passes:true,die:[],dc:r.dc}:
    save(s,k,'int',r.dc,0,draw);
  const event={id:k,save:test};
  if(!test.passes){
    r.origin={place:t.place,cell:key(t.position)};
    if(!facts.free)condition(r,'restrained');
    s.effects.push(r);
  }
  hit(s,event,5,draw);
  return event;
}
function barrier(s,observer){
  const r=H.live(s,id,observer);
  return r?{outsideSight:false,outsideHearing:false,instance:r.instance}:null;
}
function breach(s,e,draw){
  const {out,row}=H.stage(s,id,e),t=subject(out,e.actor);
  check(e.through===true&&['moved','melee','reach'].includes(e.kind)&&!t.dead);
  if(e.kind==='moved')check(t.place!==row.origin.place||key(t.position)!==row.origin.cell);
  H.remove(out,row);
  const rolls=[],event={id:e.actor};
  hit(out,event,10,H.die(draw,rolls));
  out.lastInfluence={kind:e.kind,instance:e.instance,event,rolls};
  return require('../../spell-engine/links.cjs').reconcile(s,out);
}
module.exports=Object.freeze({id,level,feet:60,components:'S',save:'intelligence',inspect,apply,barrier,breach});
