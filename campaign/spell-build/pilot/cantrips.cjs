'use strict';
// PHB 2014 pp. 211, 266, 272, 285. XGE pp. 156, 168, 169, 171.
// Shared save cantrips. Extra facts are obtained from the current reviewed
// offer, never from a phone selection, a hidden label or a draft record.
const {cantrip}=require('../../spell-engine/cantrips.cjs');
const {check}=require('../../spell-rulings/host.cjs');
const {localSenses}=require('../../spell-rulings/knowledge.cjs');
const {measured,victims}=require('../../spell-rulings/bursts.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {has}=require('../../spell-world/surfaces.cjs');
const {inside}=require('../../spell-levels/2/silence.cjs');
const Saves=require('../../spell-engine/saves.cjs');

function row(id,feet,components,ability,type,sides,extra={}){
  return Object.freeze({id,level:0,template:'save-cantrip',range:Object.freeze(['point','feet',feet]),
    components,ability,type,sides,...extra});
}
const definitions=Object.freeze([
  row('acid-splash',60,'VS','dex','acid',6,{pair:true}),
  row('frostbite',60,'VS','con','cold',6,{penalty:'weapon'}),
  row('poison-spray',10,'VS','con','poison',12),
  row('sacred-flame',60,'VS','dex','radiant',8,{ignoreCover:true}),
  row('thunderclap',5,'S','con','thunder',6,{burst:true,audible:100}),
  row('toll-the-dead',60,'VS','wis','necrotic',8,{woundedSides:12}),
  row('vicious-mockery',60,'V','wis','psychic',4,{auditory:true,penalty:'attack'}),
  row('word-of-radiance',5,'VM','con','radiant',6,{subset:true,material:Object.freeze({id:'symbol',minCopper:0})})
]);
function burst(d,s,q,scene,a){
  const origin=measured(s,q,scene,a),site=s.places[a.place];
  const cells=scene.cells.filter(p=>distance(p,origin)<=d.range[2]);
  const quiet=k=>inside(s,k)||site.cells.some(p=>p.silence===true&&key(p)===key(s.units[k].position));
  const sound=!quiet(q.actor);
  const units=Object.fromEntries(Object.entries(s.units).filter(([k,u])=>k!==q.actor&&
    u.place===a.place&&!u.dead&&u.kind!=='object'&&has(cells,u.position)&&!quiet(k)));
  const rows=sound?victims({...s,units},scene,a,origin,cells,d.ability):[];
  return {ids:rows.map(r=>r.id),cover:rows.map(r=>r.cover),
    positions:[origin,...rows.map(r=>s.units[r.id].position)],sound};
}
function select(d,s,q,scene,a){
  if(d.burst)return burst(d,s,q,scene,a);
  const max=d.subset?scene.entities.length:d.pair?2:1;
  const {positions,result}=bind(scene,q.actor,{kind:'creature',sight:true,range:d.range[2],max},q.targets);
  const {ids,cover}=result,target=ids[0],u=s.units[target];
  check(!localSenses(s,q.actor).blinded&&[q.actor,...ids].every((k,i)=>
    !s.units[k].dead&&s.units[k].kind!=='object'&&key(s.units[k].position)===key(positions[i])));
  if(d.pair&&ids.length===2)check(distance(positions[1],positions[2])<=5);
  const pick={ids,cover:d.ignoreCover?[0]:cover,positions};
  if(d.woundedSides)pick.wounded=u.hp<u.maxHp;
  if(d.auditory){
    check(typeof a.hears==='boolean');
    if(!a.hears||localSenses(s,target).deafened||inside(s,target)||inside(s,q.actor))
      return {ids:[],cover:[],positions};
  }
  if(d.penalty){
    check(Number.isSafeInteger(s.turnNo)&&s.turnNo>=0&&Number.isSafeInteger(a.nextTargetTurn)&&a.nextTargetTurn>s.turnNo);
    pick.through=a.nextTargetTurn;
  }
  return pick;
}
function apply(d,s,c,pick,effect,draw,scene){
  const events=pick.ids.length?Saves.apply(s,s.last.choice,effect,pick,draw,scene):[];
  if(d.burst&&pick.sound){
    // A private sound event only. The scene still determines witnesses.
    s.last.noise={origin:pick.positions[0],place:s.units[c.actor].place,feet:d.audible};
  }
  for(const e of events){
    if(!d.penalty||e.save.passes||s.units[e.id].dead)continue;
    s.effects.push({spell:d.id,caster:c.actor,target:e.id,instance:c.instance,rank:0,
      concentration:false,start:s.clock,until:null,through:pick.through});
  }
  return events;
}
function build(d,lookup){
  check(definitions.includes(d));
  return cantrip({...d,onEmpty:!!d.burst,sides:p=>p.wounded?d.woundedSides:d.sides,
    select:(...args)=>select(d,...args),apply:(...args)=>apply(d,...args)}).handler(lookup);
}
module.exports={definitions,build};
