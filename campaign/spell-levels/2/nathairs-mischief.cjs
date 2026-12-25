'use strict';
// FTD 20. One cube, one roll per caster turn. A new surge replaces
// the last surge's conditions even on creatures now outside the cube.
const {agent,unit,frame,check,integer,coords,key,distance,World,Conditions}=require('../../dm-spell-agents.cjs');
const {reviewed}=require('../../spell-rulings/influence.cjs');
const Circle=require('../5/circle-of-power.cjs');
const Focus=require('../../spell-focus.cjs');
const Links=require('../../spell-engine/links.cjs');
const {ledger}=require('../shared/bonus.cjs');
const id='nathairs-mischief',level=2;
const directions=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
function spec(row){
  check(row.id===id&&row.level===level&&row.source==='ftd'&&row.components.join('')==='SM'&&
    row.range.join('/')==='point/feet/60'&&row.duration[0].join('/')==='timed/minute/1'&&
    row.casting[0].join('/')==='1/action'&&row.saves.join('/')==='dexterity/wisdom'&&
    row.tags.includes('concentration')&&!row.costCp&&!row.consumes);
  return {local:true,target:{kind:'local'},focus:true,seconds:60,
    component:{verbal:false,somatic:true,material:{id:'apple-pie-crust'}}};
}
function cube(s,scene,place,center){
  // Match the measured board's lower-right tie for an even-width cube.
  const cells=scene.cells.filter(p=>{
    const delta=[p.q-center.q,p.r-center.r,(p.z??0)-center.z];
    if(!delta.every(n=>n>=-2&&n<2))return false;
    const ray=scene.ray(center,p);check(typeof ray?.clear==='boolean');return ray.clear;
  }).map(coords);
  check(cells.some(p=>key(p)===key(center)));
  const victims=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==place||u.kind==='object'||u.dead)continue;
    unit(s,scene,place,k);
    check((u.width??1)===1);
    if(!cells.some(p=>key(u.position)===key(p)))continue;
    const ray=scene.ray(center,u.position,k);
    check(ray?.clear&&[0,2,5].includes(ray.cover)&&integer(u.saves?.dex)&&integer(u.saves?.wis));
    victims.push({id:k,cover:ray.cover});
  }
  return {center,cells,victims};
}
function measure(s,q,scene,a){
  check(!q.targets.length&&a.volumeReviewed===true&&!Conditions.traits(s,q.actor).blinded&&
    !s.effects.some(r=>r.spell===id&&r.anchor&&r.place===a.place&&r.caster!==q.actor&&Conditions.inTime(s,r)));
  const {point}=World.bind(scene,q.actor,{kind:'point',range:60,sight:true},[],a.center);
  return cube(s,scene,a.place,point);
}
function surge(s,scene,r,{center,cells,victims},die){
  const roll=die(4);
  r.turn=s.turnNo;
  r.surface={place:r.place,center,cells,roll};
  if(roll===4)return [];
  const condition=[null,'charmed','blinded','incapacitated'][roll],dex=roll===2;
  const events=victims.map(({id,cover})=>({id,...Circle.save(s,scene,id,{key:dex?'dex':'wis',dc:r.dc,
    cover:dex?cover:0,magical:true,half:false,causes:[condition]},die)}));
  const release=[];
  for(const e of events){
    if(e.save.passes||Conditions.immunities(s,e.id).has(condition))continue;
    const conditionId=id+'-'+r.instance+'-'+r.turn+'-'+e.id;
    const link={spell:id,instance:r.instance,rank:r.rank,caster:r.caster,target:e.id,condition,conditionId,
      start:s.clock,until:r.until,concentration:true};
    if(roll===3){
      const [q,y]=directions[die(8)-1];
      link.direction={q,r:y};release.push(e.id);
    }
    s.effects.push(link);
    check(Conditions.unique(s,e.id,conditionId));e.conditionId=conditionId;
  }
  for(const k of release)Focus.release(s,k);
  return events;
}
function apply(s,scene,r,data,die){
  r.anchor=true;s.effects.push(r);
  return surge(s,scene,r,data,die);
}
function start(s,e,scene,draw){
  reviewed(s,e);
  const r=s.effects.find(t=>t.spell===id&&t.anchor&&t.caster===e.actor&&t.instance===e.instance);
  check(r&&Conditions.inTime(s,r)&&!r.suppressed&&Focus.current(s,e.actor)?.instance===e.instance&&
    e.kind==='start'&&s.turn.active===e.actor&&integer(e.turn)&&e.turn===s.turnNo&&e.turn>r.turn&&
    e.volumeReviewed===true&&e.contactFree===true&&!s.focusSave&&e.place===r.place&&
    key(e.from)===key(r.surface.center));
  const map=frame(s,scene,r.place),center=coords(map.position(e.center));
  check(distance(r.surface.center,center)<=10&&scene.ray(r.surface.center,center)?.clear===true);
  const data=cube(s,scene,r.place,center),n=structuredClone(s),{die,rolls}=ledger(draw);
  n.effects=n.effects.filter(t=>t.spell!==id||t.instance!==r.instance||t.anchor);
  const link=n.effects.find(t=>t.spell===id&&t.instance===r.instance&&t.anchor);
  const events=surge(n,scene,link,data,die);
  n.lastMischief={instance:r.instance,turn:e.turn,rolls,events};
  n.revision++;
  return Links.reconcile(s,n);
}
function difficult(s,place,point){
  return s.effects.some(r=>r.spell===id&&r.anchor&&r.place===place&&!r.suppressed&&Conditions.inTime(s,r)&&
    r.surface.roll===4&&r.surface.cells.some(p=>key(p)===key(point)));
}
// The movement host resolves the actual distance, hazards and interrupts.
function obligation(s,k){
  const link=s.effects.find(t=>t.spell===id&&t.target===k&&t.direction&&!t.suppressed&&Conditions.inTime(s,t)&&
    Conditions.list(s,k).some(c=>c.id===t.conditionId));
  return link?{instance:link.instance,direction:{...link.direction},allMovement:true}:null;
}
// Use the paid agent continuation, with this spell's nonverbal components.
module.exports=Object.freeze({...agent({id,level,range:60,measure,apply}),spec,start,difficult,obligation,
  step:require('../../spell-engine/fields.cjs').step});
