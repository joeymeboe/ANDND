// PHB 2014 p. 263. The instantaneous cast and the later held object have
// separate clocks. Neither the object nor the resulting ice requires focus.
'use strict';
const {check,sync,subject,choice}=require('../../spell-rulings/host.cjs');
const {graph,key,distance}=require('../../spell-world/geometry.cjs');
const {location}=require('../../spell-world/relocation.cjs');
const {abilityCheck}=require('../../spell-support.cjs');
const {traits}=require('../../spell-engine/conditions.cjs');
const R=require('../../spell-world/recurring.cjs');
const S=require('../../spell-world/surfaces.cjs');
const id='otilukes-freezing-sphere';
const tag=instance=>'globe-'+instance;
const wet=medium=>['water','mostly-water'].includes(medium);
function impact(s,scene,place,center,offer){
  const map=R.frame(s,scene,place),site=location(s,place);
  map.position(S.point(center));
  const medium=site.medium?.[key(center)];
  check(['water','mostly-water','other','air','land'].includes(medium));
  const targets=R.sphere(s,scene,place,center,60);
  if(!wet(medium)){check(offer.corner===undefined);return {targets}}
  // The measured square must belong to one reviewed body of water. Never
  // freeze a water-based creature as though it were terrain.
  check(offer.contiguous===true);
  const corner=S.point(offer.corner),cells=[];
  for(let q=0;q<6;q++)for(let r=0;r<6;r++){
    const p=S.offset(corner,q,r);map.position(p);
    check(wet(site.medium[key(p)]));
    cells.push(p);
  }
  check(S.has(cells,center)&&!Object.values(s.surfaceIce??{}).some(t=>t.place===place&&
    t.until>s.clock&&t.cells.some(p=>S.has(cells,p))));
  const trapped=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==place||u.kind==='object'||u.dead||!S.has(cells,u.position))continue;
    check(typeof u.swimming==='boolean'&&(!u.swimming||typeof u.atSurface==='boolean'));
    if(u.swimming&&u.atSurface)trapped.push(k);
  }
  return {targets,ice:{place,cells,trapped}};
}
function inspect(s,a,f,scene){
  if(a.mode==='hold'){check(a.freeHand===true&&!Object.values(s.coldGlobes??{}).some(x=>x.holder===a.actor));
    return {hold:true}}
  check(a.mode==='burst');
  return impact(s,scene,f.place,f.aim(a.point),a);
}
function explode(n,src,data,draw,scene){
  if(data.ice){
    const name=tag(src.instance);
    check(!Object.hasOwn(n.surfaceIce??={},name));
    n.surfaceIce[name]={...data.ice,dc:src.dc,until:n.clock+60,depthInches:6};
  }
  return R.hit(n,src,data.targets,{ability:'con',count:src.rank+4,sides:6,type:'cold'},draw,scene);
}
function create(n,src,data,draw,scene){
  if(!data.hold){n.last.events=explode(n,src,data,draw,scene);return}
  const name=tag(src.instance);
  check(!Object.hasOwn(n.coldGlobes??={},name));
  n.coldGlobes[name]={...src,holder:src.caster,until:n.clock+60};
}
function follow(s,e){
  sync(s,e);
  check(e.reviewed===true&&Number.isSafeInteger(e.instance)&&e.instance>0&&e.turn===s.turnNo&&
    !s.review&&!s.interrupt&&!s.pendingContacts&&!s.pendingFall&&!s.turn.prompt);
  return tag(e.instance);
}
function held(s,e){
  const src=choice(s.coldGlobes,follow(s,e));
  check(s.clock<src.until&&src.holder===e.actor&&src.instance===e.instance&&
    traits(s,e.actor).canAct&&e.authorized===true);
  return src;
}
function handle(s,e){
  const src=held(s,e),u=subject(s,e.actor),map=graph(S.geometry(s,u.place));
  const n=structuredClone(s),row=n.coldGlobes[tag(e.instance)];
  if(e.kind==='pass'){
    const v=subject(s,e.to);
    check(src.caster===e.actor&&e.to!==e.actor&&e.accepted===true&&e.freeHand===true&&
      v.place===u.place&&v.kind!=='object'&&!v.dead&&v.hp>0&&map.edge(u.position,v.position)?.walk&&
      !Object.values(n.coldGlobes).some(g=>g.holder===e.to));
    row.holder=e.to;
  }else{
    check(e.kind==='set-down'&&e.supported===true&&S.same(u.position,e.point));
    delete row.holder;row.place=u.place;row.position=S.point(u.position);
  }
  n.revision++;return n;
}
// Charge the throwing action or sling attack in the caller. Only reviewed
// point impacts are resolved here. No inferred trajectory after a missed shot.
function detonate(s,e,scene,draw){
  const name=follow(s,e),src=choice(s.coldGlobes,name);
  let place,center;
  if(e.kind==='timeout'){
    check(e.actor===src.caster&&s.clock===src.until);
    const at=src.holder?subject(s,src.holder):src;
    place=at.place;center=S.point(at.position);
  }else{
    held(s,e);
    const u=subject(s,e.actor);
    check(e.paid===true&&['throw','sling'].includes(e.kind)&&e.impactApproved===true);
    const limit=e.kind==='throw'?40:u.sling?.normalRange;
    center=S.point(e.point);place=u.place;
    check(Number.isSafeInteger(limit)&&limit>0&&distance(u.position,center)<=limit&&
      scene.ray(u.position,center)?.clear===true);
  }
  const data=impact(s,scene,place,center,e);
  const world=structuredClone(s);delete world.coldGlobes[name];
  const events=explode(world,src,data,draw,scene);
  world.revision++;return {world,events};
}
function trapped(s,k){
  return Object.values(s.surfaceIce??{}).some(row=>row.until>s.clock&&
    subject(s,k).place===row.place&&row.trapped.includes(k));
}
function escape(s,e,draw){
  const name=follow(s,e),ice=choice(s.surfaceIce,name),u=subject(s,e.actor);
  check(s.turn.active===e.actor&&s.turn.actions>0&&traits(s,e.actor).canAct&&
    u.place===ice.place&&s.clock<ice.until&&ice.trapped.includes(e.actor)&&Number.isSafeInteger(u.mods?.str));
  const world=structuredClone(s);world.turn.actions--;
  const result=abilityCheck(world,e.actor,{dc:ice.dc,mod:u.mods.str,fearInSight:e.fearInSight,
    ...(e.guidance===undefined?{}:{guidance:e.guidance})},draw);
  if(result.passes)world.surfaceIce[name].trapped=ice.trapped.filter(k=>k!==e.actor);
  world.revision++;return {world,result};
}
function thaw(s){
  const n=structuredClone(s);
  for(const [key,row] of Object.entries(n.surfaceIce??{}))if(row.until<=s.clock)delete n.surfaceIce[key];
  return n;
}
module.exports={...R.rule({id,level:6,range:300,material:'crystal-sphere',inspect,create}),
  handle,detonate,trapped,escape,thaw};
