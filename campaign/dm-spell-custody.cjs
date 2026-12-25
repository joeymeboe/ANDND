'use strict';
// Synthetic private custody store. IDs never represent stacks or items
// simultaneously present in the seat inventory. Each article has one holder.
const {valid,check,sync,choice,subject}=require('./spell-rulings/host.cjs');
const {measured,empty}=require('./spell-world/relocation.cjs');
const {distance,key}=require('./spell-world/geometry.cjs');
const {traits}=require('./spell-engine/conditions.cjs');
function parcel(s,slot,actor){return choice(s.parcels[slot],actor)}
function start(s,e,slot){
  sync(s,e);
  const r=parcel(s,slot,e.caster);
  check(r.instance===e.instance&&e.reviewed===true&&!s.pending&&!s.interrupt&&
    !s.review&&!s.turn.prompt&&e.spell===r.spell&&Number.isSafeInteger(s.revision+1));
  const out=structuredClone(s);out.revision++;
  return {out,row:parcel(out,slot,e.caster)};
}
function action(s,e){
  check(s.turn.active===e.actor&&s.turn.actions>0&&traits(s,e.actor).canAct);
  s.turn.actions--;
}
function vacant(s,owner,position,place,range){
  const u=subject(s,owner);
  check(Object.values(s.units).every(t=>t.place!==place||(t.width??1)===1));
  check(u.place===place&&distance(measured(s,place,u.position),measured(s,place,position))<=range&&
    empty(s,place,position)&&!Object.values(s.parcels.vaults).some(t=>t.place===place&&
      t.phase==='ground'&&key(t.at)===key(position)));
}
function store(s){
  const p=s.parcels;
  check(p?.reviewed===true&&p.items&&p.vaults&&p.dispatches);
  const reserved=Object.values(s.casters).flatMap(v=>v.components?.items.map(t=>t.id)??[]);
  for(const [id,t] of Object.entries(p.items))check(valid(id)&&t.id===id&&t.nonliving===true&&
    !reserved.includes(id)&&!s.spellItems?.some(r=>r.instance===id)&&valid(t.holder)&&
    Array.isArray(t.size)&&t.size.length===3&&t.size.every(x=>Number.isSafeInteger(x)&&x>0));
  return p;
}
function pack(s,actor,manifest,bounds,previous=[]){
  const p=store(s);
  check(Array.isArray(manifest)&&manifest.length<=128&&
    new Set([...previous,...manifest].map(x=>x.id)).size===previous.length+manifest.length);
  const boxes=[];
  for(const line of [...previous,...manifest]){
    const v=choice(p.items,line.id);
    check(v.holder===(previous.includes(line)?'sealed':actor)&&
      Array.isArray(line.offset)&&line.offset.length===3&&line.offset.every((x,i)=>
        Number.isSafeInteger(x)&&x>=0&&x+v.size[i]<=bounds[i]));
    const lo=line.offset,hi=lo.map((x,i)=>x+v.size[i]);
    for(const b of boxes)check(lo.some((x,i)=>x>=b.hi[i]||hi[i]<=b.lo[i]));
    boxes.push({lo,hi});
  }
  return structuredClone(manifest);
}
function transfer(s,r,id,holder,position){
  const v=choice(s.parcels.items,id);
  check(v.holder==='sealed'&&v.instance===r.instance&&v.caster===r.caster&&r.cargo.some(x=>x.id===id));
  v.holder=holder;delete v.instance;delete v.caster;
  if(position){v.position=structuredClone(position);v.place=r.place}
  r.cargo=r.cargo.filter(x=>x.id!==id);
}
function load(s,r,manifest){
  for(const line of manifest){
    const v=choice(s.parcels.items,line.id);
    check(v.holder===r.caster);
    Object.assign(v,{holder:'sealed',instance:r.instance,caster:r.caster});
    delete v.position;delete v.place;
    r.cargo.push(structuredClone(line));
  }
}
module.exports={parcel,start,action,vacant,store,pack,transfer,load};
