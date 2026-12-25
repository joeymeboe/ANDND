'use strict';
// Private, reviewed choices for PHB 2014 buffs. The shared decision engine
// owns access, payment, concentration replacement and interrupt timing.
const {isDeepStrictEqual:equal,types:{isProxy}}=require('node:util');
const {check,choice,stamp,subject}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const World=require('../../spell-world/targets.cjs');
const C=require('../../spell-engine/conditions.cjs');
const E=require('./durations-events.cjs');
const definitions=require('./durations-data.cjs');
const int=Number.isSafeInteger;

function spec(d,row){
  const duration=d.seconds===null?['round',1]:d.seconds>=3600?['hour',d.seconds/3600]:['minute',d.seconds/60];
  check(row.id===d.id&&row.level===d.level&&row.source===d.source&&row.page===d.page&&
    equal(row.casting,[[1,d.bonus?'bonus':'action']])&&equal(row.components,[...d.components])&&
    equal(row.range,['point',d.range,d.range==='feet'?30:null])&&equal(row.duration,[['timed',...duration]])&&
    !row.costCp&&row.consumes===d.consume&&!row.attack&&!row.saves&&!row.damageTypes&&
    row.tags.includes('concentration')===!!d.focus&&row.tags.includes('higher-slot')===!!d.scales);
  const component={verbal:d.components.includes('V'),somatic:true};
  if(d.material)component.material={id:d.material};
  if(d.consume)component.material={alternatives:['holy-water','powdered-silver-and-iron']
    .map(id=>[{id,quantity:1,minCopper:0,consume:true}])};
  return {local:true,target:{kind:'local'},component,focus:!!d.focus,seconds:d.seconds??6};
}
function inspect(d,lookup,s,q,scene,stats){
  const {revision,...a}=choice(lookup(s,q.actor),q.decision),prior=s.interrupt?.choice;
  check(q.id===d.id&&q.actor===s.turn.active&&int(q.rank)&&q.rank>=d.level&&q.rank<=(d.level?7:0)&&
    q.condition===undefined&&q.ready===undefined&&q.point===undefined&&
    (!prior||equal(prior,q))&&q.revision===(prior?.revision??s.revision)&&
    (revision===q.revision||revision===s.revision)&&a.rank===q.rank&&a.spell===d.id&&
    a.actor===q.actor&&a.reviewed===true&&equal(a.subjects,q.targets)&&stamp(a.stamp)&&
    a.stamp===s.sceneStamp&&scene.id===a.place&&scene.revision===s.revision&&
    s.places?.[a.place]?.authorized===true&&int(s.clock)&&s.clock>=0&&int(s.clock+d.seconds));
  if(d.seconds===null||d.id==='heroism'||d.id==='expeditious-retreat')check(int(s.turnNo)&&s.turnNo>=0);
  if(d.seconds===null)check(int(a.nextCasterTurn)&&a.nextCasterTurn>s.turnNo);
  if(d.range==='touch')check(a.touch===true);
  const self=d.range==='self'||d.id==='shillelagh';
  const target=self?{kind:'self',range:0}:{kind:'creature',range:d.range==='feet'?30:5,
    sight:false,max:d.group?q.rank:1};
  const {positions,result}=World.bind(scene,q.actor,target,q.targets);
  for(const [i,k] of [q.actor,...result.ids].entries()){
    const u=subject(s,k);
    check(u.place===a.place&&!u.dead&&u.kind!=='object'&&key(u.position)===key(positions[i]));
    if(i&&d.willing)check(a.willing===true&&u.willing===true);
  }
  const k=result.ids[0],u=s.units[k],facts={};
  switch(d.id){
    case 'true-strike':check(k!==q.actor);break;
    case 'shillelagh':{
      const item=s.casters[k].components.items.find(i=>i.id===a.item);
      check(stamp(a.instance)&&['club','quarterstaff'].includes(item?.weapon)&&
        E.held(s,{caster:k,item:a.item,serial:a.instance,weapon:item.weapon}));
      facts.weapon=item.weapon;
      break;
    }
    case 'mage-armor':facts.armor=E.baseArmor(u);break;
    case 'false-life':facts.pool=E.pool(s,k,a.temp?.[k]);break;
    case 'heroism':
      check(!s.effects.some(r=>r.spell===d.id&&r.caster!==q.actor&&result.ids.includes(r.target)&&C.inTime(s,r)));
      break;
    case 'expeditious-retreat':
      check(typeof a.dash==='boolean');
      if(a.dash)facts.dash=E.allowance(s,k);
      break;
    case 'protection-from-evil-and-good':
      check(!s.effects.some(r=>r.spell===d.id&&r.caster!==q.actor&&r.target===k&&C.inTime(s,r)));
      facts.existing=E.conditions(s,k);
      break;
  }
  return structuredClone({ids:q.targets,subjects:result.ids,positions,reference:a,stats,
    facts,start:s.clock,turn:s.turnNo??null});
}
function apply(d,s,c,p,die){
  const {reference:a,facts,stats}=p;
  if(d.focus)check(!s.effects.some(r=>r.caster===c.actor&&r.concentration&&C.inTime(s,r)));
  if(d.id==='shillelagh')s.effects=s.effects.filter(r=>r.spell!==d.id||r.caster!==c.actor);
  return p.subjects.map(target=>{
    const r={spell:d.id,caster:c.actor,target,instance:c.instance,rank:c.rank,concentration:!!d.focus,
      start:s.clock,until:d.seconds===null?null:s.clock+d.seconds};
    const event={id:target};
    if(d.seconds===null)r.through=a.nextCasterTurn;
    if(d.id==='shillelagh')Object.assign(r,{item:a.item,serial:a.instance,weapon:facts.weapon,...stats});
    if(d.id==='protection-from-evil-and-good')r.existing=facts.existing;
    if(d.id==='heroism')Object.assign(r,{amount:Math.max(0,stats.mod),lastTurn:s.turnNo});
    if(d.id==='expeditious-retreat'&&a.dash)event.dash=E.dash(s,target);
    if(d.id==='false-life'){
      const roll=dice(die,4,1,4+5*(c.rank-1));
      event.temporary={...roll,choice:facts.pool.choice};
      if(facts.pool.choice==='keep')return event;
      E.grant(s,r,roll.sum);
    }
    s.effects.push(r);
    return event;
  });
}
function build(definition,lookup){
  check(typeof lookup==='function'&&definition&&typeof definition==='object'&&!isProxy(definition)&&
    Object.getPrototypeOf(definition)===Object.prototype);
  const keys=Reflect.ownKeys(definition);
  const d=definitions.find(row=>keys.length===Object.keys(row).length&&Object.keys(row).every(k=>{
    const f=Object.getOwnPropertyDescriptor(definition,k);
    return f?.enumerable===true&&Object.hasOwn(f,'value')&&f.value===row[k];
  }));
  check(d);
  function bind(s,q,scene,components,grant,debit){
    check(s.revision===q.revision&&grant.id===d.id&&grant.rank===q.rank&&grant.pool===debit.pool);
    let stats=null;
    if(d.id==='heroism'||d.id==='shillelagh'){
      const prof=s.casters[q.actor].proficiency;
      check(int(grant.attack)&&int(prof)&&['int','wis','cha'].includes(grant.stat));
      stats={ability:grant.stat,mod:grant.attack-prof};
    }
    return {result:inspect(d,lookup,s,q,scene,stats)};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===d.id&&!after.last.local&&before.clock===after.clock&&before.sceneStamp===after.sceneStamp&&
      equal(result,inspect(d,lookup,before,after.last.choice,scene,result.stats)));
    const out=structuredClone(after);
    out.last.events=apply(d,out,c,result,series(out.last.rolls,draw));
    out.last.local={id:d.id,instance:c.instance};
    return out;
  }
  return Object.freeze({id:d.id,level:d.level,kind:'local-effect',spec:row=>spec(d,row),bind,finish,
    ...require('./durations-follow.cjs').hooks(d)});
}
module.exports=Object.freeze({definitions,build});
