// PHB p. 269. Store only the approved sensory script, its listening
// footprint, and observer knowledge. Never spawn a real obstacle or item.
'use strict';
const {check,choice,subject,valid}=require('../../spell-rulings/host.cjs');
const {text}=require('../../spell-rulings/knowledge.cjs');
const {bindWorld,effect}=require('../../spell-rulings/routes.cjs');
const L=require('../../spell-rulings/lasting.cjs');
const H=require('../../spell-rulings/influence.cjs');
const {distance,key,graph}=require('../../spell-world/geometry.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {action}=require('../5/mislead.cjs');
const id='programmed-illusion',level=6;
const item=(id,minCopper)=>({id,minCopper,quantity:1,consume:false});
const material={alternatives:[[item('fleece',0),item('jade-dust',2500)]]};
function inspect(input){
  const {s,q,o,site}=input;
  check(!q.targets.length);
  bindWorld(input,{kind:'point',range:120,sight:false},o.at);
  const source=choice(site.programs,o.program),map=graph(site);
  const grant=s.casters[q.actor].grants.filter(g=>g.id===id&&g.provider===q.provider&&g.rank===q.rank&&g.mode===q.mode);
  check(grant.length===1&&Number.isSafeInteger(grant[0].dc)&&grant[0].dc>0&&
    source.approved===true&&source.actors.includes(q.actor)&&source.harmless===true&&
    valid(source.trigger)&&['visual','audible'].includes(source.medium)&&
    Number.isSafeInteger(source.seconds)&&source.seconds>=1&&source.seconds<=300&&
    Array.isArray(source.feet)&&source.feet.length===3&&source.feet.every(n=>Number.isFinite(n)&&n>0&&n<=30));
  const cells=source.cells.map(p=>map.position(p));
  check(cells.length&&cells.length<=216&&new Set(cells.map(key)).size===cells.length&&
    cells.some(p=>key(p)===key(o.at)));
  for(const [i,axis] of ['q','r','z'].entries()){
    const values=cells.map(p=>p[axis]??0);
    check(5*(Math.max(...values)-Math.min(...values))<source.feet[i]);
  }
  let prior=-1;
  const cues=source.cues.map(c=>{
    check(Number.isSafeInteger(c.at)&&c.at>prior&&c.at<source.seconds);
    prior=c.at;return {at:c.at,look:text(c.look),sound:c.sound===null?null:text(c.sound)};
  });
  check(cues[0]?.at===0);
  return {dc:grant[0].dc,place:o.place,cells,cues,trigger:source.trigger,medium:source.medium,
    duration:source.seconds};
}
const rule={id,level,casting:[[1,'action']],range:['point','feet',120],duration:['permanent',null,null],
  material,copper:2500,inspect,
  items(input,components){check(components.method==='bundle'&&!components.consume&&components.items.length===2)},
  apply(s,{q},facts,c){
    effect(s,c,'@'+facts.place+'/performance-'+c.instance,0,{...facts,until:null,started:null,aware:[]});
  }};
function image(s,e){
  const row=L.get(s,e,id);
  check(row.place===e.place&&s.places[row.place]?.authorized===true);
  return row;
}
function trigger(s,e){
  const row=image(s,e);
  check(e.kind==='trigger'&&e.occurred===s.clock&&e.observed===true&&e.match===row.trigger&&
    e.medium===row.medium&&Number.isSafeInteger(s.clock+row.duration+600)&&
    (row.started===null||s.clock>=row.started+row.duration+600));
  const origin=graph(s.places[e.place]).position(e.position);
  check(row.cells.some(p=>distance(p,origin)<=30));
  const out=structuredClone(s);out.revision++;
  out.effects[s.effects.indexOf(row)].started=s.clock;
  return out;
}
function cue(s,e,row){
  check(subject(s,e.actor).place===row.place);
  if(row.started===null||s.clock<row.started||s.clock>=row.started+row.duration)return null;
  return row.cues.findLast(c=>c.at<=s.clock-row.started);
}
function view(s,e){
  const row=image(s,e),frame=cue(s,e,row);
  if(!frame)return null;
  const result={},known=row.aware.includes(e.actor)||e.truesightApplies===true;
  if(e.permitted?.look===true){
    result.look=frame.look;if(known)result.transparent=true;
  }
  if(frame.sound&&e.permitted?.sound===true){
    result.sound=frame.sound;if(known)result.hollow=true;
  }
  return Object.keys(result).length?result:null;
}
function discern(s,e,draw){
  const row=image(s,e);
  check(cue(s,e,row)&&!row.aware.includes(e.actor)&&e.perceived===true);
  let out,passed=true;
  if(e.kind==='examine'){
    const u=subject(s,e.actor),rolls=[];
    check(Number.isSafeInteger(u.investigation));
    out=action(s,e);
    const result=abilityCheck(out,e.actor,{ability:'int',dc:row.dc,mod:u.investigation,
      guidance:e.guidance,fearInSight:e.fearInSight},H.die(draw,rolls));
    out.lastInvestigation={actor:e.actor,instance:e.instance,result,rolls};
    passed=result.passes;
  }else{
    check(e.kind==='contact'&&e.physical===true&&e.witnessed===true);
    out=structuredClone(s);out.revision++;
  }
  if(passed)out.effects[s.effects.indexOf(row)].aware.push(e.actor);
  return out;
}
module.exports=Object.freeze({id,level,rule,handler:lookup=>L.handler(id,lookup),trigger,view,discern,
  dispel:(s,e)=>L.dispel(s,e,id)});
