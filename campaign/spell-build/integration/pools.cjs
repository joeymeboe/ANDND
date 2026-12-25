'use strict';
// PHB (2014), pp. 222, 239, 276–277. No victim, immunity, die,
// landing or object list comes from a player's area selection.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,stamp,subject,valid}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {die}=require('../../spell-rulings/influence.cjs');
const {hash,same}=require('../../spell-world/surfaces.cjs');
const World=require('../../spell-world/targets.cjs');
const C=require('../../spell-engine/conditions.cjs');
const Pool=require('./pools-hp.cjs');
const Fire=require('./pools-fire.cjs');
const Fall=require('./pools-fall.cjs');
const Events=require('./pools-events.cjs');
const integer=Number.isSafeInteger;
const definitions=Object.freeze([
  {id:'color-spray',level:1,template:'hp-pool',components:'VSM',material:'colored-powder',
    shape:'cone',size:15,range:15,dice:6,sides:10,extra:2,condition:'blinded',seconds:6},
  {id:'sleep',level:1,template:'hp-pool',components:'VSM',material:'sand-rose-or-cricket',
    shape:'sphere',size:20,range:90,dice:5,sides:8,extra:2,condition:'unconscious',seconds:60},
  {id:'faerie-fire',level:1,template:'outline',components:'V',shape:'cube',size:20,
    range:60,focus:true,seconds:60},
  {id:'spare-the-dying',level:0,template:'stabilize',components:'VS',range:5,seconds:0},
  {id:'feather-fall',level:1,template:'fall-reaction',components:'VM',material:'small-feather-or-down',
    range:60,seconds:60}
].map(Object.freeze));

function area(d,s,q,scene,a){
  const cone=d.shape==='cone',objects=d.id==='faerie-fire';
  check(!q.targets.length&&a.complete===true&&(!objects||a.objectsReviewed===true));
  const from=s.units[q.actor].position,origin=cone?from:a.point;
  if(cone)check(typeof a.includeOrigin==='boolean');
  const mask={shape:d.shape,size:d.size,kind:objects?'either':'creature',
    ...(cone?{direction:a.direction,includeOrigin:a.includeOrigin}:{})};
  const frame=World.bind(scene,q.actor,{kind:'point',range:cone?0:d.range,sight:false,area:mask},[],origin);
  // A missing private occupant would otherwise quietly escape the spell.
  const seen=new Map(scene.entities.map(u=>[u.id,u]));
  for(const [id,u] of Object.entries(s.units)){
    if(u.place!==a.place||u.dead||u.destroyed||!objects&&u.kind==='object')continue;
    const t=seen.get(id);
    check(t&&same(t.position,u.position)&&t.kind===(u.kind??'creature')&&
      (u.width??1)===1&&(u.heightCells??1)===1);
  }
  const {ids,cover,cells}=frame.result,rows=[];
  for(const [i,id] of ids.entries()){
    const u=subject(s,id);
    check(u.place===a.place&&same(frame.positions[i+1],u.position));
    if(!u.dead&&!u.destroyed)rows.push({id,cover:cover[i]});
  }
  const data=objects?Fire.inspect(s,q,scene,a,rows):Pool.inspect(d,s,q,a,rows);
  return {...data,cells};
}
function touch(s,q,scene,a){
  const frame=World.bind(scene,q.actor,{kind:'creature',range:5,sight:false},q.targets);
  const [id]=q.targets,u=subject(s,id);
  check(a.touch===true&&same(frame.positions[0],s.units[q.actor].position)&&
    same(frame.positions[1],u.position)&&u.place===a.place&&u.kind!=='object'&&
    C.knownType(u.type)&&!['construct','undead'].includes(u.type)&&!u.dead&&u.hp===0&&
    integer(u.maxHp)&&u.maxHp>0&&!u.stable);
  if(u.deathSaves)check(['success','failure'].every(k=>integer(u.deathSaves[k])&&
    u.deathSaves[k]>=0&&u.deathSaves[k]<3));
  return {id,positions:frame.positions};
}
function build(d,lookup){
  check(definitions.includes(d)&&typeof lookup==='function');
  const {id,level,components,material,seconds,focus=false}=d;
  const reaction=id==='feather-fall',spare=id==='spare-the-dying';
  function spec(row){
    const range=spare?['point','touch',null]:[d.shape==='cone'?'cone':'point','feet',d.range];
    const duration=spare?['instant',null,null]:['timed',seconds===6?'round':'minute',1];
    check(row.id===id&&row.level===level&&equal(row.range,range)&&equal(row.duration,[duration])&&
      equal(row.casting,[[1,reaction?'reaction':'action']])&&row.tags.includes('concentration')===focus&&
      row.tags.includes('higher-slot')===!!d.extra&&row.components.join('')===components&&
      !row.consumes&&!row.costCp&&equal(row.saves??[],focus?['dexterity']:[]));
    return {local:true,target:{kind:'local'},focus,seconds,component:{verbal:true,
      somatic:components.includes('S'),...(material?{material:{id:material}}:{})}};
  }
  function measure(s,q,scene,dc){
    const place=subject(s,q.actor).place;
    check(q.id===id&&q.revision===s.revision&&scene.revision===s.revision&&scene.id===place&&
      s.places?.[place]?.authorized===true&&stamp(s.sceneStamp)&&valid(q.decision)&&
      !Object.hasOwn(q,'condition')&&!Object.hasOwn(q,'point')&&!Object.hasOwn(q,'ready')&&
      integer(s.clock)&&s.clock>=0&&integer(s.clock+seconds)&&integer(q.rank)&&
      (spare?q.rank===0&&q.mode==='cantrip':q.rank>=level&&q.rank<=7)&&
      (reaction||q.actor===s.turn.active&&q.trigger===null&&!s.pendingFall)&&
      (!focus||integer(dc)&&dc>0));
    const {revision,...a}=choice(lookup(s,q.actor),q.decision);
    check(revision===s.revision&&a.actor===q.actor&&a.reviewed===true&&a.spell===id&&
      a.place===place&&a.stamp===s.sceneStamp&&a.rank===q.rank&&equal(a.subjects,q.targets));
    const plan=reaction?Fall.inspect(s,q,scene,a):spare?touch(s,q,scene,a):area(d,s,q,scene,a);
    // A counter window can advance revision. All other reviewed terms,
    // measurements and participants must still agree at resolution.
    return {plan,seal:hash([q.decision,a,s.clock,s.turnNo,dc,s.units,plan])};
  }
  function bind(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    const dc=focus?grant.dc:null,{seal}=measure(s,q,scene,dc);
    return {result:{ids:q.targets.slice(),seal,dc}};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===id&&!after.last.local&&equal(c.targets,result.ids)&&equal(before.units,after.units)&&
      before.clock===after.clock&&before.sceneStamp===after.sceneStamp);
    const {plan,seal}=measure(before,{...after.last.choice,revision:before.revision},scene,result.dc);
    check(seal===result.seal);
    const out=structuredClone(after),roll=die(draw,out.last.rolls);
    const link={spell:id,caster:c.actor,rank:c.rank,instance:c.instance,concentration:focus,
      start:out.clock,until:out.clock+seconds};
    out.last.local={id,instance:c.instance};
    if(spare){
      Object.assign(out.units[plan.id],{stable:true,deathSaves:{success:0,failure:0}});
      out.last.events=[{id:plan.id,stable:true}];
    }else if(reaction)out.last.events=Fall.apply(out,link,plan);
    else if(focus)out.last.events=Fire.apply(out,link,plan,result.dc,roll,{...scene,revision:out.revision});
    else out.last.events=Pool.apply(d,out,link,plan,roll);
    return out;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind,finish});
}
module.exports=Object.freeze({definitions,build,...Events,wake:Pool.wake,trigger:Fall.trigger,
  decline:Fall.decline,light:Fire.light,refresh:Fire.refresh});
