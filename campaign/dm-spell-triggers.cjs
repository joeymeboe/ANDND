'use strict';
// Trusted, isolated feature ledger. No new entries in caster.grants. A host
// owns the reviewed acquisition, effect plan, time and disclosures. Never use
// player fields for evidence. Keep triggerPending across interruptions.
const {isDeepStrictEqual:equal}=require('node:util');
const X=require('./dm-spell-access.cjs'),Rights=require('./dm-spell-rights.cjs');
const L=require('./dm-spell-lists.cjs'),P=require('../game/spell-progression.js');
const Timing=require('../game/spell-timing.js'),Parts=require('../game/spell-components.js');
const C=require('./spell-engine/conditions.cjs'),Focus=require('./spell-focus.cjs');
const Links=require('./spell-engine/links.cjs');
const {stamp,sync,valid}=require('./spell-rulings/host.cjs');
const glamour='subclass-xge-bard-glamour',peace='subclass-phb-monk-open-hand',sun='subclass-xge-monk-sun-soul';
const fey='xml-fey-reinforcements',deep='xml-grasping-tentacles',step='xml-ethereal-step';
const paths={
  [glamour]:glamour,[peace]:peace,[sun]:sun,[fey]:'subclass-tce-ranger-fey-wanderer',
  [deep]:'subclass-tce-warlock-fathomless',[step]:'subclass-xge-ranger-horizon-walker'
};
const n=(v,lo=0,hi=Number.MAX_SAFE_INTEGER-1)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const need=x=>{if(!x)throw Error('Unavailable class feature window.')};
const owner=k=>k==='ally'||k==='hero';
function event(s,e,kind){
  sync(s,e);
  need(owner(e.actor)&&e.reviewed===true&&e.kind===kind&&n(s.turnNo)&&e.turn===s.turnNo&&
    !s.interrupt&&!s.pending&&!s.focusSave&&!s.review&&!s.turn.prompt&&!s.legacyPending&&
    (kind==='receipt'||!s.triggerPending));
}
function identity(lib,s,k){
  need(owner(k)&&s.records[k].policy.actor===k);
  const r=s.records[k],a=r.trigger;
  need(a?.actor===k&&a.verified===true&&a.earned===true&&typeof a.enabled==='boolean'&&
    Object.hasOwn(paths,a.group)&&paths[a.group]===a.path);
  const p=X.restore(lib,s,k),g=L.get(a.group),t=g.routes[0],h=r.policy;
  need(p.characterLevel===p.level&&g.scope==='conditional'&&g.class===p.cls&&
    a.since===t.min&&t.min<=p.level&&g.routes.length===1&&t.spells.length===1&&
    (g.source==='phb'||h.books.includes(g.source))&&n(r.mods[g.ability],-5,10));
  // The ordinary reader takes monks without a casting subclass. Their
  // tradition comes from the verified shared feature owner instead.
  if(p.cls==='monk'){
    need(h.subclass==null&&r.features?.actor===k&&r.features.verified===true&&
      r.features.path===(g.id===sun?'sun-soul':'open-hand')&&
      n(r.features.serial)&&n(r.features.ki,0,p.level));
  }else need(h.subclass===a.path);
  const row=lib.lookup(t.spells[0]);
  need(row?.id===t.spells[0]&&L.hasSource(row,h.books??[])&&!p.grants.some(x=>x.provider===a.group));
  const attack=p.proficiency+r.mods[g.ability];
  return {p,g,row,r,attack,dc:8+attack};
}
function issue(lib,s,e){
  event(s,e,'acquire');
  const {p,g,r}=identity(lib,s,e.actor);
  need(e.acquired===true&&e.group===g.id&&r.trigger.enabled&&!s.triggerLedger?.[e.actor]);
  const out=structuredClone(s);
  (out.triggerLedger??={})[e.actor]={actor:e.actor,group:g.id,edition:lib.edition,register:L.digest,
    level:p.level,serial:0,used:false,rest:null};
  out.revision++;return out;
}
function source(lib,s,k){
  const data=identity(lib,s,k),t=s.triggerLedger?.[k];
  need(t?.actor===k&&t.edition===lib.edition&&t.register===L.digest&&t.group===data.g.id&&
    n(t.serial)&&n(t.level,data.g.routes[0].min,data.p.level)&&typeof t.used==='boolean');
  return {...data,t};
}
function motion(s,t){
  return t.mantle&&s.clock<t.mantle.until&&!C.traits(s,t.actor).incapacitated&&
    !Focus.current(s,t.actor)?t.mantle:null;
}
function attackWindow(s,k,t){
  const a=s.lastAction;
  return a?.actor===k&&a.kind==='attack'&&a.reviewed===true&&a.completed===true&&
    a.cost==='action'&&a.turn===s.turnNo&&a.revision===s.revision&&a.stamp===s.sceneStamp&&
    n(a.serial,1)&&a.serial>(t.lastAttack??0)?a:null;
}
// Aggregate the class-known payment when one already exists (Fathomless).
// A supplied feature never creates a second slot or another ordinary grant.
function offers(lib,s,k){
  const {g,p,row,r,attack,dc,t}=source(lib,s,k),group=g.id;
  if(!r.trigger.enabled||t.rest||s.triggerPending||s.legacyPending||group===peace||s.turn.active!==k||
    s.units[k].mayCast===false||C.active(s,k,'gaseous-form')||C.active(s,k,'tensers-transformation')||
    C.active(s,k,'power-word-pain')||
    s.pending||s.interrupt||s.review||s.focusSave||s.turn.prompt||!C.traits(s,k).canAct)return [];
  need(stamp(s.sceneStamp)&&n(s.clock)&&n(s.turnNo)&&n(s.revision));
  const action=[glamour,sun,step].includes(group)?'bonus':'action';
  if(action==='bonus'?!s.turn.bonus||s.turn.otherCast:!s.turn.actions||s.turn.bonusCast)return [];
  const profile=s.casters[k],{components,...base}=profile;
  need(equal(base,p));
  const spec={verbal:true,somatic:group!==glamour};
  if(group===deep)spec.material={id:'giant-cephalopod-tentacle'};
  const parts=Parts.plan(profile,spec);
  const list=[],current=Focus.current(s,k);
  function add(rank,mode,pool,ki,focus,seconds,extra={}){
    const prior=p.grants.filter(z=>z.id===row.id&&z.mode==='slot'&&z.pool===pool&&z.rank===rank);
    need(!prior.length||pool!==null);
    list.push({actor:k,id:row.id,group,level:p.level,edition:p.edition,stat:g.ability,attack,dc,rank,
      revision:s.revision,turn:s.turnNo,stamp:s.sceneStamp,serial:t.serial,balance:s.balances[k].serial,
      mode,pool,ki,action,focus,seconds,parts,replace:focus&&current?current.instance:null,
      knownBonus:group===fey||group===deep,aliases:prior.map(z=>z.provider),...extra});
  }
  if(group===sun){
    const a=attackWindow(s,k,t);
    if(a)for(let cost=2;cost<=Math.min(8,r.features.ki,Math.floor(p.level/2));cost++)
      add(cost-1,'ki',null,cost,false,0,{attackSerial:a.serial,kiSerial:r.features.serial});
  }else if(group===glamour){
    const active=motion(s,t);
    if(!t.used)add(1,'open',null,0,true,60);
    else if(active&&active.turn<s.turnNo)add(1,'repeat',null,0,false,active.until-s.clock,
      {maintain:active.instance});
  }else if(group===step){
    if(!t.used&&!t.crossing&&!s.etherealTransit?.[k])add(7,'use',null,0,false,null,{self:k,untilTurn:s.turnNo});
  }else{
    function option(rank,pool){
      const mode=pool?'slot':'use';
      if(group===fey){
        add(rank,mode,pool,0,true,3600,{waiveMaterial:true});
        add(rank,mode,pool,0,false,60,{waiveMaterial:true});
      }else add(rank,mode,pool,0,true,60,{temp:p.level,protectDamage:true});
    }
    if(!t.used)option(row.level,null);
    for(const [key,b] of Object.entries(p.pools))
      if(!b.spell&&b.remaining>0&&b.rank>=row.level&&b.rank<=7&&
        (group===deep?key==='pact':/^slot-[1-7]$/.test(key)))option(b.rank,key);
  }
  return structuredClone(list);
}
function current(t,e){
  need(t.actor===e.actor&&t.group===e.group&&t.serial===e.serial);
}
// Accept a fresh reviewed command target, area, summon or self plan only.
// The binding is an opaque private reference to the host's own plan.
function commit(lib,s,e,choice){
  event(s,e,'commit');
  const k=e.actor,{t,g,p}=source(lib,s,k);
  current(t,e);
  need(e.effectsReviewed===true&&stamp(e.binding)&&offers(lib,s,k).some(o=>equal(o,choice))&&
    e.replace===choice.replace&&n(s.clock+(choice.seconds??0)));
  const out=structuredClone(s),w=out.triggerLedger[k],f=out.records[k].features;
  const instance=s.revision+1;
  const paid={instance,binding:e.binding,choice:structuredClone(choice)};
  if(g.id===glamour){
    const target=s.units[e.target];
    need(valid(e.target)&&target&&!target.dead&&target.kind!=='object'&&e.validCommand===true);
    paid.target=e.target;
    paid.autoFail=C.list(s,e.target).some(c=>c.kind==='charmed'&&c.caster===k);
    if(choice.mode==='open')w.mantle={instance,until:s.clock+60,turn:s.turnNo};
    else w.mantle.turn=s.turnNo;
  }
  if(g.id===step)need(e.target===k);
  if(g.id===deep){
    const u=out.units[k];
    need(n(u.temp??0)&&[true,false].includes(e.takeTemp)&&((u.temp??0)>0||e.takeTemp));
    if(e.takeTemp)u.temp=choice.temp;
    paid.takeTemp=e.takeTemp;
  }
  if(choice.replace!==null)Focus.release(out,k);
  if(choice.mode==='ki'){
    f.ki-=choice.ki;f.serial++;w.lastAttack=choice.attackSerial;
  }
  if(choice.mode==='use'||choice.mode==='open')w.used=true;
  if(choice.pool){
    const after=P.debit(p,choice.pool,choice.id,choice.rank);
    out.casters[k].pools=after.pools;
    out.balances[k]=Rights.record(s.balances[k],after,choice.balance);
  }
  out.turn=Timing.use(s.turn,k,choice.action,choice.rank);
  require('./spell-engine/attacks.cjs').reveal(out,k,'cast');
  out.triggerPending=paid;w.serial++;w.level=p.level;out.revision++;
  return Links.reconcile(s,out);
}

// The effect dispatcher must consume the paid window once, after processing
// any counter. Receipt accepts no payment, user text or targeting instructions.
function receipt(lib,s,e){
  event(s,e,'receipt');
  const k=e.actor,paid=s.triggerPending,{t,g}=source(lib,s,k);
  current(t,e);
  need(paid?.instance===e.instance&&paid.binding===e.binding&&paid.choice.actor===k&&
    paid.choice.group===e.group&&paid.choice.turn===e.turn&&paid.choice.serial+1===e.serial&&
    ['resolved','countered','failed'].includes(e.outcome));
  const out=structuredClone(s),w=out.triggerLedger[k];
  if(e.outcome==='resolved'){
    if(g.id===deep){
      const focus=Focus.current(s,k);
      need(focus?.spell===paid.choice.id&&focus.instance===e.instance);
      w.protectedInstance=e.instance;
    }else if(g.id===step){
      need(s.etherealTransit?.[k]?.instance===e.instance);
      w.crossing={instance:e.instance,turn:e.turn};
    }else if(g.id===fey){
      need(e.concentration===paid.choice.focus&&e.duration===paid.choice.seconds);
    }
  }
  w.serial++;
  out.lastTrigger={actor:k,group:g.id,instance:e.instance,outcome:e.outcome};
  delete out.triggerPending;
  out.revision++;return out;
}
// Call before requesting a damage concentration check. Incapacity, voluntary
// release and replacement remain ordinary focus events. An older instance of
// the same spell cannot shield a new cast.
function protectedFocus(s,k,instance,reason){
  const t=s.triggerLedger?.[k];
  if(reason!=='damage'||t?.group!==deep||t.protectedInstance!==instance)return false;
  const current=Focus.current(s,k);
  return current?.instance===instance&&current.spell==='evards-black-tentacles';
}
// Mantle is a feature, not a second dispellable spell. Give the standard
// focus reducer a temporary anchor only for the actual concentration save.
function mantle(s,k){
  const t=s.triggerLedger?.[k];
  return t?.group===glamour?structuredClone(motion(s,t)):null;
}
function endMantle(s,e,draw){
  event(s,e,'mantle');
  const k=e.actor,t=s.triggerLedger[k];
  current(t,e);
  need(t.group===glamour&&t.mantle?.instance===e.instance&&
    ['release','incapacitated','damage','expired','replacement'].includes(e.reason));
  let out;
  if(e.reason==='damage'){
    need(motion(s,t));
    const view=structuredClone(s);
    view.effects.push({spell:'mantle-of-majesty',instance:e.instance,caster:k,target:k,
      concentration:true,until:t.mantle.until});
    out=Focus.stage(view,{actor:k,instance:e.instance,revision:s.revision,reason:'damage',
      damage:e.damage,spendResistance:e.spendResistance??false},draw);
    out.effects=out.effects.filter(u=>!(u.spell==='mantle-of-majesty'&&u.caster===k&&u.instance===e.instance));
    if(out.lastFocus.ended)delete out.triggerLedger[k].mantle;
  }else{
    if(e.reason==='expired')need(s.clock>=t.mantle.until);
    if(e.reason==='incapacitated')need(C.traits(s,k).incapacitated);
    if(e.reason==='replacement')need(e.newFocusApproved===true);
    out=structuredClone(s);delete out.triggerLedger[k].mantle;out.revision++;
  }
  out.triggerLedger[k].serial++;return out;
}
// The existing travel reader still decides whether the landing is legal.
// A blocked return is a pending obligation. Do not advance initiative first.
function returnStep(s,e,draw){
  event(s,e,'end-turn');
  const k=e.actor,t=s.triggerLedger[k];
  current(t,e);
  need(t.group===step&&t.crossing?.turn===s.turnNo&&s.turn.active===k&&
    t.crossing.instance===e.instance&&s.etherealTransit?.[k]?.instance===e.instance);
  const staged=structuredClone(s);
  staged.etherealTransit[k].until=s.clock;
  const out=require('./spell-levels/7/etherealness.cjs').arrive(staged,{...e,kind:'expire'},draw);
  delete out.triggerLedger[k].crossing;
  out.triggerLedger[k].serial++;return out;
}
// Initiating a long rest ends an old Tranquility ward, even if that rest
// later fails. Only a completed long rest applies a fresh self effect.
// Recovery uses the actor's existing personal balances and real ki ledger.
function rest(lib,s,e){
  event(s,e,'rest');
  const k=e.actor,{t,p,g,dc,r}=source(lib,s,k),b=s.balances[k];
  current(t,e);
  need(!t.crossing&&valid(e.id)&&['short','long'].includes(e.type)&&
    ['begin','cancel','complete'].includes(e.outcome)&&e.authorized===true&&
    !b.receipts.some(x=>x.id===e.id)&&e.balance===b.serial);
  const out=structuredClone(s),w=out.triggerLedger[k];
  if(e.outcome==='begin'){
    need(!w.rest);
    w.rest={id:e.id,type:e.type,clock:s.clock};
    if(e.type==='long')delete w.ward;
  }else{
    need(w.rest?.id===e.id&&w.rest.type===e.type&&w.rest.clock<=s.clock);
    const next=Rights.recover(b,{id:e.id,kind:e.type,actor:k,edition:p.edition,serial:b.serial,outcome:e.outcome});
    out.balances[k]=next;
    if(e.outcome==='complete'){
      need(e.completedByHost===true);
      if(e.type==='long'||g.id===step)w.used=false;
      if(g.id===peace&&e.type==='long'&&r.trigger.enabled)w.ward={instance:s.revision+1,dc};
      if(g.class==='monk'){
        const f=out.records[k].features;
        need(n(e.meditatedMinutes)&&e.kiSerial===f.serial);
        if(e.meditatedMinutes>=30){f.ki=p.level;f.serial++}
      }
      // Grasping Tentacles and invocations share Pact slots but do not
      // share their additional once-per-long-rest counters.
      if(g.id===deep&&r.features?.active===true)
        out.records[k]=require('./dm-spell-special.cjs').recover(r,{actor:k,kind:e.type,
          featureSerial:e.featureSerial,verified:true,edition:p.edition,outcome:e.outcome});
      if(w.mantle&&w.mantle.until<=s.clock)delete w.mantle;
      out.casters[k]={...X.restore(lib,out,k),components:structuredClone(s.casters[k].components)};
    }
    w.rest=null;
  }
  w.level=p.level;w.serial++;out.revision++;return out;
}
// Feed hostile single-target declarations before the attack or harmful
// spell. A failed Wisdom save requires a new target or loss of that attempt.
// Never trigger for area damage. No automatic selection of another victim.
function ward(s,e,scene,draw){
  event(s,e,'ward');
  const t=s.triggerLedger[e.actor];
  current(t,e);
  need(t.group===peace&&t.ward?.instance===e.instance&&scene.revision===s.revision);
  const out=structuredClone(s),w=out.triggerLedger[e.actor],rolls=[];
  const result={instance:e.instance,actor:e.actor,rolls};
  if(['made-attack','affected-enemy-with-spell','dealt-damage-to-another','dispelled'].includes(e.reason)){
    if(e.reason==='dispelled')need(e.succeeded===true);
    delete w.ward;result.ended=true;
  }else{
    need(['incoming-attack','incoming-harmful-spell'].includes(e.reason)&&
      e.targeted===true&&e.area===false&&valid(e.source)&&e.source!==e.actor&&
      s.units[e.source]&&!s.units[e.source].dead&&e.declarationReviewed===true&&
      n(e.sequence,1)&&e.sequence>(w.ward.lastSequence??0));
    w.ward.lastSequence=e.sequence;
    result.save=require('./dm-spell-containment.cjs').save(out,scene,e.source,'wis',t.ward.dc,0,
      require('./dm-spell-instant.cjs').series(rolls,draw));
    result.retargetOrLose=!result.save.passes;
  }
  w.serial++;out.lastWard=result;out.revision++;
  return out;
}
module.exports=Object.freeze({issue,offers,commit,receipt,rest,ward,mantle,endMantle,protectedFocus,returnStep});
