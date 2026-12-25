'use strict';
// 2014 PHB and XGE. One reviewed definition per adapter. The only player
// choices are the ordinary cast and an opaque reference to a host decision.
const {isDeepStrictEqual:equal,types:{isProxy}}=require('node:util');
const {choice,check,stamp,subject,valid}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const {count}=require('../../spell-engine/cantrips.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {bind:aim}=require('../../spell-world/targets.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {lane,laneReady,force}=require('../../spell-rulings/bursts.cjs');
const {localSenses,understands}=require('../../spell-rulings/knowledge.cjs');
const A=require('../../spell-engine/attacks.cjs');
const C=require('../../spell-engine/conditions.cjs');
const Focus=require('../../spell-focus.cjs');
const H=require('./combat-hooks.cjs');
const E=require('./combat-events.cjs');
const Duration=require('./durations-events.cjs');
const int=Number.isSafeInteger;
const row=(id,page,template,range,components,params={})=>Object.freeze({
  id,page,level:1,source:'phb',template,range,components,casting:'action',...params});
const definitions=Object.freeze([
  row('primal-savagery',163,'melee-spell',0,'S',{level:0,source:'xge',type:'acid',sides:10}),
  row('shocking-grasp',275,'melee-spell','touch','VS',{level:0,type:'lightning',sides:8}),
  row('thorn-whip',282,'melee-spell',30,'VSM',{level:0,material:'thorny-stem',type:'piercing',sides:6}),
  row('absorb-elements',150,'pending-impact',0,'S',{source:'xge',casting:'reaction',time:'round',up:true}),
  row('armor-of-agathys',215,'frost-armor',0,'VSM',{time:'hour',material:'cup-of-water',type:'cold',up:true}),
  row('bane',216,'combat-save',30,'VSM',{save:'charisma',time:'minute',up:true,material:'drop-of-blood'}),
  row('cause-fear',151,'combat-save',60,'V',{source:'xge',save:'wisdom',time:'minute',up:true,condition:'frightened'}),
  row('command',223,'combat-save',60,'V',{save:'wisdom',time:'round',up:true}),
  row('compelled-duel',224,'combat-save',30,'V',{casting:'bonus',save:'wisdom',time:'minute'}),
  row('divine-favor',234,'self-hit',0,'VS',{casting:'bonus',time:'minute',type:'radiant'}),
  row('hex',251,'mark',90,'VSM',{casting:'bonus',time:'hour',material:'petrified-eye',type:'necrotic',up:true}),
  row('hunters-mark',251,'mark',90,'V',{casting:'bonus',time:'hour',up:true}),
  row('inflict-wounds',253,'melee-spell','touch','VS',{type:'necrotic',sides:10,up:true}),
  row('magic-missile',257,'force-darts',120,'VS',{type:'force',up:true}),
  row('sanctuary',272,'ward',30,'VSM',{casting:'bonus',save:'wisdom',time:'minute',material:'silver-mirror'}),
  row('shield',275,'pending-impact',0,'VS',{casting:'reaction',time:'round'}),
  row('tashas-hideous-laughter',280,'combat-save',30,'VSM',{save:'wisdom',time:'minute',
    condition:'incapacitated',material:'tarts-and-feather'})
]);
function duration(d,rank){
  if(d.template==='mark')return 3600*(rank>=5?24:rank>=3?8:1);
  return d.time==='hour'?3600:d.time==='minute'?60:0;
}
function spec(d,r,g){
  const range=['point',d.range===0?'self':d.range==='touch'?'touch':'feet',typeof d.range==='number'&&d.range||null];
  const focus=H.focused.has(d.id);
  check(r.id===d.id&&r.source===d.source&&r.page===d.page&&r.level===d.level&&
    equal(r.components,[...d.components])&&equal(r.casting,[[1,d.casting]])&&equal(r.range,range)&&
    equal(r.duration,[d.time?['timed',d.time,1]:['instant',null,null]])&&
    r.tags.includes('concentration')===focus&&r.tags.includes('higher-slot')===!!d.up&&
    equal(r.saves,d.save?[d.save]:undefined)&&equal(r.attack,d.sides?['M']:undefined)&&
    equal(r.damageTypes,d.type?[d.type]:undefined)&&!r.costCp&&!r.consumes);
  const component={verbal:d.components.includes('V'),somatic:d.components.includes('S')};
  if(d.material)component.material={id:d.material};
  return {local:true,target:{kind:'local'},focus,seconds:duration(d,g?.rank??d.level),component};
}
function pull(s,a,k,origin){
  const u=subject(s,k),from=u.position,feet=distance(origin,from);
  check(['tiny','small','medium','large','huge','gargantuan'].includes(u.size)&&[0,5,10].includes(a.pull));
  if(!a.pull)return {path:[],carried:[]};
  check(!['huge','gargantuan'].includes(u.size)&&(u.width??1)===1&&!s.travelPending);
  laneReady(s,a);
  const path=lane(s,a,k,p=>distance(origin,p),a.pull/5,-1);
  check(path.length===a.pull/5);
  for(const [i,p] of path.entries())check((p.z??0)===(origin.z??0)&&(from.z??0)===(p.z??0)&&
    ['q','r'].every(axis=>(p[axis]-from[axis])*feet===(origin[axis]-from[axis])*5*(i+1)));
  const carried=[];
  for(const [name,t] of Object.entries(s.units)){
    if(t.kind!=='object')continue;
    const owners=[t.wornBy,t.heldBy,t.carriedBy].filter(Boolean);
    if(!owners.includes(k))continue;
    check(new Set(owners).size===1&&t.place===a.place&&t.occupies===false&&key(t.position)===key(from));
    carried.push(name);
  }
  const preview=structuredClone(s);
  force(preview,{moves:[{id:k,path}]},[{id:k,test:{passes:false}}]);
  check(key(preview.units[k].position)===key(path.at(-1)));
  return {path,carried};
}
function facts(d,s,a,k,scene){
  const u=subject(s,k),data={type:u.type??null};
  if(d.sides)data.ac=u.ac;
  if(d.id==='shocking-grasp'){
    check(typeof u.metalArmor==='boolean'&&int(a.nextTargetTurn)&&a.nextTargetTurn>s.turnNo);
    data.metal=u.metalArmor;
  }
  if(d.id==='armor-of-agathys'){
    data.temp=u.temp??0;
    check(int(data.temp)&&data.temp>=0&&(!data.temp||a.replaceTemp===true)&&!s.floodChoice&&
      !s.effects.some(r=>r.target===k&&r.pausedTemp!==undefined));
    data.owner=u.tempSource??u.speechTemp??null;
  }
  if(d.template==='combat-save'){
    if(d.id==='cause-fear'||d.id==='command')check(C.knownType(u.type));
    if(d.id==='tashas-hideous-laughter'){
      check(int(u.scores?.int));data.immune=u.scores.int<=4;
    }
    if(d.id==='cause-fear')data.immune=['undead','construct'].includes(u.type)||
      Duration.prevents(s,k,'frightened',a.actor);
    if(d.id==='command'){
      const review=a.recipients?.[k];
      check(['approach','drop','flee','grovel','halt','custom'].includes(a.word)&&valid(a.language)&&
        review?.reviewed===true&&typeof review.safe==='boolean'&&typeof review.audible==='boolean'&&
        int(review.nextTurn)&&review.nextTurn>s.turnNo);
      if(a.word==='custom')data.ruling=require('../../spell-rulings/approved-terms.cjs').order(s,a,k,scene);
      else check(a.ruling===undefined&&a.rulings===undefined);
      data.immune=u.type==='undead'||!review.safe||!review.audible||localSenses(s,k).deafened||
        !understands(s,k,a.language,a.actor);
    }
    if(!data.immune){data.modifier=u.saves?.[d.save.slice(0,3)];check(int(data.modifier))}
  }
  return data;
}
function inspect(d,lookup,s,q,scene,stats){
  const o=choice(lookup(s,q.actor),q.decision),{revision,...a}=o,prior=s.interrupt?.choice;
  const k=q.actor,user=subject(s,k),level=s.casters[k].characterLevel;
  check(q.id===d.id&&q.condition===undefined&&q.ready===undefined&&q.point===undefined&&
    int(q.rank)&&q.rank>=d.level&&q.rank<=(d.level?7:0)&&(!prior||equal(prior,q))&&
    q.revision===(prior?.revision??s.revision)&&(revision===s.revision||revision===q.revision)&&
    a.reviewed===true&&a.spell===d.id&&a.actor===k&&a.rank===q.rank&&equal(a.subjects,q.targets)&&
    stamp(a.stamp)&&s.sceneStamp===a.stamp&&scene.revision===s.revision&&scene.id===a.place&&
    a.place===user.place&&s.places?.[a.place]?.authorized===true&&int(s.clock)&&s.clock>=0&&
    int(s.clock+duration(d,q.rank))&&int(s.turnNo)&&s.turnNo>=0);
  count(level);
  if(d.casting==='reaction'){
    check(equal(o,s.combatReaction)&&o.token===q.decision&&q.trigger===o.event&&
      s.turn.prompt?.event===q.trigger&&o.turn===s.turnNo);
  }else check(s.turn.active===k);
  const self=!d.range&&!d.sides,missile=d.id==='magic-missile';
  const max=missile||d.id==='bane'?q.rank+2:['command','cause-fear'].includes(d.id)?q.rank:1;
  const sight=!d.sides&&d.id!=='sanctuary'&&!self;
  if(sight)check(!localSenses(s,k).blinded);
  const target=self?{kind:'self',range:0}:{kind:'creature',range:typeof d.range==='number'&&d.range||5,
    sight,min:missile?max:1,max,repeat:missile};
  const {result,positions}=aim(scene,k,target,q.targets);
  for(const [i,id] of [k,...result.ids].entries()){
    const u=subject(s,id);
    check(!u.dead&&u.kind!=='object'&&u.place===a.place&&key(positions[i])===key(u.position));
  }
  if(['cause-fear','command'].includes(d.id))
    for(let i=1;i<positions.length;i++)for(let j=1;j<i;j++)check(distance(positions[i],positions[j])<=30);
  if(d.id==='hex')check(['str','dex','con','int','wis','cha'].includes(a.ability));
  if(d.id==='compelled-duel'){
    check(a.alliesReviewed===true&&Array.isArray(a.allies)&&a.allies.every(id=>id!==k&&subject(s,id))&&
      !s.effects.some(r=>r.spell===d.id&&r.target===q.targets[0]&&r.caster!==k&&C.inTime(s,r)));
  }
  const movement=d.id==='thorn-whip'?pull(s,a,q.targets[0],user.position):null;
  const targets=result.ids.map(id=>facts(d,s,a,id,scene));
  if(d.id==='command'&&targets.length>1){
    // A turn serial identifies a single active subject. Preserve every
    // separately approved turn and disallow a hidden extra recipient.
    check(equal(Object.keys(a.recipients).sort(),[...result.ids].sort())&&
      new Set(result.ids.map(id=>a.recipients[id].nextTurn)).size===targets.length);
  }
  const observers=d.sides?A.validate(s,q,result)??null:null;
  return structuredClone({ids:q.targets,reference:a,result,stats,level,targets,positions,movement,observers,
    start:s.clock,turn:s.turnNo});
}
function melee(s,c,d,p,die,scene){
  const k=c.targets[0],u=s.units[k],advantage=Number(!!p.targets[0].metal);
  const e=A.attackOnly(s,s.last.choice,{...p.stats,melee:true,scene},p.result,die,advantage);
  if(!e.attack.passes)return [e];
  const n=d.level?c.rank+2:count(p.level);
  const part={type:d.type,...dice(die,d.sides,n,0,e.attack.crit)};
  A.damage(s,e,part,{crit:e.attack.crit,magical:true,auraScene:scene},die);
  if(!u.dead&&d.id==='shocking-grasp')s.effects.push({spell:d.id,caster:c.actor,target:k,rank:0,
    instance:c.instance,concentration:false,start:s.clock,until:null,through:p.reference.nextTargetTurn-1});
  if(!u.dead&&p.movement?.path.length){
    const {path,carried}=p.movement;
    const from=u.position;
    force(s,{moves:[{id:k,path}]},[{id:k,test:{passes:false}}]);
    check(key(u.position)===key(path.at(-1)));
    for(const name of carried)s.units[name].position={...u.position};
    e.pulled=distance(from,u.position);
  }
  return [e];
}
function missiles(s,c,die,scene){
  const groups=new Map();
  for(const k of c.targets)groups.set(k,(groups.get(k)??0)+1);
  const rows=[...groups].map(([id,n])=>({id,n,ward:H.guard(s,c.actor,id,die,scene)}));
  H.hostile(s,c.actor,c.targets);
  const dmg=dice(die,4,1,1);
  for(const r of rows)if(!r.ward||r.ward.passes){
    const parts=Array.from({length:r.n},()=>({type:'force',...dmg}));
    Object.assign(r,E.impact(s,r.id,{kind:'magic-missile',parts},die,scene));
  }
  return rows;
}
function afflict(s,c,d,p,die,scene,base){
  const a=p.reference;
  const rows=c.targets.map((id,i)=>{
    const ward=H.guard(s,c.actor,id,die,scene);
    if(ward&&!ward.passes)return {id,ward};
    if(p.targets[i].immune)return {id,immune:true};
    const save=H.save(s,id,d.save.slice(0,3),p.stats.dc,die,scene,d.condition?[d.condition]:[]);
    return {id,save,ward};
  });
  H.hostile(s,c.actor,c.targets);
  for(const event of rows){
    if(!event.save||event.save.passes)continue;
    const k=event.id,u=s.units[k],r={...base,target:k,ability:d.save.slice(0,3)};
    if(d.condition){
      if(C.immunities(s,k).has(d.condition)||C.prevents(s,k,d.condition,true)){event.immune=true;continue}
      Object.assign(r,{condition:d.condition,conditionId:d.id+'-'+c.instance+'-'+k});
    }
    if(d.id==='command')Object.assign(r,{word:a.word,through:a.recipients[k].nextTurn,
      ...(a.word==='custom'?{ruling:a.rulings?.[k]??a.ruling}:{})});
    if(d.id==='compelled-duel')r.allies=[...a.allies];
    if(d.id==='tashas-hideous-laughter'){
      if(!C.list(s,k).some(x=>x.kind==='prone')&&!C.immunities(s,k).has('prone'))
        (u.conditions??=[]).push({id:'prone-'+c.instance+'-'+k,kind:'prone'});
      if(s.casters[k])Focus.release(s,k);
    }
    s.effects.push(r);
    if(d.id==='tashas-hideous-laughter'&&k===c.actor)Focus.release(s,k);
    event.applied=true;
  }
  return rows;
}
function resolve(s,c,d,p,die,scene){
  if(d.sides)return melee(s,c,d,p,die,scene);
  if(d.id==='magic-missile')return missiles(s,c,die,scene);
  const a=p.reference,k=c.targets[0]??c.actor,seconds=duration(d,c.rank);
  const r={spell:d.id,caster:c.actor,target:k,instance:c.instance,rank:c.rank,dc:p.stats.dc,
    concentration:H.focused.has(d.id),start:s.clock,until:seconds?s.clock+seconds:null};
  if(r.concentration)check(!s.effects.some(e=>e.caster===c.actor&&e.concentration&&C.inTime(s,e)));
  if(d.template==='combat-save')return afflict(s,c,d,p,die,scene,r);
  if(d.casting==='reaction'){
    r.through=a.nextCasterTurn-Number(d.id==='shield');
    if(d.id==='absorb-elements')r.element=a.impact.element;
    s.effects.push(r);
    return [E.settle(s,die,scene)];
  }
  if(H.mark(d.id)){
    const ward=H.guard(s,c.actor,k,die,scene);
    H.hostile(s,c.actor,[k]);
    if(ward&&!ward.passes)return [{id:k,ward}];
    if(d.id==='hex')r.ability=a.ability;
  }
  if(d.id==='armor-of-agathys'){
    if(s.units[k].speechTemp!==undefined)require('../../spell-levels/3/motivational-speech.cjs').replace(s,k);
    s.effects=s.effects.filter(x=>x.spell!==d.id||x.target!==k);
    s.units[k].temp=r.remaining=c.rank*5;
  }
  s.effects.push(r);
  return [{id:k,applied:true}];
}
function build(definition,lookup){
  check(typeof lookup==='function'&&definition&&typeof definition==='object'&&!isProxy(definition)&&
    Object.getPrototypeOf(definition)===Object.prototype);
  const keys=Reflect.ownKeys(definition);
  const d=definitions.find(row=>Object.keys(row).length===keys.length&&Object.keys(row).every(k=>{
    const f=Object.getOwnPropertyDescriptor(definition,k);
    return f?.enumerable===true&&Object.hasOwn(f,'value')&&f.value===row[k];
  }));
  check(d);
  function bind(s,q,scene,materials,g,debit){
    check(q.revision===s.revision&&g.id===d.id&&g.rank===q.rank&&g.pool===debit.pool&&int(g.dc)&&int(g.attack));
    const stats={attack:g.attack,dc:g.dc,ability:g.stat??null};
    return {result:inspect(d,lookup,s,q,scene,stats)};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===d.id&&!after.last.local&&before.sceneStamp===after.sceneStamp&&before.clock===after.clock&&
      equal(result,inspect(d,lookup,before,after.last.choice,scene,result.stats)));
    const out=structuredClone(after);
    out.last.events=resolve(out,c,d,result,series(out.last.rolls,draw),{...scene,revision:out.revision});
    out.last.local={id:c.id,instance:c.instance};
    return out;
  }
  return Object.freeze({id:d.id,level:d.level,kind:'local-effect',spec:(r,g)=>spec(d,r,g),bind,finish});
}
const {open,reactionChoice,decline,attack,hit,transfer,duelMove,endTurn,order}=E;
module.exports=Object.freeze({definitions,build,open,reactionChoice,decline,attack,hit,transfer,walk:H.walk,duelMove,endTurn,order});
