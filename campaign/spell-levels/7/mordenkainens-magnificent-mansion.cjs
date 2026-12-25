// PHB 2014 p. 261. A private measured pocket with one two-way opening.
// Its temporary floor is never inserted into the campaign destinations.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,subject,valid}=require('../../spell-rulings/host.cjs');
const {distance,graph,key}=require('../../spell-world/geometry.cjs');
const {location,nearest,placeAll,empty}=require('../../spell-world/relocation.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const {clear}=require('../../spell-world/transition.cjs');
const Path=require('../../spell-world/path.cjs');
const Stride=require('../../spell-world/stride.cjs');
const W=require('../../spell-world/wards.cjs');
const Gate=require('../4/gate-seal.cjs');
const Sanctum=require('../4/mordenkainens-private-sanctum.cjs');
const Forbiddance=require('../6/forbiddance.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const id='mordenkainens-magnificent-mansion',level=7,n=Number.isSafeInteger;
const has=(list,p)=>list.some(x=>key(x)===key(p));
const face=(at,place)=>({position:at,place});
const material={alternatives:[['ivory-portal','polished-marble','silver-spoon'].map(t=>W.item(t,500))]};
function opening(site,gate){
  const g=graph(site);
  check(gate.reviewed===true&&gate.clear===true&&gate.width===5&&gate.height===10&&
    Array.isArray(gate.approaches)&&gate.approaches.length);
  const base=g.position(gate.position),head=g.position({...base,z:(base.z??0)+1});
  const approaches=gate.approaches.map(p=>g.position(p));
  check(new Set(approaches.map(key)).size===approaches.length&&approaches.every(p=>
    (p.z??0)===(base.z??0)&&g.edge(p,base)?.walk&&g.edge(base,p)?.walk));
  return {position:{...base},head:{...head},approaches:structuredClone(approaches)};
}
function floor(plan){
  const {cubes,cells,links,foyer,style,staff,attire,goods}=plan;
  check(plan.authorized===true&&plan.complete===true&&[style,staff,attire].every(valid)&&
    Array.isArray(cubes)&&cubes.length>=1&&cubes.length<=50&&Array.isArray(cells)&&cells.length<=8*cubes.length&&
    cubes.every(p=>[p.q,p.r,p.z].every(n))&&new Set(cubes.map(key)).size===cubes.length);
  // Layout addresses are ten-foot cubes. Movement addresses are five-foot
  // cells relative to that same local origin, including the portal head.
  const keys=new Set(cubes.map(key));
  for(const p of cells)check(keys.has(key({q:Math.floor(p.q/2),r:Math.floor(p.r/2),z:Math.floor((p.z??0)/2)})));
  const site={authorized:true,plane:'extradimensional',cells,links},map=graph(site);
  const inside=opening(site,foyer);
  const items=goods.map(v=>{
    check(valid(v.id)&&v.created===true);
    return {id:v.id,position:map.position(v.at),carrier:null};
  });
  check(new Set(items.map(x=>x.id)).size===items.length);
  return {site,inside,style,staff,attire,items};
}
function identity(s,k){
  const u=subject(s,k);
  check((u.kind??'creature')==='creature'&&n(u.instance)&&u.instance>0);
  return {id:k,instance:u.instance};
}
function invited(s,row,k){
  const a=identity(s,k);
  return row.guests.some(x=>x.id===k&&x.instance===a.instance);
}
function clearOpening(s,place,door,except){
  const overlaps=cells=>has(cells,door.position)||has(cells,door.head);
  check(!Object.values(s.wards??{}).some(x=>x!==except&&x.spell===id&&x.place===place&&
      overlaps([x.outer.position,x.outer.head]))&&
    !Object.values(s.portals??{}).some(p=>p.open&&p.place===place&&overlaps(p.cells))&&
    !s.effects.some(x=>x.spell==='arcane-gate'&&x.surface?.place===place&&Conditions.inTime(s,x)&&
      x.surface.rings.some(r=>overlaps(r.cells))));
}
function inspect(s,a,f){
  const outer=opening(f.site,a.entrance);
  f.aim(outer.position,300);f.aim(outer.head,300);
  check(a.surveyed===true&&a.portalsComplete===true&&a.designated===true&&Array.isArray(a.guests)&&
    f.site.landingComplete===true&&Array.isArray(f.site.landingOrder)&&f.site.landingOrder.length>0&&
    !f.site.temporary&&!s.stride&&n(s.clock+W.day));
  clearOpening(s,f.place,outer);
  const owner=identity(s,a.actor);
  check(a.casterInstance===owner.instance);
  const guests=[owner,...a.guests.map(person=>{
    const current=identity(s,person.id);
    check(equal(person,current));return current;
  })];
  check(new Set(guests.map(g=>g.id)).size===guests.length);
  return {outer,guests,...floor(a.layout)};
}
// Only the current transaction can see this destination. No public place,
// exit, unrestricted teleport target or new permanent map is registered.
function withFloor(s,row){
  check(!Object.hasOwn(s.places,row.pocket));
  return {...s,places:{...s.places,[row.pocket]:row.site}};
}
function veto(s,row){
  const x=withFloor(s,row);
  return Gate.blocks(x,{kind:'portal',from:face(row.outer.position,row.place),to:face(row.inside.position,row.pocket),
    portal:face(row.outer.head,row.place)})||Gate.sealed(x,face(row.inside.head,row.pocket));
}
function apply(s,row,facts,draw,items){
  check(items.length===3&&new Set(items).size===3);
  W.install(s,row,{...facts,pocket:'dwelling-'+row.instance,open:true,meals:[],tasks:[]});
  // An undisclosed ward may close a paid opening. Never expose it in
  // preview or refund the cast when the entrance cannot be opened.
  if(veto(s,row))row.open=false;
}
const rule=W.rule({id,level,range:300,minutes:1,cost:1500,material,inspect,apply});
function handler(lookup){
  const h=rule.handler(lookup);
  return Object.freeze({...h,spec(row){
    check(row.page===261&&!row.consumes&&equal(row.range,['point','feet',300])&&
      equal(row.duration,[['timed','hour',24]]));
    return h.spec(row);
  },bind(s,q,scene,plan,grant,debit){
    check(plan.method==='bundle'&&!plan.consume&&plan.items.length===3&&q.mode==='slot');
    return h.bind(s,q,scene,plan,grant,debit);
  }});
}
function read(s,e){
  clear(s,0);
  const row=W.get(s,e,id);
  check(e.caster===row.caster&&row.pocket==='dwelling-'+row.instance);
  return row;
}
// Fold into the host's same revision after Gate Seal changes. Lifting the
// seal never reopens a door on behalf of the caster.
function reconcile(s){
  const next=structuredClone(s);
  for(const row of Object.values(next.wards??{})){
    if(row.spell===id&&row.open&&W.live(next,row)&&veto(next,row))row.open=false;
  }
  return next;
}
function side(row,who){
  if(who.place===row.place)return {here:row.outer,there:row.inside,place:row.pocket,enter:true};
  check(who.place===row.pocket);
  return {here:row.inside,there:row.outer,place:row.place,enter:false};
}
function view(s,e){
  const row=read(s,e),u=subject(s,e.actor);
  if(u.place!==row.place&&u.place!==row.pocket)return null;
  if(u.place===row.pocket){
    check(invited(s,row,e.actor));
    return {warm:true,fresh:true,style:row.style,staff:row.staff,attire:row.attire,servants:100,
      courses:9,mealCapacity:100,open:row.open&&!veto(s,row)};
  }
  if(!row.open||e.visible!==true||veto(s,row))return null;
  return {shimmer:true,width:5,height:10};
}
function toggle(s,e){
  const row=read(s,e),k=e.actor,u=subject(s,k),{here}=side(row,u);
  check(k===row.caster&&invited(s,row,k)&&Conditions.traits(s,k).canAct&&
    typeof e.open==='boolean'&&e.open!==row.open&&e.permitted===true&&(!e.open||!veto(s,row)));
  const map=graph(location(withFloor(s,row),u.place));
  check(distance(map.position(u.position),here.position)<=30);
  if(e.open)clearOpening(s,row.place,row.outer,row);
  const next=structuredClone(s);next.wards[W.ref(row.instance)].open=e.open;next.revision++;return next;
}
function uncontested(s,row){
  const here=x=>x.place===row.pocket||x.place===row.place;
  check(!Object.values(s.shelters??{}).some(here)&&
    !s.effects.some(x=>x.surface&&here(x.surface)&&Conditions.inTime(s,x))&&
    !Object.values(s.areas??{}).some(x=>!x.place||here(x))&&
    !Object.values(s.wards??{}).some(x=>x.spell==='magic-circle'&&here(x)&&W.live(s,x)));
}
function planeClear(s,from,to,kind){
  return !Gate.blocks(s,{kind,from,to})&&!Sanctum.blocks(s,from.place,'planes',from.position)&&
    !Sanctum.blocks(s,to.place,'planes',to.position)&&Forbiddance.permits(s,to.place,to.position,kind);
}
function mover(s,e,row){
  const k=e.actor,u=subject(s,k);
  uncontested(s,row);
  check(e.permitted===true&&s.turn.active===k&&invited(s,row,k)&&Conditions.traits(s,k).canMove&&
    (u.width??1)===1&&u.occupies!==false&&n(u.remaining)&&!u.dead&&u.hp>0&&
    (!s.stride||s.stride.subject===k)&&!Object.values(s.units).some(v=>
      v.carriedBy===k||v.wornBy===k||v.heldBy===k));
  return u;
}
function cross(s,e){
  const row=read(s,e),u=mover(s,e,row),{here,there,place,enter}=side(row,u);
  check(e.kind===(enter?'enter':'return')&&e.fits===true&&e.landingReviewed===true&&
    row.open&&!veto(s,row)&&has(here.approaches,u.position)&&has(there.approaches,e.landing));
  clearOpening(s,row.place,row.outer,row);
  const projected=withFloor(s,row);
  const edge=graph(restricted(projected,u.place)).edge(u.position,here.position);
  check(edge?.walk&&u.remaining>=edge.feet&&graph(restricted(projected,place)).edge(there.position,e.landing)?.walk&&
    [here.position,here.head].every(p=>empty(projected,u.place,p))&&
    [there.position,there.head].every(p=>empty(projected,place,p))&&
    planeClear(projected,u,face(e.landing,place),'portal')&&
    planeClear(projected,face(here.position,u.place),face(there.position,place),'portal'));
  const staged=s.stride?Stride.leg(projected,restricted(projected,u.place),s.revision,here.position).world:projected;
  const next=placeAll(staged,place,[{id:e.actor,position:e.landing}]);
  if(!s.stride){
    next.units[e.actor].remaining-=edge.feet;
    next.revision++;
  }
  if(!enter){
    const r=next.wards[W.ref(row.instance)];
    r.items=r.items.filter(x=>x.carrier!==e.actor);
  }
  const result=s.stride?Stride.refresh(next):next;
  delete result.places[row.pocket];
  return result;
}
function step(s,e){
  const row=read(s,e),u=mover(s,e,row);
  check(u.place===row.pocket&&e.kind==='walk'&&key(e.to)!==key(row.inside.position));
  const {world,events}=s.stride?Stride.leg(s,row.site,s.revision,e.to):
    Path.run(s,row.site,{kind:'walk',subject:e.actor,path:[e.to],revision:s.revision});
  check(!events.length);
  return world;
}
// Adjudicated domestic completions only. Staff have no combat unit,
// initiative, travel permission or ability to create external inventory.
function service(s,e){
  const row=read(s,e),k=e.actor,u=subject(s,k);
  check(k===row.caster&&invited(s,row,k)&&u.place===row.pocket&&Conditions.traits(s,k).canAct&&
    n(e.servant)&&e.servant>=1&&e.servant<=100&&e.completed===true&&e.harmless===true&&
    e.place===row.pocket&&valid(e.task)&&!row.tasks.includes(e.task)&&
    ['clean','mend','fold','serve'].includes(e.kind));
  const next=structuredClone(s),r=next.wards[W.ref(row.instance)];
  if(e.kind==='serve'){
    const guest=subject(s,e.guest);
    check(guest.place===row.pocket&&invited(s,row,e.guest)&&guest.hp>0&&!guest.dead);
    let meal=r.meals.find(x=>x.id===e.guest);
    if(!meal){
      check(r.meals.length<100);
      meal={id:e.guest,courses:0};r.meals.push(meal);
    }
    check(meal.courses<9&&meal.courses+1===e.course);
    meal.courses++;
  }
  r.tasks.push(e.task);next.revision++;return next;
}
function take(s,e){
  const row=read(s,e),u=subject(s,e.actor);
  const item=row.items.find(x=>x.id===e.item);
  check(u.place===row.pocket&&invited(s,row,e.actor)&&Conditions.traits(s,e.actor).canAct&&
    item&&item.carrier===null&&e.accessible===true&&distance(u.position,item.position)<=5);
  const next=structuredClone(s);
  next.wards[W.ref(row.instance)].items.find(x=>x.id===e.item).carrier=e.actor;
  next.revision++;return next;
}
function end(s,e){
  clear(s,0);
  const expired=e.kind==='expire';
  const row=W.get(s,e,id,expired);
  check(e.caster===row.caster&&(expired||e.kind==='dispel'&&e.authorized===true&&e.succeeded===true)&&
    e.safe===true&&!s.stride);
  const occupants=Object.keys(s.units).filter(k=>s.units[k].place===row.pocket);
  check(Array.isArray(e.order)&&e.order.length===occupants.length&&occupants.every(k=>e.order.includes(k)));
  // Ties in simultaneous arrivals require a reviewed complete landing
  // order. An active seal conflicting with expulsion needs a ruling.
  let next=structuredClone(s);
  if(occupants.length){
    uncontested(s,row);
    check(!veto(s,row));
    for(const k of occupants){
      const u=s.units[k];
      check(u.kind!=='object'&&(u.width??1)===1&&u.occupies!==false&&!u.dead&&invited(s,row,k));
    }
    next=nearest(s,row.place,row.outer.position,e.order);
    const projected=withFloor(s,row);
    for(const k of occupants)check(planeClear(projected,s.units[k],next.units[k],'planar'));
  }
  delete next.wards[W.ref(row.instance)];
  next.revision++;return next;
}
module.exports=Object.freeze({id,level,handler,spec:row=>handler(()=>({})).spec(row),
  reconcile,view,toggle,cross,step,service,take,end});
