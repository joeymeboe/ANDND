'use strict';
// PHB 2014 p. 277. Communication never makes a plant creature obedient.
// Only a separately reviewed, witnessed fact can enter a character's memory.
const {check,subject,choice,sync}=require('../../spell-rulings/host.cjs');
const {remember}=require('../../spell-rulings/knowledge.cjs');
const {handler,bindWorld,effect,active,follow}=require('../../spell-rulings/routes.cjs');
const {distance,key,graph}=require('../../spell-world/geometry.cjs');
const {patch}=require('./plant-growth.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Path=require('../../spell-world/path.cjs');
const id='speak-with-plants',seconds=600;
function inspect(input){
  const result=bindWorld(input,{kind:'self',range:0});
  return {origin:result.positions[0]};
}
function apply(next,input,facts,c){
  effect(next,c,c.actor,seconds,{vegetation:[]});
}
function accessible(s,e,p){
  const u=subject(s,e.actor);
  check(e.clear===true&&e.place===u.place&&distance(u.position,p)<=30);
}
function converse(s,e){
  follow(s,e,id);
  const plant=subject(s,e.plant);
  check(plant.type==='plant'&&plant.place===e.place&&!plant.dead&&e.heard===true);
  accessible(s,e,plant.position);
  return true;
}
function instruct(s,e){
  follow(s,e,id);
  const next=structuredClone(s),link=active(next,e.actor,id);
  const v=patch(s.places[e.place],e.plant);
  accessible(s,e,v.at);
  if(e.kind==='ask'){
    const fact=choice(s.plantFacts,e.fact);
    check(fact.reviewed===true&&fact.plant===e.plant&&fact.place===e.place&&
      fact.witnessed===true&&e.heard===true&&fact.recipients.includes(e.actor)&&
      Number.isSafeInteger(fact.time)&&fact.time>=s.clock-86400&&fact.time<=s.clock);
    accessible(s,e,fact.at);
    remember(next,e.actor,fact.words);
  }else if(e.kind==='release'){
    const u=subject(s,e.target);
    check(u.place===e.place&&key(v.at)===key(u.position));
    const matches=next.effects.filter(x=>x.target===e.target&&x.spell==='entangle'&&
      x.instance===e.source&&x.caster===e.originator&&!x.suppressed&&Conditions.inTime(s,x)&&
      x.condition==='restrained'&&x.plant===e.plant&&Conditions.unique(s,e.target,x.conditionId));
    check(matches.length===1);
    // Keep the source, its terrain and any unrelated restraint.
    delete matches[0].condition;delete matches[0].conditionId;
  }else{
    check(!v.overgrown&&typeof v.difficult==='boolean'&&
      (e.kind==='clear'&&v.difficult&&v.cause==='plants'||e.kind==='hinder'&&!v.difficult));
    check(!link.vegetation.some(x=>x.place===e.place&&x.plant===e.plant));
    link.vegetation.push({plant:e.plant,place:e.place,difficult:e.kind==='hinder'});
  }
  next.revision++;
  return next;
}
// Only the plant contribution changes. Other terrain, walls and ordinary
// movement/contact checks still belong to their respective readers.
function cross(s,e){
  sync(s,e);
  const site=s.places[e.place],u=subject(s,e.actor),v=patch(site,e.plant);
  check(e.reviewed===true&&u.place===e.place&&key(v.at)===key(e.to)&&typeof v.difficult==='boolean'&&
    !v.overgrown&&graph(site).edge(u.position,e.to)?.feet===5);
  const set=s.effects.filter(x=>x.spell===id&&!x.suppressed&&Conditions.inTime(s,x))
    .flatMap(x=>x.vegetation).filter(x=>x.plant===e.plant&&x.place===e.place);
  const difficult=set.at(-1)?.difficult??v.difficult;
  const links=site.links.map(l=>key(l.from)===key(u.position)&&key(l.to)===key(e.to)?
    {...l,feet:difficult?10:5}:l);
  return Path.run(s,{cells:site.cells,links},{kind:'walk',subject:e.actor,revision:s.revision,path:[e.to]});
}
const def={id,level:3,seconds,casting:[[1,'action']],range:['radius','feet',30],
  duration:['timed','minute',10],inspect,apply};
module.exports=Object.freeze({id,level:3,handler:lookup=>handler(def,lookup),instruct,converse,cross});
