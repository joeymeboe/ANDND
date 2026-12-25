// PHB 2014 p. 255. Host-restricted stationary, measured hemispheres.
// Whole-volume occupancy is checked privately at completion, never as a hint.
'use strict';
const {check,begin,choice,subject,sync}=require('../../spell-rulings/host.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const id='leomunds-tiny-hut',level=3;
function inside(h,p){return h.cells.some(x=>key(x)===key(p))}
function apply(s,e,room){
  const next=begin(s,e,id,level,0,0),u=subject(s,e.actor);
  check(room.revision===s.revision&&room.stamp===s.sceneStamp&&room.actor===e.actor&&room.place===u.place&&
    room.static===true&&room.complete===true&&room.colorChoices.includes(e.option)&&room.flatFloor===true);
  const cells=room.cells.filter(p=>(p.z??0)>=(u.position.z??0)&&distance(u.position,p)<=10);
  check(cells.length&&new Set(cells.map(key)).size===cells.length&&inside({cells},u.position));
  const guests=[],items=[];
  for(const [k,v] of Object.entries(s.units)){
    if(v.place!==u.place)continue;
    check((v.width??1)===1||Array.isArray(v.occupiedCells));
    if(!(v.occupiedCells??[v.position]).some(p=>inside({cells},p)))continue;
    if(v.kind==='object')items.push(k);
    else{
      check(typeof v.largerThanMedium==='boolean');
      if(v.largerThanMedium)return next;
      guests.push(k);
    }
  }
  if(guests.length>9)return next;
  (next.shelters??={})[e.instance]={actor:e.actor,place:u.place,cells:structuredClone(cells),guests,items,
    light:'dark',color:e.option,until:s.clock+28800};
  return next;
}
function active(s,h){
  const caster=subject(s,h.actor);
  return s.clock<h.until&&caster.place===h.place&&inside(h,caster.position);
}
function permits(s,place,from,to,kind,who){
  check(['creature','object','magic','vision'].includes(kind));
  for(const h of Object.values(s.shelters??{})){
    if(h.place!==place||!active(s,h)||inside(h,from)===inside(h,to))continue;
    if(kind==='magic'||kind==='vision'&&!inside(h,from))return false;
    if(kind==='object'&&!h.items.includes(who)||kind==='creature'&&!h.guests.includes(who))return false;
  }
  return true;
}
// Must run at every individual crossing, not just the end of a path.
function reconcile(s){
  const next=structuredClone(s);
  for(const [k,h] of Object.entries(next.shelters??{}))if(!active(next,h))delete next.shelters[k];
  return next;
}
function light(s,e){
  sync(s,e);
  const next=structuredClone(s),h=choice(next.shelters,e.instance);
  check(h.actor===e.actor&&active(s,h)&&['dark','dim'].includes(e.light));
  h.light=e.light;next.revision++;return next;
}
module.exports={id,level,apply,permits,reconcile,light};
