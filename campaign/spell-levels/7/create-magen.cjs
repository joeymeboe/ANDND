'use strict';
// IDRotF p. 318 and appendix C. The host supplies the actual approved
// template and physical site. The cost outlives the construct.
const R=require('../../dm-spell-replicas.cjs');
const {magen:id,check,subject,n}=R;
const Life=require('../4/aura-of-life.cjs');
const variants=Object.freeze({'hypnos-magen':1,'demos-magen':2,'galvan-magen':3});
const component=(id,minCopper,consume)=>({id,minCopper,consume,quantity:1});
const material={alternatives:[[component('quicksilver',50000,true),component('human-doll',0,true),
  component('crystal-rod',150000,false)]]};
function inspect(s,q,a,scene){
  const {r,...d}=R.inspect(s,q,a,scene),maker=subject(s,q.actor);
  check(r.source==='idrotf'&&r.appendix==='C'&&r.type==='construct'&&
    Object.hasOwn(variants,r.species)&&variants[r.species]===r.cr&&a.variant===r.species&&
    a.creatorBlood===true&&a.lifeSized===true&&a.rodVerified===true);
  const loss=Math.max(1,r.cr);
  check(a.acceptedLoss===loss&&a.maximumReviewed===true&&n(maker.hp)&&n(maker.maxHp)&&
    maker.maxHp===a.maximum&&maker.hp<=maker.maxHp&&maker.maxHp>loss&&
    !maker.conditions?.some(t=>t.kind==='maximum-hp-loss')&&
    !Life.prevents(s,scene,q.actor,'maximum-hp-loss'));
  d.unit.cr=r.cr;
  return {...d,loss};
}
function apply(s,c,d){
  const maker=s.units[c.actor];
  maker.maxHp-=d.loss;
  maker.hp=Math.min(maker.hp,maker.maxHp);
  R.create(s,c,d,{permanentLoss:d.loss});
  s.last.events[0].maximumLoss=d.loss;
}
// Fold into a rebuild from the original base, never subtract a second
// time from the current sheet. No restore route within this slot ceiling.
function loss(s,k){
  const identity=R.identity(s,k);
  return R.history(s).filter(t=>t.spell===id&&t.casterOrigin===identity)
    .reduce((value,r)=>{
      check(n(r.permanentLoss)&&r.permanentLoss>=1&&r.permanentLoss<=3);
      return value+r.permanentLoss;
    },0);
}
module.exports=Object.freeze({...R.ceremony({id,level:7,casting:[1,'hour'],range:['point','touch',null],
  target:{kind:'self',range:0},material,copper:50000,consume:true,inspect,apply}),loss,
  command:(s,e)=>R.command(s,e,id),end:(s,e)=>R.end(s,e,id)});
