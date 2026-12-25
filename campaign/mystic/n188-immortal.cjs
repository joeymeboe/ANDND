'use strict';
const A=require('./n184-awakened.cjs'),B=require('./n188-body.cjs'),{X}=A;
const {key,fields,check,integer}=require('../rules-expansion/record.cjs');
const R=require('../spell-engine/rolls.cjs'),G=require('../spell-world/geometry.cjs');
const {same,pos}=require('./n147-footprint.cjs');
const forms=require('../character-build/mystic/ua-powers/immortal.cjs').find(d=>d.id==='bestial-form').modes.filter(m=>m.traits).map(m=>m.id);
const gear=['ethereal-weapon','lethal-strike','augmented-weapon','exp-energy-infusion','exp-psychic-bond'];
const react=['iron-hide','adaptive-shield','sudden-shift'];
const targets=['bestial-claws','venom-strike','toppling-shift','environmental-adaptation','energy-adaptation','restore-health','restore-life','exp-transfusion','exp-souleater'];
const modes=[...forms,...gear,...targets,...react,'feat-of-strength','rapid-step','agile-defense','surge-of-speed','miniature-form',
  'ogre-form','steel-hide','exp-deadly-precision','exp-blood-frenzy','surge-of-action','brute-strike'];
const focuses=['adaptive-body','celerity','giant-growth','iron-durability','psionic-weapon',
 'exp-crimson-harvest','exp-draconic-might','exp-psionic-throwing','exp-soul-reaper','exp-titanic-presence'];
const element=['fire','cold','acid','lightning','thunder'];
function space(ctx,s,k,o){
 const u=s.units[k],p=u.position,view=ctx.P.footprint(s,k,5);
 check(o.spaceApproved===true&&o.clearanceFeet>=10&&integer(o.clearanceFeet,10,1000)&&u.size==='medium'&&
   Array.isArray(o.cells)&&o.cells.length===3&&new Set(o.cells.map(G.key)).size===3&&view);
 const room=ctx.layout.rooms.find(r=>r.id===u.place);
 const points=[p,...o.cells];
 check(new Set(points.map(c=>c.q)).size===2&&new Set(points.map(c=>c.r)).size===2);
 for(const c of o.cells){
  fields(c,['q','r'],['z']);check((c.z??0)===(p.z??0)&&view.empty.some(v=>same(v,c))&&
    room.links.some(e=>e.walk&&same(e.from,p)&&same(e.to,c)));
 }
 return o.cells.map(pos);
}
function defense(ctx,s,k,o,p){
 const m=p.mode,g=o.trigger,u=s.units[k],v=s.units[g.source];
 check(X.available(s,k)&&key(g.id)&&g.actor===k&&g.revision===s.revision&&g.pending===true&&g.approved===true&&
   g.source===s.active&&g.source!==k&&X.active(s,g.source)&&v.place===u.place&&!s.school.parries.includes(g.id));
 let to,attack;
 if(m==='adaptive-shield'){
  fields(g,['id','actor','source','revision','approved','pending','amount','type']);
  check(element.includes(g.type)&&integer(g.amount,1,100000)&&!u.regrowth);
 }else{
  fields(g,['id','actor','source','revision','approved','pending','profile','prior']);
  attack=v.measuredAttack;
  check(attack?.approved===true&&attack.single===true&&attack.id===g.profile&&key(g.profile)&&X.near(s,k,g.source,attack.feet)&&
    integer(attack.mod,-10,30)&&integer(attack.flat,-10,30)&&integer(attack.die,2,20)&&
    ['slashing','bludgeoning','piercing'].includes(attack.type)&&integer(g.prior,1,20)&&
    R.resolve({kind:'attack',mod:attack.mod,dc:B.body(s,k).ac},()=>g.prior).passes);
  if(m==='sudden-shift'){
    check(!s.seats[k].trail&&!B.get(s,k,'ogre-form')&&o.pathApproved===true);
    to=X.path(s,k,[o.to],5,ctx.layout,ctx.P).points[0];
  }
 }
 return {choice:{...(to?{to}:{}),type:attack?.type??g.type},run(draw){
  s.school.parries.push(g.id);
  if(to){u.position=to;return {miss:true,to,provoke:false}}
  A.record(s,k,p,[k],{type:attack?.type??g.type});
  if(attack){
   const hit=R.resolve({kind:'attack',mod:attack.mod,dc:B.body(s,k).ac},()=>g.prior);
   if(!hit.passes)return {hit};
   const roll=R.dice(draw,attack.die,1,attack.flat,hit.crit);
   return {hit,roll,...X.harm(s,g.source,k,attack.type,Math.max(0,roll.sum),false,draw,ctx.checkFocus)};
  }
  return X.harm(s,g.source,k,g.type,g.amount,false,draw,ctx.checkFocus);
 }};
}
function prepare(ctx,s,o,p){
 const m=p.mode,k=o.actor,u=s.units[k],a=s.seats[k],focus=p.kind==='focus',e=p.info.effect;
 if(!(focus?focuses.includes(p.id):modes.includes(m)))return A.prepare(ctx,s,o,p);
 const item=gear.includes(m)||focus&&p.id==='psionic-weapon',base=['kind','actor','revision','id','mode','cost','verified','allowed'];
 const extras={'ogre-form':['spaceApproved','clearanceFeet','cells'],'restore-health':['condition','removalApproved'],
  'restore-life':['revivalApproved'],'energy-adaptation':['type'],'exp-energy-infusion':['type'],'surge-of-action':['choice'],
  'sudden-shift':['to','pathApproved']};
 if(item)base.push('target','targetApproved','oneHanded');
 if(targets.includes(m))base.push('target','targetApproved','visible','clear');
 if(react.includes(m))base.push('trigger');
 fields(o,[...base,...extras[m]??[]],['event','dice','recovery','recoveryAllowed','replacing']);
 if(react.includes(m))return defense(ctx,s,k,o,p);
 if(m==='bestial-claws'){
   const [t]=A.targets(ctx,s,o,p,false),d=e.damage;
   check(p.id==='bestial-form'&&p.timing==='action'&&p.info.duration==='instant'&&
     p.info.target.range===5&&e.attack==='melee-weapon'&&d.type==='slashing'&&
     d.sides===10&&integer(p.cost,1,5)&&d.count===p.cost);
   return B.claws(ctx,s,k,t,d);
 }
 const choice={},extra={};
 if(!focus&&['lethal-strike','ethereal-weapon','brute-strike','exp-psychic-bond'].includes(m))check(!B.get(s,k,m));
 if(item){
   check(!u.handsOccupied&&key(o.target)&&o.targetApproved===true&&o.oneHanded===true);
   const held=B.held(ctx,s,k,o.target);extra.item=held.id;choice.item=held.type;
 }
 if(focus){
  check(a.focus!==p.id);
  return {choice,run(){a.focus=p.id;if(item)a.psionicItem=extra.item;return {focus:p.id}}};
 }
 if(o.type!==undefined){check(element.includes(o.type));choice.type=o.type;extra.type=o.type}
 const t=targets.includes(m)?o.target:k,v=s.units[t];
 if(targets.includes(m)){
  check(key(t)&&v&&o.clear===true&&o.visible===true&&o.targetApproved===true&&!v.native&&!v.controller&&
    v.kind!=='object'&&X.seeing(s,ctx.P,k,t,m==='venom-strike'?30:5));
  if(m==='restore-life')check(t!==k&&o.revivalApproved===true&&v.dead===true&&v.hp===0&&!v.noHealing&&
     integer(v.deadAt,Math.max(0,s.clock-60),s.clock)&&v.oldAge===false&&v.vitalPartsIntact===true);
  else check(v.hp&&!v.dead);
  if(e.save)check(t!==k&&Number.isSafeInteger(v.saves?.[e.save]));
  if(m==='restore-health'){
   check(o.removalApproved===true&&e.removeOne.includes(o.condition)&&(v[o.condition]===true||
     o.condition==='poisoned'&&B.get(s,t,'venom-strike')));
   choice.condition=o.condition;
  }
  if(m==='exp-souleater')check(t!==k&&integer(v.ac,1,100)&&!X.ally(s,k,t));
 }
 if(forms.includes(m)){
   check(!B.rows(s,k).some(r=>r.traits)&&p.info.traits.reduce((n,r)=>n+r.price,0)===p.cost);
   extra.traits=e;choice.traits=p.info.traits.map(r=>r.name);
 }
 if(m==='ogre-form'){extra.cells=space(ctx,s,k,o);extra.place=u.place;choice.cells=extra.cells}
 if(m==='miniature-form')check(['small','medium'].includes(u.size));
 if(m==='exp-blood-frenzy')check(!B.get(s,k,m)&&!u.regrowth);
 if(m==='surge-of-action'){check(o.choice==='dash'&&X.speed(s,k)>0);choice.dash=X.speed(s,k)}
 if(m==='exp-deadly-precision')check(B.held(ctx,s,k).type==='spear'&&B.get(s,k,'exp-psychic-bond'));
 return {choice,run(draw){
  if(m==='restore-health'){
    v[o.condition]=false;
    if(o.condition==='poisoned')s.school.rows=s.school.rows.filter(r=>r.mode!=='venom-strike'||!r.targets.includes(t));
    return {removed:o.condition};
  }
  if(m==='restore-life'){
    v.dead=false;v.hp=1;delete v.deadAt;delete v.stable;delete v.pass;delete v.fail;
    if(v.deathSaves)v.deathSaves={success:0,failure:0};
    return {revived:true};
  }
  if(m==='exp-souleater'){
   const hit=X.roll(s,k,{kind:'attack',dc:B.body(s,t).ac,mod:a.attack},t,ctx.P,draw);
   if(!hit.passes)return {hit};
   const roll=R.dice(draw,4,13,0,hit.crit),result=X.harm(s,k,t,'necrotic',roll.sum,false,draw,ctx.checkFocus);
   const refunded=v.hp?0:Math.min(5,a.maxPsi-a.psi);a.psi+=refunded;
   return {hit,roll,...result,refunded};
  }
  if(e.save){
   const save=A.saving(ctx,s,k,t,e.save,draw),r={save};
   if(e.damage){
    const roll=R.dice(draw,e.damage.sides,e.damage.count);
    Object.assign(r,{roll},X.harm(s,k,t,e.damage.type,roll.sum,save.passes,draw,ctx.checkFocus));
    if(m==='exp-transfusion')r.healed=R.healTarget(s,k,Math.floor(r.damage.damage/2));
   }
   if(!save.passes&&v.hp&&e.condition&&!X.immune(s,t,e.condition)){
     if(e.condition==='prone')v.prone=true;else A.record(s,k,p,[t]);
     r.condition=e.condition;
   }
   return r;
  }
  const r={affected:1};
  if(m==='ogre-form')r.temp=u.temp=Math.max(10,u.temp??0);
  if(m==='exp-blood-frenzy'){
   const roll=R.dice(draw,8,1);
   Object.assign(r,{roll},X.harm(s,k,k,'necrotic',roll.sum,false,draw,ctx.checkFocus));
   if(!u.hp)return r;
  }
  const row=A.record(s,k,p,[t],extra);
  if(m==='agile-defense')row.duration='own-start';
  if(m==='surge-of-action'){row.duration='turn-end';row.dash=choice.dash}
  return r;
 }};
}
function witness(ctx,s,o,draw){
 const k=o.actor,a=s.seats[k];
 if(o.kind==='school-traverse'){
  const b=B.body(s,k),u=s.units[k],room=ctx.layout.rooms.find(r=>r.id===u.place);
  check(a&&o.ordinary===true&&o.allowed===true&&o.movementPaid===true&&o.pathApproved===true&&s.active===k&&
    X.active(s,k)&&!a.trail&&!s.school.moved.includes(k)&&!u.prone&&X.speed(s,k)>0&&!B.get(s,k,'ogre-form')&&
    ['climb','swim','fly'].includes(o.travel)&&b[o.travel]>0&&o.safeArrival===true);
  const feet=b[o.travel],area=ctx.P.footprint(s,k,feet);
  check(area&&Array.isArray(o.path)&&integer(o.path.length,1,Math.floor(feet/5)));
  let from=u.position,paid=0;
  for(const to of o.path){
   const edge=room.links.find(e=>same(e.from,from)&&same(e.to,to));
   check(edge&&edge.travel===o.travel&&area.empty.some(p=>same(p,to)));
   paid+=edge.feet;check(paid<=feet);from=to;
  }
  s.school.moved.push(k);u.position=pos(from);return {travel:o.travel,paid};
 }
 if(o.kind==='school-throw'){
  check(a&&o.ordinary===true&&o.allowed===true&&o.attackApproved===true&&s.active===k&&!a.used.includes('action'));
  a.used.push('action');return B.weapon(ctx,s,k,o.target,draw,true);
 }
 if(o.kind==='school-dismiss'){
  check(o.allowed===true&&a&&s.active===k&&X.active(s,k)&&!a.used.includes('bonus')&&B.rows(s,k).some(r=>r.traits));
  a.used.push('bonus');s.school.rows=s.school.rows.filter(r=>!(r.owner===k&&r.traits));return {dismissed:true};
 }
 if(o.kind==='school-environment'){
   const b=B.body(s,k);check(o.allowed===true&&o.verifiedExposure===true&&X.active(s,k));
   if(['extreme-heat','extreme-cold'].includes(o.exposure)){check(b.adapted);return {ignoreExposure:true}}
   check(o.exposure==='water'&&(b.needs||b.breathe.includes('water')));return {breathing:true};
 }
 return A.witness(ctx,s,o,draw);
}
function finish(ctx,s,o,result,draw){
 A.finish(ctx,s,o,result,draw);
 const k=o.actor,u=s.units[k];
 s.school.rows=s.school.rows.filter(r=>!(r.owner===k&&(
   r.duration==='turn-end'&&o.kind==='end'||r.duration==='own-start'&&o.kind==='start'&&s.serial>r.serial||
   r.duration==='long-rest'&&o.kind==='rest'&&o.complete&&o.rest==='long'||r.traits&&u.dead)));
 if(o.kind==='start'&&B.get(s,k,'exp-blood-frenzy')&&u.hp){
  const p=ctx.learned(s,k).profile;
  result.frenzy=u.temp=Math.max(u.temp??0,10+(p.features.includes('psionic-resilience')?Math.max(0,p.mods.int):0));
 }
}
function guard(s,o){
 A.guard(s,o);
 if(B.get(s,o.target,'ogre-form'))check(!o.path&&!['coordinated-movement','mindless-charge'].includes(o.mode));
 if(B.get(s,o.actor,'ogre-form'))check(!['school-step','nomad-step','arrived'].includes(o.kind));
 if(B.get(s,o.actor,'exp-psychic-bond'))check(!['blade-loadout','knife'].includes(o.kind));
 if(['school-throw','school-traverse'].includes(o.kind))check(!['dolorous-mind','ego-whip','id-insinuation','visions-of-despair','eye-of-horror','daze','overwhelming-fury','exp-lassitude'].some(m=>B.get(s,o.actor,m)));
}
module.exports={...A,focuses:[...A.focuses,...focuses],modes:[...A.modes,...modes],prepare,witness,finish,guard,body:B.body};
