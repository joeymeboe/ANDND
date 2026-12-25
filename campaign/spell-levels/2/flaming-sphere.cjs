'use strict';
// PHB p. 242. A ram resolves once and ends the move. A creature ending
// its own turn within reach makes a separate save against the same source.
const {field,source,separate}=require('./moonbeam.cjs');
const S=require('../../spell-world/surfaces.cjs');
const {check,subject}=require('../../spell-rulings/host.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const {ignite}=require('../../spell-world/ignition.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='flaming-sphere';
function contact(s,place,point){
  const lit=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==place||u.kind!=='object'||u.destroyed||!S.same(point,u.position)||u.heldBy)continue;
    if(ignite(u))lit.push(k);
  }
  return lit;
}
const rule=field({id,range:60,material:'tallow-brimstone-iron',saves:['dexterity'],damageTypes:['fire'],
  inspect(s,a,f){
    const center=f.aim(a.center);
    check(a.ground===true&&!Object.values(s.units).some(u=>u.place===f.place&&u.occupies!==false&&
      S.same(center,u.position)));
    separate(s,id,f.place,a.actor,[center]);
    return {center};
  },
  create(s,r,data){
    Object.assign(r.surface,data,{cells:[data.center],end:{}});
    s.last.local.ignited=contact(s,r.surface.place,data.center);
  }});
function hit(n,r,k,scene,die){
  const u=subject(n,k),t=r.surface;
  check(scene.revision===n.revision&&scene.id===t.place&&u.place===t.place&&
    u.kind!=='object'&&!u.dead&&u.occupies!==false&&(u.width??1)===1&&distance(t.center,u.position)<=5);
  const ray=scene.ray(t.center,u.position,k);
  check(ray?.clear===true);
  const q={id,actor:r.caster,rank:r.rank},result={ids:[k],cover:[ray.cover]};
  const effect={dc:r.dc,save:{ability:'dex',half:true},damage:{type:'fire',count:r.rank,sides:6}};
  Saves.validate(n,q,effect,result);
  return Saves.apply(n,q,effect,result,die,scene)[0];
}
function leg(map,from,b){
  const to=S.point(map.position(b.to)),feet=distance(from,to);
  check(from.z===to.z);
  if(b.kind==='roll')check(feet===5&&map.edge(from,to)?.walk);
  else{
    check(b.surveyed===true&&b.clearance===true);
    if(b.kind==='barrier')check(feet===5&&Number.isFinite(b.height)&&b.height>0&&b.height<=5&&map.edge(from,to));
    else check(b.kind==='pit'&&[5,10].includes(b.width)&&feet===b.width+5&&
      (to.q===from.q||to.r===from.r));
  }
  return {to,feet};
}
function move(s,e,scene,draw){
  const src=source(s,e,id,'move'),{place}=src.surface;
  check(e.actor===src.caster&&s.turn.bonus===true&&Conditions.traits(s,e.actor).canAct&&
    e.ground===true&&e.contactFree===true&&Array.isArray(e.path)&&e.path.length&&e.path.length<=6&&
    scene.id===place&&scene.revision===s.revision);
  const map=graph(S.geometry(s,place)),n=structuredClone(s),link=S.source(n,e,id),t=link.surface;
  const {rolls,die}=ledger(draw),events=[],ignited=[];
  let cost=0,ram=null;
  for(const [i,b] of e.path.entries()){
    const {to,feet}=leg(map,t.center,b);
    cost+=feet;check(cost<=30);
    separate(n,id,place,e.actor,[to]);
    const occupants=Object.entries(n.units).filter(([,u])=>u.place===place&&u.occupies!==false&&
      !u.destroyed&&!u.dead&&S.same(u.position,to));
    if(occupants.length){
      check(i===e.path.length-1&&occupants.length===1&&occupants[0][1].kind!=='object');
      ram=occupants[0][0];
    }
    t.center=to;t.cells=[to];ignited.push(...contact(n,place,to));
  }
  check(ram===e.ram);
  n.turn.bonus=false;
  if(ram)events.push(hit(n,link,ram,scene,die));
  n.revision++;
  return {world:Links.reconcile(s,n),events,ignited,rolls};
}
function end(s,e,scene,draw){
  const src=source(s,e,id,'end');
  check(e.turn>(src.surface.end[e.actor]??-1));
  const n=structuredClone(s),link=S.source(n,e,id),{rolls,die}=ledger(draw);
  link.surface.end[e.actor]=e.turn;
  const event=hit(n,link,e.actor,scene,die);
  n.revision++;return {world:Links.reconcile(s,n),events:[event],rolls};
}
function light(s,scene,p){
  check(scene.revision===s.revision);
  let dim=false;
  for(const r of S.active(s,scene.id))if(r.spell===id){
    const center=r.surface.center,feet=distance(center,p);
    if(feet>40||scene.ray(center,p)?.clear!==true)continue;
    if(feet<=20)return 'bright';
    dim=true;
  }
  return dim?'dim':null;
}
module.exports=Object.freeze({...rule,move,end,light});
