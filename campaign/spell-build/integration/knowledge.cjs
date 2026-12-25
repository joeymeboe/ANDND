'use strict';
// 2014 PHB. Only the canonical table supplies mechanics. A decision names
// a private, scene-bound approval. It cannot nominate a witness or a fact.
const {isDeepStrictEqual:equal,types:{isProxy}}=require('node:util');
const {createHash}=require('node:crypto');
const {check,subject,choice,stamp}=require('../../spell-rulings/host.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {present}=require('../../spell-rulings/knowledge.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const C=require('../../spell-engine/conditions.cjs');
const int=Number.isSafeInteger;
const definitions=Object.freeze([
  {id:'friends',level:0,template:'social',page:244,range:'self',components:'SM',
    material:'makeup',seconds:60,focus:true},
  {id:'light',level:0,template:'writing-and-light',page:255,range:'touch',components:'VM',
    material:'firefly-or-phosphorescent-moss',seconds:3600,save:'dexterity'},
  {id:'message',level:0,template:'communication',page:259,range:120,components:'VSM',
    material:'copper-wire',seconds:6},
  {id:'animal-friendship',level:1,template:'social',page:212,range:30,components:'VSM',
    material:'morsel-of-food',seconds:86400,save:'wisdom',scales:true},
  {id:'charm-person',level:1,template:'social',page:221,range:30,components:'VS',
    seconds:3600,save:'wisdom',scales:true},
  {id:'comprehend-languages',level:1,template:'communication',page:224,range:'self',components:'VSM',
    material:'soot-and-salt',seconds:3600,ritual:true},
  {id:'detect-evil-and-good',level:1,template:'detection',page:231,range:'self',components:'VS',
    seconds:600,focus:true},
  {id:'detect-poison-and-disease',level:1,template:'detection',page:231,range:'self',components:'VSM',
    material:'yew-leaf',seconds:600,focus:true,ritual:true},
  {id:'disguise-self',level:1,template:'social',page:233,range:'self',components:'VS',seconds:3600},
  {id:'find-familiar',level:1,template:'companion',page:240,range:10,components:'VSM',casting:'hour',
    material:'incense-charcoal-herbs',copper:1000,consume:true,seconds:0,ritual:true},
  {id:'identify',level:1,template:'writing-and-light',page:252,range:'touch',components:'VSM',
    casting:'minute',material:'pearl',copper:10000,seconds:0,ritual:true},
  {id:'illusory-script',level:1,template:'writing-and-light',page:252,range:'touch',components:'SM',
    casting:'minute',material:'lead-based-ink',copper:1000,consume:true,seconds:864000,ritual:true},
  {id:'speak-with-animals',level:1,template:'communication',page:277,range:'self',components:'VS',
    seconds:600,ritual:true},
  {id:'unseen-servant',level:1,template:'companion',page:284,range:60,components:'VSM',
    material:'string-and-wood',seconds:3600,ritual:true}
].map(d=>Object.freeze({...d,source:'phb'})));
function spec(d,row){
  const range=typeof d.range==='number'?['point','feet',d.range]:['point',d.range,null];
  const duration={0:['instant',null,null],6:['timed','round',1],60:['timed','minute',1],
    600:['timed','minute',10],3600:['timed','hour',1],86400:['timed','hour',24],
    864000:['timed','day',10]}[d.seconds];
  check(row.id===d.id&&row.level===d.level&&row.page===d.page&&row.source===d.source&&
    equal(row.range,range)&&equal(row.duration,[duration])&&equal(row.casting,[[1,d.casting??'action']])&&
    equal(row.components,[...d.components])&&equal(row.saves,d.save?[d.save]:undefined)&&
    row.costCp===d.copper&&!!row.consumes===!!d.consume&&row.tags.includes('ritual')===!!d.ritual&&
    row.tags.includes('higher-slot')===!!d.scales&&row.tags.includes('concentration')===!!d.focus);
  const component={verbal:d.components.includes('V'),somatic:d.components.includes('S')};
  if(d.material)component.material={id:d.material,minCopper:d.copper??0,consume:!!d.consume};
  return {local:true,target:{kind:'local'},focus:!!d.focus,seconds:d.seconds,component};
}
function physical(d,s,k,components){
  if(!d.copper)return;
  const p=s.casters[k];
  check(components.method==='item'&&components.consume===!!d.consume&&p.components.items.some(i=>
    i.id===components.itemId&&i.owner===k&&i.type===d.material&&i.quantity>0&&i.copper>=d.copper));
  // A focus can replace the feather but never the priced pearl.
  if(d.id==='identify')require('../../../game/spell-components.js').plan(p,{material:{id:'owl-feather'}});
}
const hash=x=>createHash('sha256').update(JSON.stringify(x,(_,v)=>
  !v||typeof v!=='object'||Array.isArray(v)?v:Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])))).digest('hex');
function family(d){
  switch(d.template){
    case 'companion':return require('./knowledge-companions.cjs');
    case 'social':return require('./knowledge-social.cjs');
    case 'writing-and-light':return require('./knowledge-objects.cjs');
    case 'communication':case 'detection':return require('./knowledge-senses.cjs');
    default:check(false);
  }
}
function build(definition,lookup){
  check(typeof lookup==='function'&&definition&&typeof definition==='object'&&!isProxy(definition)&&
    Object.getPrototypeOf(definition)===Object.prototype);
  const keys=Reflect.ownKeys(definition);
  const d=definitions.find(row=>keys.length===Object.keys(row).length&&Object.keys(row).every(k=>{
    const field=Object.getOwnPropertyDescriptor(definition,k);
    return field?.enumerable===true&&Object.hasOwn(field,'value')&&field.value===row[k];
  }));
  check(d);
  const rule=family(d);
  function inspect(s,q,scene,stats){
    const actor=q.actor,u=subject(s,actor),prior=s.interrupt?.choice;
    check(q.id===d.id&&actor===s.turn.active&&int(q.rank)&&q.rank>=d.level&&q.rank<=(d.level?7:0)&&
      (!prior||equal(prior,q))&&q.revision===(prior?.revision??s.revision)&&
      ['point','condition','boost','ready'].every(k=>!Object.hasOwn(q,k))&&
      int(s.clock)&&s.clock>=0&&int(s.clock+d.seconds)&&scene.revision===s.revision&&
      stamp(s.sceneStamp)&&scene.id===u.place&&s.places?.[u.place]?.authorized===true&&
      present(s,actor)&&!u.dead&&u.hp>0&&scene.known(actor,actor)&&
      scene.entities.some(t=>t.id===actor&&key(t.position)===key(u.position)));
    const a=choice(lookup(s,actor),q.decision);
    check(a.reviewed===true&&a.actor===actor&&a.spell===d.id&&a.rank===q.rank&&
      (a.revision===q.revision||a.revision===s.revision)&&a.stamp===s.sceneStamp&&a.place===scene.id&&
      equal(q.targets,a.subjects)&&new Set(q.targets).size===q.targets.length&&
      q.targets.every(k=>present(s,k)&&subject(s,k).place===a.place));
    const data=rule.inspect(d,{s,q,a,scene,stats});
    const {revision,...terms}=a;
    // Keep the original private decision fixed over a long cast. Geometry,
    // eligibility and the live result are rechecked by progress() before pay.
    const reference=hash([q.decision,terms,stats,u.position]);
    const seal=hash([reference,s.clock,data]);
    return {result:{ids:q.targets.slice(),reference,seal,stats},data};
  }
  function bind(s,q,scene,components,g,debit){
    check(q.revision===s.revision&&g.id===d.id&&g.rank===q.rank&&g.pool===debit.pool&&
      int(g.attack)&&int(g.dc)&&g.dc>0);
    physical(d,s,q.actor,components);
    const {result}=inspect(s,q,scene,{dc:g.dc,attack:g.attack,ability:g.stat??null});
    return {result};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===d.id&&!after.last.local&&after.sceneStamp===before.sceneStamp&&
      after.clock-before.clock===(before.pending?.remaining??0));
    // For a completed field cast the final inspection ran after elapse and
    // before debit. Preserve the old balance and physical inputs for review.
    const frame=before.pending?{...after,revision:before.revision,casters:before.casters,
      turn:before.turn,pending:before.pending}:before;
    const proof=inspect(frame,after.last.choice,scene,result.stats);
    check(equal(proof.result,result));
    const out=structuredClone(after);
    if(d.focus)check(!out.effects.some(r=>r.caster===c.actor&&r.concentration&&C.inTime(out,r)));
    const events=rule.apply(d,out,c,structuredClone(proof.data),series(out.last.rolls,draw),
      {...scene,revision:out.revision});
    check(Array.isArray(events));
    out.last.events=events;
    out.last.local={id:d.id,instance:c.instance};
    return out;
  }
  return Object.freeze({id:d.id,level:d.level,kind:'local-effect',spec:row=>spec(d,row),bind,finish,
    ...rule.hooks(d)});
}
module.exports=Object.freeze({definitions,build});
