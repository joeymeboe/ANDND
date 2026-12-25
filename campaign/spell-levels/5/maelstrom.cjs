'use strict';
// XGE p. 160. Only the start of a turn calls for a save. A failed save
// pulls along a host-reviewed route, never a guessed path around obstacles.
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const {graph,distance}=require('../../spell-world/geometry.cjs');
const Path=require('../../spell-world/path.cjs');
const {check,subject,stamp}=require('../../spell-rulings/host.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const {ledger}=require('../shared/bonus.cjs');
const id='maelstrom';
const field=Z.rule({id,level:5,range:120,seconds:60,material:'paper-or-leaf-funnel',save:true,
  inspect(s,a,f,scene){
    check(stamp(s.sceneStamp)&&Number.isSafeInteger(s.turnNo)&&s.turnNo>=0&&
      Number.isSafeInteger(s.clock+60)&&['ground','water'].includes(a.medium));
    const center=f.aim(a.center,120,true);
    const cells=f.site.cells.filter(p=>{
      if((p.z??0)!==center.z||distance(center,p)>30)return false;
      const ray=scene.ray(center,p);check(typeof ray?.clear==='boolean');
      return ray.clear;
    }).map(S.point);
    check(S.has(cells,center)&&!s.effects.some(r=>r.spell===id&&r.caster!==a.actor&&
      Conditions.inTime(s,r)&&r.surface.place===f.place&&r.surface.cells.some(p=>S.has(cells,p))));
    return {center,cells,medium:a.medium};
  },
  create(s,link,data){
    Object.assign(link.surface,data,{depthFeet:5,difficult:true,start:{}});
  }
});
function pull(s,e,src){
  const u=subject(s,e.actor),{place,center}=src.surface;
  const feet=Math.min(distance(u.position,center),10);
  check(e.contactFree===true&&Array.isArray(e.pull)&&e.pull.length===feet/5&&
    !s.spellPath&&!s.shelters&&S.active(s,place).every(r=>r===src));
  if(!feet)return {to:u.position,stopped:false};
  const geometry=S.geometry(s,place),map=graph(geometry);
  let last=u.position;
  for(const p of e.pull){
    const to=S.point(p);
    check(to.z===center.z&&distance(last,to)===5&&distance(to,center)<distance(last,center)&&
      map.edge(last,to)?.feet===5);
    last=to;
  }
  // Resolve occupancy and barriers before the roll. Only an isolated
  // position change may be folded into the paid turn boundary.
  const {world,events}=Path.run(s,geometry,{kind:'forced',revision:s.revision,subject:e.actor,feet,path:e.pull});
  check(!world.pendingContacts&&events.every(x=>x.reason==='stopped'));
  return {to:world.units[e.actor].position,stopped:!!events.length};
}
function start(s,e,draw,sceneFor){
  const src=S.source(s,e,id),u=subject(s,e.actor);
  check(e.kind==='start'&&s.turn.active===e.actor&&!s.focusSave&&u.kind!=='object'&&!u.dead&&u.hp>0&&
    (u.width??1)===1&&S.has(src.surface.cells,u.position)&&(src.surface.start[e.actor]??-1)<e.turn&&
    (e.caster===undefined||e.caster===src.caster));
  const route=pull(s,e,src),world=structuredClone(s),{rolls,die}=ledger(draw);
  S.source(world,e,id).surface.start[e.actor]=e.turn;
  const q={id,actor:src.caster,rank:src.rank},selection={ids:[e.actor],cover:[0]};
  const effect={dc:src.dc,save:{ability:'str',half:false},damage:{type:'bludgeoning',count:6,sides:6}};
  Saves.validate(s,q,effect,selection);
  const events=Saves.apply(world,q,effect,selection,die,sceneFor?.(s,e.actor));
  const event=events[0];
  if(!event.save.passes&&!world.units[e.actor].dead){
    event.pull={from:S.point(u.position),to:S.point(route.to),stopped:route.stopped};
    world.units[e.actor].position=S.point(route.to);
  }
  event.rolls=rolls;world.revision++;
  return {world:Links.reconcile(s,world),events};
}
const direct=field.handler(s=>{
  const a=s.localChoice,prior=s.interrupt?.choice;
  check(a&&stamp(a.token));
  if(prior)check(prior.id===id&&prior.decision===a.token&&prior.revision===a.revision);
  return {[a.token]:prior?{...a,revision:s.revision}:a};
});
function step(s,e,draw,sceneFor){
  return require('../../spell-engine/fields.cjs').step(s,e,draw,sceneFor);
}
module.exports=Object.freeze({...direct,handler:field.handler,start,step});
