'use strict';
// PHB 246. A lash belongs to the vine, not to a fresh spell cast.
const {handler,follow,check,coords,World,unit,step,shift,save,key,distance,ray,integer}
  =require('../../dm-spell-containment.cjs');
const {land}=require('../../spell-world/space.cjs');
const id='grasping-vine';
function aim(s,scene,map,place,origin,actor,target){
  const u=unit(s,scene,place,target),owner=s.units[actor];
  check((u.kind??'creature')==='creature'&&integer(u.saves?.dex)&&scene.known(actor,target)&&
    ray(scene,owner.position,u.position,target).visible&&distance(origin,u.position)<=30&&
    (origin.z??0)===(u.position.z??0));
  const {cover}=ray(scene,origin,u.position,target);
  const n=distance(origin,u.position)/5,dq=origin.q-u.position.q,dr=origin.r-u.position.r;
  // Avoid inventing a tie-break for an off-axis or obstructed route.
  check((!dq||Math.abs(dq)===n)&&(!dr||Math.abs(dr)===n));
  let from=coords(u.position);
  const path=[];
  for(let i=0;i<Math.min(n,4);i++){
    const to={q:from.q+Math.sign(dq),r:from.r+Math.sign(dr),z:from.z};
    if(!step(s,map,place,from,to,u.width??1)||
      !land(s,s.revision,place,[{id:target,position:to}]).arrived)break;
    path.push(to);from=to;
  }
  return {target,position:coords(u.position),cover,path};
}
function lash(s,scene,link,a,draw){
  const result=save(s,scene,a.target,'dex',link.dc,a.cover,draw);
  const moved=result.passes?[]:a.path;
  for(const position of moved)shift(s,link.place,[{id:a.target,position}]);
  return [{id:a.target,save:result,moved}];
}
function measure(s,q,scene,a,map){
  check(a.ground===true&&q.targets.length<=1&&a.target===(q.targets[0]??null));
  const origin=coords(map.position(a.origin));
  World.bind(scene,q.actor,{kind:'point',sight:true,range:30},[],origin);
  const probe='vine-probe';
  check(!Object.hasOwn(s.units,probe)&&land({...s,units:{...s.units,[probe]:{place:a.place}}},
    s.revision,a.place,[{id:probe,position:origin}]).arrived);
  return {origin,aim:a.target?aim(s,scene,map,a.place,origin,q.actor,a.target):null};
}
function apply(s,scene,link,d,draw){
  link.origin=d.origin;link.lastLash=s.turnNo;
  return d.aim?lash(s,scene,link,d.aim,draw):[];
}
function direct(s,e,scene,draw){
  return follow(s,e,scene,id,'lash','bonus',draw,(out,link,map,die)=>{
    check(e.actor===link.caster&&e.turn>link.lastLash&&key(link.origin)===key(e.origin));
    const plan=aim(out,scene,map,link.place,link.origin,e.actor,e.target);
    link.lastLash=e.turn;
    return lash(out,scene,link,plan,die);
  });
}
module.exports=Object.freeze({...handler({id,range:30,timing:'bonus',measure,apply}),direct});
