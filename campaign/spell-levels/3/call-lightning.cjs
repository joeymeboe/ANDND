// PHB 2014 p. 220 with errata (storm-r42-review). The host reviews
// the full air volume, weather at casting and vertical path.
'use strict';
const {check,subject}=require('../../spell-rulings/host.cjs');
const R=require('../../spell-world/recurring.cjs');
const S=require('../../spell-world/surfaces.cjs');
const id='call-lightning';
function target(s,scene,actor,cloud,choice){
  const u=subject(s,actor),p=S.point(choice.point);
  R.frame(s,scene,u.place).position(p);
  const ray=scene.ray(u.position,p);
  check(choice.verticalClear===true&&p.z<cloud.z&&
    Math.max(Math.abs(p.q-cloud.q),Math.abs(p.r-cloud.r))<=12&&
    scene.knownPoint(actor,p)&&ray?.visible===true&&ray.clear===true);
  return R.sphere(s,scene,u.place,p,5);
}
function inspect(s,a,f,scene){
  const origin=S.point(subject(s,a.actor).position),cloud=S.point(a.cloud);
  check(cloud.q===origin.q&&cloud.r===origin.r&&cloud.z>origin.z&&cloud.z-origin.z<=24&&
    a.surveyed===true&&Number.isFinite(a.clearRadius)&&a.clearRadius>=0&&
    Number.isFinite(a.clearHeight)&&a.clearHeight>=0);
  if(a.clearRadius<60||a.clearHeight<10)return {failed:true};
  f.cell(cloud);
  const ray=scene.ray(origin,cloud);
  check(typeof ray?.visible==='boolean'&&typeof ray?.clear==='boolean');
  if(!scene.knownPoint(a.actor,cloud)||!ray.visible||!ray.clear)return {failed:true};
  check(typeof a.outdoors==='boolean'&&typeof a.storm==='boolean');
  return {cloud,existing:a.outdoors&&a.storm,targets:target(s,scene,a.actor,cloud,a)};
}
function strike(s,link,result,draw,scene){
  return R.hit(s,link,result,{ability:'dex',type:'lightning',
    count:link.rank+Number(link.surface.existing),sides:10},draw,scene);
}
function create(s,link,{cloud,existing,targets},draw,scene){
  Object.assign(link.surface,{cloud,existing,radius:60,height:10});
  s.last.events=strike(s,link,targets,draw,scene);
}
function repeat(s,e,scene,draw){
  const {world,link}=R.action(s,e,id,scene);
  const targets=target(s,scene,e.actor,link.surface.cloud,e);
  return {world,events:strike(world,link,targets,draw,scene)};
}
module.exports={...R.rule({id,level:3,range:120,seconds:600,inspect,create}),repeat};
