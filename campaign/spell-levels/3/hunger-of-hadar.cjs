// PHB 2014 p. 251. The cold start is unconditional. Acid is a separate
// end-of-turn Dexterity save. Full immersion is required for blindness.
'use strict';
const Z=require('../../spell-world/zones.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const saves=require('../../spell-engine/saves.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const id='hunger-of-hadar';
function start(s,e,draw){
  const {world}=Z.boundary(s,e,id,'start'),event={id:e.actor};
  damage(world,event,{type:'cold',...dice(draw,6,2)},{},draw);
  return {world,events:[event]};
}
function end(s,e,draw){
  const {world,link}=Z.boundary(s,e,id,'end');
  const q={id,actor:link.caster,rank:link.rank},result={ids:[e.actor],cover:[0]};
  const effect={dc:link.dc,save:{ability:'dex',half:false},damage:{count:2,sides:6,type:'acid'}};
  saves.validate(world,q,effect,result);
  return {world,events:saves.apply(world,q,effect,result,draw)};
}
// Sound distance originates at the approved source, after the host checks
// obstructions, hearing, silence and disclosure to this particular observer.
function audible(s,e){
  S.source(s,e,id);
  check(typeof e.hears==='boolean'&&Number.isFinite(e.feet)&&e.feet>=0);
  return e.hears&&e.feet<=30;
}
module.exports={...Z.rule({id,range:150,material:'pickled-tentacle',save:true,inspect:Z.area,
  create(s,link,data){Object.assign(link.surface,data)}}),start,end,audible};
