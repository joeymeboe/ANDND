'use strict';
// 2014 rules. These data-only entries can travel through the compiler.
// The executable hooks and private review table stay on the host.
const {isDeepStrictEqual:equal,types:{isProxy}}=require('node:util');
const {check,choice,stamp,subject}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const {count}=require('../../spell-engine/cantrips.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const C=require('../../spell-engine/conditions.cjs');
const Events=require('./riders-events.cjs');
const int=Number.isSafeInteger;
const definitions=Object.freeze([
  {id:'produce-flame',level:0,template:'held-light',page:269,casting:'action',components:'VS',
    seconds:600,type:'fire',sides:8,range:30},
  {id:'ensnaring-strike',level:1,template:'armed-hit',page:237,casting:'bonus',components:'V',
    seconds:60,hit:'any',save:'strength',type:'piercing',sides:6,scales:true},
  {id:'hail-of-thorns',level:1,template:'armed-hit',page:249,casting:'bonus',components:'V',
    seconds:60,hit:'ranged',save:'dexterity',type:'piercing',sides:10,scales:true},
  {id:'hellish-rebuke',level:1,template:'damage-reaction',page:250,casting:'reaction',components:'VS',
    seconds:0,range:60,save:'dexterity',type:'fire',sides:10,scales:true},
  {id:'searing-smite',level:1,template:'armed-hit',page:274,casting:'bonus',components:'V',
    seconds:60,hit:'melee',save:'constitution',type:'fire',sides:6,scales:true},
  {id:'thunderous-smite',level:1,template:'armed-hit',page:282,casting:'bonus',components:'V',
    seconds:60,hit:'melee',save:'strength',type:'thunder',sides:6,extra:2,objects:true},
  {id:'witch-bolt',level:1,template:'sustained-attack',page:289,casting:'action',components:'VSM',
    seconds:60,range:30,type:'lightning',sides:12,scales:true},
  {id:'wrathful-smite',level:1,template:'armed-hit',page:289,casting:'bonus',components:'V',
    seconds:60,hit:'melee',save:'wisdom',type:'psychic',sides:6,extra:1,objects:true}
].map(row=>Object.freeze({...row,source:'phb'})));

function spec(d,row){
  const range=d.range&&d.level?['point','feet',d.range]:['point','self',null];
  const duration=d.seconds?['timed','minute',d.seconds/60]:['instant',null,null];
  const focus=d.seconds===60;
  check(row.id===d.id&&row.level===d.level&&row.source===d.source&&row.page===d.page&&
    equal(row.casting,[[1,d.casting]])&&equal(row.components,[...d.components])&&
    equal(row.range,range)&&equal(row.duration,[duration])&&!row.costCp&&!row.consumes&&
    equal(row.damageTypes,[d.type])&&equal(row.saves,d.save?[d.save]:undefined)&&
    equal(row.attack,d.casting==='action'?['R']:undefined)&&row.tags.includes('concentration')===focus&&
    row.tags.includes('higher-slot')===!!d.scales);
  const component={verbal:true,somatic:d.components.includes('S')};
  if(d.components.includes('M'))component.material={id:'lightning-struck-twig'};
  return {local:true,target:{kind:'local'},component,focus,seconds:d.seconds};
}
function inspect(d,lookup,s,q,scene,stats){
  const {revision,...a}=choice(lookup(s,q.actor),q.decision),prior=s.interrupt?.choice;
  check(q.id===d.id&&int(q.rank)&&q.rank>=d.level&&q.rank<=(d.level?7:0)&&
    q.condition===undefined&&q.ready===undefined&&q.point===undefined&&
    (!prior||equal(prior,q))&&q.revision===(prior?.revision??s.revision)&&
    (revision===q.revision||revision===s.revision)&&a.actor===q.actor&&a.spell===d.id&&
    a.reviewed===true&&a.rank===q.rank&&equal(a.subjects,q.targets)&&
    stamp(a.stamp)&&a.stamp===s.sceneStamp&&scene.id===a.place&&scene.revision===s.revision&&
    s.places?.[a.place]?.authorized===true&&int(s.clock)&&s.clock>=0&&int(s.clock+d.seconds));
  if(d.casting==='reaction'){
    const hit=a.damage,prompt=s.turn.prompt;
    check(hit?.target===q.actor&&int(hit.amount)&&hit.amount>0&&hit.source===q.targets[0]&&
      hit.event===q.trigger&&int(hit.event)&&hit.event>0&&!C.traits(s,q.actor).blinded&&
      (prior||prompt?.kind==='reaction'&&prompt.event===hit.event&&prompt.actor===q.actor));
  }else check(q.actor===s.turn.active);
  const hold=d.id==='produce-flame'&&!q.targets.length;
  check(q.targets.length===(d.hit||hold?0:1));
  const level=s.casters[q.actor].characterLevel;
  if(!d.level)count(level);
  if(d.hit||d.id==='witch-bolt'||hold)check(int(s.turnNo)&&s.turnNo>=0);
  const aim=Events.measure(d,s,q.actor,q.targets,scene);
  const formula=d.casting==='reaction'?{dc:stats.dc,save:{ability:'dex',half:true},
    damage:{type:d.type,sides:d.sides,count:q.rank+1}}:null;
  if(formula)Saves.validate(s,q,formula,aim);
  const auras=q.targets.length&&Saves.hasAuras(s)?
    Saves.measure(s,formula??{damage:{type:d.type}},aim,scene):null;
  return structuredClone({ids:q.targets,reference:a,stats,aim,formula,auras,level,
    start:s.clock,turn:s.turnNo??null});
}
function resolve(d,s,c,p,die,scene){
  const k=c.actor,target=c.targets[0];
  if(p.formula)return Saves.apply(s,{actor:k,id:d.id},p.formula,p.aim,die,scene);
  if(d.level)check(!s.effects.some(r=>r.caster===k&&r.concentration&&C.inTime(s,r)));
  else s.effects=s.effects.filter(r=>r.spell!==d.id||r.caster!==k);
  const link={spell:d.id,rank:c.rank,caster:k,target:target??k,instance:c.instance,
    start:s.clock,until:s.clock+d.seconds,concentration:d.level===1};
  if(d.hit){
    s.effects.push({...link,armed:true,dc:p.stats.dc});
    return [];
  }
  if(!target){
    s.effects.push({...link,stats:p.stats,heldTurn:s.turnNo});
    return [];
  }
  // Attach the arc only on a real hit. Concentration can still be lost
  // during the ensuing packet (for example through a shared injury).
  const event=Events.shoot(d,s,k,p.aim,p.stats,p.level,c.rank,die,scene,()=>{
    if(d.level)s.effects.push({...link,lastUse:s.turnNo});
  });
  if(d.level&&subject(s,target).dead)Events.end(s,link);
  return [event];
}
function build(definition,lookup){
  check(typeof lookup==='function'&&definition&&typeof definition==='object'&&!isProxy(definition)&&
    Object.getPrototypeOf(definition)===Object.prototype);
  const keys=Reflect.ownKeys(definition);
  const d=definitions.find(row=>keys.length===Object.keys(row).length&&Object.keys(row).every(key=>{
    const field=Object.getOwnPropertyDescriptor(definition,key);
    return field?.enumerable===true&&Object.hasOwn(field,'value')&&field.value===row[key];
  }));
  check(d);
  function bind(s,q,scene,components,grant,debit){
    check(s.revision===q.revision&&grant.id===d.id&&grant.rank===q.rank&&grant.pool===debit.pool&&
      int(grant.dc)&&grant.dc>0&&int(grant.attack));
    return {result:inspect(d,lookup,s,q,scene,{dc:grant.dc,attack:grant.attack,ability:grant.stat??null})};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===d.id&&!after.last.local&&before.clock===after.clock&&before.sceneStamp===after.sceneStamp&&
      equal(result,inspect(d,lookup,before,after.last.choice,scene,result.stats)));
    const out=structuredClone(after);
    out.last.events=resolve(d,out,c,result,series(out.last.rolls,draw),{...scene,revision:c.instance});
    out.last.local={id:d.id,instance:c.instance};
    return out;
  }
  return Object.freeze({id:d.id,level:d.level,kind:'local-effect',spec:row=>spec(d,row),bind,finish,
    ...Events.hooks(d)});
}
module.exports=Object.freeze({definitions,build});
