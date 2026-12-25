'use strict';
// PHB p. 275. Keep the measured acoustic mask private and consult current
// positions even when the surface has not changed since the original cast.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,stamp,valid,choice,subject}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const S=require('../../spell-world/surfaces.cjs');
const Z=require('../../spell-world/zones.cjs');
const Conditions=require('../../spell-engine/conditions.cjs');
// A stamped host selection. Revalidate physical details at completion,
// keeping the private reference stable across intervening ritual time.
function privateRule({id,range,duration,components='VS',material,casting='action',focus=true,
  damageTypes,saves,inspect,apply}){
  const seconds=duration[2]*(duration[1]==='hour'?3600:60);
  function spec(row){
    check(row.id===id&&row.level===2&&equal(row.range,range)&&equal(row.duration,[duration])&&
      row.components.join('')===components&&!row.consumes&&!row.costCp&&
      row.tags.includes('concentration')===focus&&equal(row.casting,[[1,casting]])&&
      equal(row.damageTypes,damageTypes)&&equal(row.saves,saves)&&!!material===components.includes('M'));
    const component={verbal:components.includes('V'),somatic:components.includes('S')};
    if(material)component.material={id:material};
    return {local:true,component,target:{kind:'local'},focus,seconds};
  }
  function handler(lookup){
    function review(s,q,scene,stats){
      const prior=s.interrupt?.choice??s.pending?.choice;
      check(q.actor===s.turn.active&&q.id===id&&valid(q.decision)&&equal(q.targets,[])&&
        !['ready','point','condition'].some(k=>Object.hasOwn(q,k))&&
        Number.isSafeInteger(q.rank)&&q.rank>=2&&q.rank<=7&&stamp(s.sceneStamp)&&
        Number.isSafeInteger(s.clock+seconds)&&Number.isSafeInteger(s.turnNo)&&s.turnNo>=0);
      if(prior)check(prior.id===id&&prior.decision===q.decision&&prior.actor===q.actor);
      const a=choice(lookup(s,q.actor),q.decision),{revision,...reference}=a;
      check((revision===s.revision||revision===prior?.revision&&!!prior)&&equal(a.subjects,[]));
      const frame=S.frame(s,q,scene,{...a,revision:s.revision},range[2]);
      const data=inspect(s,a,frame,scene,stats);
      return {ids:[],reference:structuredClone(reference),data:structuredClone(data),stats,
        position:S.point(s.units[q.actor].position)};
    }
    function bind(s,q,scene,plan,grant,debit){
      check(s.revision===q.revision&&grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
      const stats={dc:grant.dc??null,attack:grant.attack??null};
      return {result:review(s,q,scene,stats)};
    }
    function finish(before,after,scene,result){
      const c=completed(before,after);
      check(c?.id===id&&!after.last.local&&before.sceneStamp===after.sceneStamp&&
        equal(result,review(before,after.last.choice,scene,result.stats)));
      const n=structuredClone(after);
      if(focus)check(!n.effects.some(x=>x.caster===c.actor&&x.concentration&&Conditions.inTime(n,x)));
      const link={spell:id,caster:c.actor,target:c.actor,instance:c.instance,rank:c.rank,start:n.clock,
        until:n.clock+seconds,concentration:focus};
      n.effects.push(link);
      n.last.local={id,instance:c.instance};
      apply(n,link,result.data,{...scene,revision:n.revision},result.stats);
      if(n.localChoice?.token===after.last.choice.decision)delete n.localChoice;
      return n;
    }
    return Object.freeze({id,level:2,kind:'local-effect',spec,bind,finish});
  }
  const direct=handler(s=>{const a=s.localChoice;check(valid(a?.token));return {[a.token]:a}});
  return {...direct,handler};
}
const id='silence';
const rule=privateRule({id,range:['point','feet',120],duration:['timed','minute',10],
  inspect(s,a,f,scene){
    const center=f.aim(a.center);
    const cells=f.site.cells.filter(p=>{
      if(distance(center,p)>20)return false;
      const ray=scene.ray(center,p);check(typeof ray?.clear==='boolean');return ray.clear;
    }).map(S.point);
    check(S.has(cells,center));
    return {place:f.place,center,cells};
  },
  apply(s,r,data){r.anchor=true;r.surface=data}});
function inside(s,k){
  const u=subject(s,k);
  return S.active(s,u.place).some(r=>{
    if(r.spell!==id)return false;
    check((u.width??1)===1);
    return S.has(r.surface.cells,u.position);
  });
}
function sound(s,place,path){
  Z.sight(s,place,path,{clear:true,visible:true,cover:0});
  return !S.active(s,place).some(r=>r.spell===id&&path.some(p=>S.has(r.surface.cells,p)));
}
function deafened(s,k){
  return inside(s,k)&&!Conditions.immunities(s,k).has('deafened')&&!Conditions.prevents(s,k,'deafened',true);
}
module.exports=Object.freeze({...rule,privateRule,inside,sound,deafened});
