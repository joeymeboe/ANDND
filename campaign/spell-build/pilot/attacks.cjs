'use strict';
// All names, spell parameters and hooks are reviewed host data. Only the
// decision reader charges the caster. No private offer is supplied by q.
const {isDeepStrictEqual:equal,types:{isProxy}}=require('node:util');
const {check,choice,stamp,subject}=require('../../spell-rulings/host.cjs');
const {completed}=require('../../spell-engine/completion.cjs');
const {series}=require('../../dm-spell-instant.cjs');
const {count}=require('../../spell-engine/cantrips.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const Attacks=require('../../spell-engine/attacks.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const C=require('../../spell-engine/conditions.cjs');
const World=require('../../spell-world/targets.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {measured,victims}=require('../../spell-rulings/bursts.cjs');
const Circle=require('../../spell-levels/5/circle-of-power.cjs');
const Riders=require('./attacks-riders.cjs');
const int=Number.isSafeInteger;
const chaos=['acid','cold','fire','force','lightning','poison','psychic','thunder'];
const orb=['acid','cold','fire','lightning','poison','thunder'];
const definitions=Object.freeze([
  {id:'chill-touch',level:0,template:'attack-cantrip',source:'phb',page:221,range:120,
    components:'VS',type:'necrotic',sides:8,round:true},
  {id:'eldritch-blast',level:0,template:'attack-cantrip',source:'phb',page:237,range:120,
    components:'VS',type:'force',sides:10,beams:true},
  {id:'ray-of-frost',level:0,template:'attack-cantrip',source:'phb',page:271,range:60,
    components:'VS',type:'cold',sides:8},
  {id:'chaos-bolt',level:1,template:'leaping-attack',source:'xge',page:151,range:120,components:'VS'},
  {id:'chromatic-orb',level:1,template:'attack-slot',source:'phb',page:221,range:90,
    components:'VSM',copper:5000,sides:8,base:3},
  {id:'guiding-bolt',level:1,template:'attack-slot',source:'phb',page:248,range:120,
    components:'VS',type:'radiant',sides:6,base:4,round:true},
  {id:'ice-knife',level:1,template:'attack-burst',source:'xge',page:157,range:60,
    components:'SM',type:'piercing',sides:10,save:'dexterity'},
  {id:'jims-magic-missile',level:1,template:'attack-volley',source:'ai',page:76,range:120,
    components:'VSR',type:'force',sides:4},
  {id:'ray-of-sickness',level:1,template:'attack-slot',source:'phb',page:271,range:60,
    components:'VS',type:'poison',sides:8,base:2,save:'constitution'}
].map(Object.freeze));

function spec(d,row){
  const damage=d.id==='chaos-bolt'?chaos:d.id==='chromatic-orb'?orb:
    d.id==='ice-knife'?['cold','piercing']:[d.type];
  check(row.id===d.id&&row.level===d.level&&row.source===d.source&&row.page===d.page&&
    equal(row.casting,[[1,'action']])&&equal(row.range,['point','feet',d.range])&&
    equal(row.duration,[d.round?['timed','round',1]:['instant',null,null]])&&
    !row.tags.includes('concentration')&&row.tags.includes('higher-slot')===!!d.level&&
    equal(row.attack,['R'])&&equal(row.damageTypes,damage)&&equal(row.saves,d.save?[d.save]:undefined)&&
    row.costCp===d.copper&&!row.consumes&&equal(row.components,[...d.components]));
  const component={verbal:d.components.includes('V'),somatic:true};
  if(d.copper)component.material={id:'diamond',minCopper:d.copper,consume:false};
  if(d.id==='ice-knife')component.material={id:'water-drop-or-ice'};
  return {local:true,target:{kind:'local'},component,focus:false,seconds:0};
}

// Damage for the burst is independent of the ranged hit. The complete
// measured frame, not the chosen target list, includes unseen neighbors.
function burst(s,q,a,scene,center,dc){
  measured(s,{...q,targets:[]},scene,a);
  const cells=scene.cells.filter(p=>distance(center,p)<=5);
  const rows=victims(s,scene,a,center,cells,'dex');
  check(rows.some(r=>r.id===q.targets[0]));
  const result={ids:rows.map(r=>r.id),cover:rows.map(r=>r.cover)};
  const effect={dc,save:{ability:'dex',half:false},damage:{type:'cold',count:1+q.rank,sides:6}};
  Saves.validate(s,q,effect,result);
  return {result,effect,positions:rows.map(r=>s.units[r.id].position),
    auras:Saves.hasAuras(s)?Saves.measure(s,effect,result,scene):null};
}
function explode(s,q,blast,draw,scene){
  // A fatal primary hit leaves the explosion at the original location.
  const ids=[],cover=[];
  for(const [i,k] of blast.result.ids.entries())if(!s.units[k].dead){
    ids.push(k);cover.push(blast.result.cover[i]);
  }
  if(!ids.length)return [];
  return Saves.apply(s,q,blast.effect,{ids,cover},draw,scene).map(e=>({...e,burst:true}));
}
function paths(d,s,q,a,scene,level){
  const volley=d.template==='attack-volley',leap=d.template==='leaping-attack';
  const n=d.beams?count(level):volley?q.rank+2:1;
  check(q.targets.length===n);
  const picks=q.targets.slice();
  if(leap){
    // A private conditional route is agreed before rolling. The player
    // cannot inspect future targets or supply dice in a cast request.
    check(a.routeReviewed===true&&a.critical==='original-pair'&&Array.isArray(a.hops)&&
      a.hops.length<Object.keys(s.units).length&&Array.isArray(a.preference)&&
      a.preference.length===chaos.length&&chaos.every(t=>a.preference.includes(t)));
    picks.push(...a.hops);
  }
  if(volley){
    const r=a.royalty;
    check(r?.settled===true&&r.reviewed===true&&r.actor===q.actor&&r.spell===d.id&&
      r.rank===q.rank&&stamp(r.receipt)&&int(r.copper)&&r.copper>0&&
      !s.missileReceipts?.includes(r.receipt));
    // A redirected attack may have destroyed a duplicate before a later
    // natural one cancels the entire volley. Hold that interaction.
    check(!C.traits(s,q.actor).blinded&&picks.every(k=>!C.active(s,k,'mirror-image')));
  }
  const target={kind:'creature',range:d.range,sight:volley,min:picks.length,max:picks.length,
    repeat:n>1,...leap?{link:{from:'previous',range:30,sight:false}}:{}};
  const {result,positions}=World.bind(scene,q.actor,target,picks);
  for(const [i,k] of [q.actor,...picks].entries()){
    const u=subject(s,k);
    check(u.place===a.place&&u.kind!=='object'&&!u.dead&&key(u.position)===key(positions[i]));
  }
  const observers=Attacks.validate(s,q,result)??null;
  return {ids:result.ids,cover:result.cover,positions,observers};
}
function inspect(d,lookup,s,q,scene,stats){
  const {revision,...a}=choice(lookup(s,q.actor),q.decision);
  const prior=s.interrupt?.choice;
  check(q.id===d.id&&q.actor===s.turn.active&&q.rank>=d.level&&q.rank<=(d.level?7:0)&&int(q.rank)&&
    q.condition===undefined&&q.point===undefined&&q.ready===undefined&&
    a.spell===d.id&&a.reviewed===true&&a.actor===q.actor&&a.rank===q.rank&&equal(a.subjects,q.targets)&&
    (!prior||equal(prior,q))&&q.revision===(prior?.revision??s.revision)&&
    (revision===q.revision||revision===s.revision)&&
    stamp(s.sceneStamp)&&a.stamp===s.sceneStamp&&scene.revision===s.revision&&
    scene.id===a.place&&s.places?.[a.place]?.authorized===true&&int(s.clock)&&s.clock>=0);
  if(Riders.timed(d.id))check(int(s.turnNo)&&s.turnNo>=0&&int(a.nextCasterTurn)&&a.nextCasterTurn>s.turnNo);
  if(d.id==='chromatic-orb')check(orb.includes(a.damageType));
  const level=s.casters[q.actor].characterLevel;
  count(level);
  const path=paths(d,s,q,a,scene,level),k=path.ids[0];
  if(d.id==='chill-touch')check(C.knownType(s.units[k].type));
  if(d.id==='ray-of-sickness')check(int(s.units[k].saves?.con));
  const blast=d.id==='ice-knife'?burst(s,q,a,scene,s.units[k].position,stats.dc):null;
  const type=d.type??a.damageType;
  const auras=Saves.hasAuras(s)?Saves.measure(s,{
    damage:d.id==='chaos-bolt'?chaos.map(type=>({type})):{type},
    ...(d.id==='ray-of-sickness'?{save:{ability:'con'},repeat:{condition:'poisoned'}}:{})
  },path,scene):null;
  return structuredClone({ids:q.targets,reference:a,stats,level,path,blast,auras,start:s.clock,
    turn:s.turnNo??null,targets:path.ids.map(k=>({ac:s.units[k].ac,type:s.units[k].type??null}))});
}

function strike(s,q,plan,i,draw){
  const {path,stats}=plan,k=path.ids[i];
  if(s.units[k].dead)return {id:k,skipped:'dead'};
  return Attacks.attackOnly(s,q,stats,{ids:[k],cover:[path.cover[i]]},draw);
}
function harm(s,e,part,scene,draw){
  Attacks.damage(s,e,part,{auraScene:scene,crit:e.attack.crit},draw);
}
function volley(d,s,q,p,draw,scene){
  // Hold every damage roll until all attacks have resolved. A kept one
  // cancels even earlier critical hits. Charge only one backlash packet.
  (s.missileReceipts??=[]).push(p.reference.royalty.receipt);
  const events=p.path.ids.map((_,i)=>strike(s,q,p,i,draw));
  if(events.some(e=>e.attack.kept===1)){
    for(const e of events){
      e.backfire=true;
      e.attack={...e.attack,passes:false,crit:false};
    }
    const self={id:q.actor,backfire:true};
    Attacks.damage(s,self,{type:d.type,sum:events.length},{auraScene:scene},draw);
    return [...events,self];
  }
  for(const e of events)if(e.attack.passes)
    harm(s,e,{type:d.type,...dice(draw,d.sides,e.attack.crit?5:2)},scene,draw);
  return events;
}
function chain(s,q,p,draw,scene){
  const events=[];
  for(const [i] of p.path.ids.entries()){
    const e=strike(s,q,p,i,draw);
    events.push(e);
    if(!e.attack?.passes)break;
    const pair=dice(draw,8,2,0,e.attack.crit),extra=dice(draw,6,q.rank,0,e.attack.crit);
    const [x,y]=pair.values;
    const type=p.reference.preference.find(t=>t===chaos[x-1]||t===chaos[y-1]);
    e.chaos={d8:pair.values,d6:extra.values,doubles:x===y};
    harm(s,e,{type,sum:pair.sum+extra.sum,values:[...pair.values,...extra.values]},scene,draw);
    if(x!==y)break;
  }
  return events;
}
function resolve(d,s,c,p,draw,scene){
  const q=s.last.choice;
  if(d.template==='attack-volley')return volley(d,s,q,p,draw,scene);
  if(d.template==='leaping-attack')return chain(s,q,p,draw,scene);
  const events=[];
  for(const [i,k] of p.path.ids.entries()){
    const e=strike(s,q,p,i,draw);
    events.push(e);
    if(!e.attack?.passes)continue;
    const n=d.beams||p.blast?1:d.level?d.base+c.rank-1:count(p.level);
    const type=d.type??p.reference.damageType;
    harm(s,e,{type,...dice(draw,d.sides,n,0,e.attack.crit)},scene,draw);
    if(!Riders.timed(d.id)||s.units[k].dead)continue;
    if(d.id==='ray-of-sickness'){
      const request={key:'con',dc:p.stats.dc,cover:0,magical:true,half:false,causes:['poisoned']};
      e.save=Circle.save(s,scene,k,request,draw).save;
      if(e.save.passes)continue;
    }
    e.applied=Riders.attach(s,c,k,p.reference.nextCasterTurn);
  }
  if(p.blast)events.push(...explode(s,q,p.blast,draw,scene));
  return events;
}
function build(definition,lookup){
  // Match exact scalar records without executing accessors. All behavior
  // closes over canonical data, never the caller's mutable object.
  check(typeof lookup==='function'&&definition&&typeof definition==='object'&&!isProxy(definition)&&
    Object.getPrototypeOf(definition)===Object.prototype);
  const keys=Reflect.ownKeys(definition);
  const d=definitions.find(row=>Object.keys(row).length===keys.length&&Object.keys(row).every(k=>{
    const f=Object.getOwnPropertyDescriptor(definition,k);
    return f?.enumerable===true&&Object.hasOwn(f,'value')&&f.value===row[k];
  }));
  check(d);
  function bind(s,q,scene,components,g,debit){
    check(q.revision===s.revision&&g.id===d.id&&g.rank===q.rank&&g.pool===debit.pool&&
      int(g.attack)&&int(g.dc));
    if(d.copper)check(components.method==='item'&&!components.consume&&
      s.casters[q.actor].components.items.some(x=>x.id===components.itemId&&x.type==='diamond'&&
        x.owner===q.actor&&x.copper>=d.copper&&x.quantity>0));
    const stats={attack:g.attack,dc:g.dc,ability:g.stat??null};
    return {result:inspect(d,lookup,s,q,scene,stats)};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    check(c?.id===d.id&&!after.last.local&&before.clock===after.clock&&before.sceneStamp===after.sceneStamp&&
      equal(result,inspect(d,lookup,before,after.last.choice,scene,result.stats)));
    const out=structuredClone(after);
    out.last.events=resolve(d,out,c,result,series(out.last.rolls,draw),{...scene,revision:out.revision});
    out.last.local={id:d.id,instance:c.instance};
    return out;
  }
  return Object.freeze({id:d.id,level:d.level,kind:'local-effect',spec:row=>spec(d,row),bind,finish});
}
module.exports=Object.freeze({definitions,build});
