// Approved host-side continuations. The shared decision engine owns the
// cast debit. Later actions must present a fresh instance, stamp and turn.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,valid,sync}=require('../spell-rulings/host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {traits}=require('../spell-engine/conditions.cjs');
const saves=require('../spell-engine/saves.cjs');
const {location}=require('./relocation.cjs');
const {graph,distance}=require('./geometry.cjs');
const S=require('./surfaces.cjs');
function frame(s,scene,place){
  check(scene.revision===s.revision&&scene.id===place);
  return graph(location(s,place));
}
function sphere(s,scene,place,center,radius){
  const map=frame(s,scene,place);
  map.position(S.point(center));
  const ids=[],cover=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==place||u.dead||u.kind==='object')continue;
    check((u.width??1)===1);
    const p=map.position(S.point(u.position));
    if(distance(center,p)>radius)continue;
    const line=scene.ray(center,p,k);
    check(typeof line?.clear==='boolean');
    if(line.clear){check([0,2,5].includes(line.cover));ids.push(k);cover.push(line.cover)}
  }
  return {ids,cover};
}
function hit(s,link,result,{ability,count,sides,type},draw,scene){
  if(!result.ids.length)return [];
  const q={id:link.spell,rank:link.rank,actor:link.caster};
  const effect={dc:link.dc,save:{ability,half:true},damage:{count,sides,type}};
  saves.validate(s,q,effect,result);
  return saves.apply(s,q,effect,result,draw,{...scene,revision:s.revision});
}
function action(s,e,id,scene){
  const src=S.source(s,e,id);
  check(e.actor===src.caster&&s.turn.active===e.actor&&traits(s,e.actor).canAct&&
    Number.isSafeInteger(s.turn.actions)&&s.turn.actions>0);
  frame(s,scene,src.surface.place);
  const world=structuredClone(s),link=S.source(world,e,id);
  world.turn.actions--;world.revision++;
  return {world,link};
}
// Pass the same measured scene through confirmation and simultaneous saves.
// Reactions, cost, choice and final command continue to belong to the host.
function rule({id,level,range,bonus=false,seconds=bonus?60:0,material,inspect,create}){
  function spec(row){
    check(row.id===id&&row.level===level&&row.range[2]===range&&
      equal(row.casting,[[1,bonus?'bonus':'action']])&&row.tags.includes('concentration')===(seconds>0)&&
      equal(row.components,material?['V','S','M']:['V','S'])&&!row.costCp&&!row.consumes);
    const component={verbal:true,somatic:true};
    if(material)component.material={id:material};
    return {local:true,component,target:{kind:'local'},focus:seconds>0,seconds};
  }
  function handler(lookup){
    function review(s,q,scene,dc){
      sync(s,{actor:q.actor,revision:q.revision,stamp:s.sceneStamp});
      check(q.id===id&&q.actor===s.turn.active&&valid(q.decision)&&!q.ready&&equal(q.targets,[])&&
        !Object.hasOwn(q,'point')&&!Object.hasOwn(q,'condition')&&Number.isInteger(q.rank)&&
        q.rank>=level&&q.rank<=7&&(bonus||Number.isSafeInteger(dc)&&dc>0));
      const a=choice(lookup(s,q.actor),q.decision),f=S.frame(s,q,scene,a,range);
      check(equal(a.subjects,[]));
      const data=inspect(s,a,f,scene),{revision,...terms}=a;
      const seal=S.hash([q.decision,terms,dc,s.clock,data,s.units,s.places,s.walls]);
      return {data,seal};
    }
    function bind(s,q,scene,components,grant,debit){
      check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
      const dc=bonus?null:grant.dc,{seal}=review(s,q,scene,dc);
      return {result:{ids:[],seal,dc}};
    }
    function finish(before,after,scene,result,draw){
      const done=completed(before,after);
      if(!done)return after;
      check(done.id===id&&equal(done.targets,[])&&equal(result.ids,done.targets)&&
        !after.last.local&&before.sceneStamp===after.sceneStamp&&before.clock===after.clock&&
        equal(before.units,after.units));
      const {data,seal}=review(before,{...after.last.choice,revision:before.revision},scene,result.dc);
      check(seal===result.seal);
      const n=structuredClone(after),rolls=n.last.rolls;
      const die=sides=>{
        const value=draw(sides,rolls.length);
        check(Number.isSafeInteger(value)&&value>=1&&value<=sides);
        rolls.push({sides,value});return value;
      };
      n.last.local={id,instance:done.instance};
      const src={spell:id,caster:done.actor,rank:done.rank,instance:done.instance,dc:result.dc,start:n.clock};
      if(data.failed)n.last.local.failed=true;
      else{
        if(seconds){
          Object.assign(src,{target:done.actor,concentration:true,until:n.clock+seconds});
          if(!bonus)src.surface={place:n.units[done.actor].place};
          n.effects.push(src);
        }
        create(n,src,data,die,scene);
      }
      check(equal(n.casters,after.casters)&&equal(n.turn,after.turn));
      return n;
    }
    return {id,level,kind:'local-effect',spec,bind,finish};
  }
  return {id,level,spec,handler};
}
module.exports={rule,action,hit,sphere,frame};
