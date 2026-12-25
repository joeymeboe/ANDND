'use strict';
// Reviewed host-only minute casts in a measured encounter. Each interval needs
// the actual controller's other turns, uninterrupted contact and a spent
// casting action. No player-supplied time, continuity or identity fields.
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const timing=require('../../game/spell-timing.js');
const {create}=require('../spell-session.cjs');
const {traits}=require('../spell-engine/conditions.cjs');
const {ordinary,minuteAllowed,castSeconds}=require('./pending.cjs');
const Focus=require('../spell-focus.cjs');
const continuity=require('./continuity.cjs');
const {open}=require('./cast.cjs');
const check=v=>{if(!v)throw Error('Unverified casting turn.')};
// Only the terminal action can change this roster. Validate against the
// original identities and measured cells, then hold the result for the
// encounter owner. A new member does not get a turn from this projection.
function finishRoster(s,n,f,geometryFor){
  const {id,actor,rank,targets}=n.last.choice;
  const shape=require('./scene.cjs').adapt(s,geometryFor(s,actor),actor);
  const key=require('./geometry.cjs').key;
  const used=new Set(Object.values(s.units).map(u=>key(u.position)));
  const extra=Object.keys(n.units).filter(k=>!Object.hasOwn(s.units,k));
  const transformed=Object.keys(f.staticProps??{}).filter(k=>n.units[k]?.kind!=='object');
  const arrivalIds=[...extra,...transformed];
  if(id==='prayer-of-healing'||id==='regenerate'){
    for(const t of targets){
      const u=n.units[t],v=f.units[t];
      check(v&&v.hp===s.units[t].hp&&u.hp>=v.hp&&u.hp<=u.maxHp);
      v.hp=u.hp;
    }
  }
  if(id==='create-homunculus'){
    const caster=n.units[actor];
    check(caster&&caster.hp>0&&caster.hp<s.units[actor].hp&&n.last.creation?.form==='mm-homunculus');
    f.units[actor].hp=caster.hp;
  }
  if(!arrivalIds.length)return;
  const group=[...Object.values(n.summons??{}),...(n.calls??[]),...(n.conjurations??[])]
    .find(g=>g.instance===n.revision&&g.caster===actor&&g.spell===id);
  for(const t of transformed){
    const r=n.raised?.[t],u=n.units[t];
    check(['tiny-servant','create-undead','animate-dead'].includes(id)&&targets.includes(t)&&
      r?.spell===id&&r.actor===actor&&r.instance===n.revision&&r.origin===s.units[t].origin&&
      u.owner===actor&&u.origin===r.origin&&equal(u.position,s.units[t].position));
    delete f.staticProps[t];
  }
  if(extra.length&&id==='planar-ally'){
    const [t]=extra,service=n.planarServices?.[t],visitor=n.planarVisitors?.[t];
    check(extra.length===1&&service?.instance===n.revision&&service.caster===actor&&
      service.status==='negotiating'&&visitor?.approved&&visitor.available===false&&
      visitor.patron===service.patron);
  }else if(extra.length&&id==='find-familiar'){
    const [t]=extra,link=n.findFamiliars?.[actor];
    check(extra.length===1&&link?.member===t&&link.instance===n.revision&&link.status==='present'&&
      n.familiarOwners[actor]===t&&n.units[t].familiarInstance===link.instance);
  }else if(extra.length&&['create-magen','simulacrum'].includes(id)){
    const [t]=extra,book=n.replicaBook;
    const record=book?.records.find(x=>x.member===t&&x.spell===id&&x.caster===actor&&x.instance===n.revision);
    check(extra.length===1&&book?.verified===true&&book.complete===true&&record&&
      n.units[t].replica===record.instance&&n.units[t].owner===actor&&n.units[t].origin===record.origin);
    if(id==='create-magen'){
      const maker=n.units[actor];
      check(maker.maxHp<s.units[actor].maxHp&&maker.hp===Math.min(s.units[actor].hp,maker.maxHp));
      f.units[actor].hp=maker.hp;
    }
  }else if(extra.length){
    check(group&&group.rank===rank&&Array.isArray(group.members)&&
      equal([...group.members].sort(),[...extra].sort())&&
      ['conjure-elemental','conjure-celestial','conjure-minor-elementals','conjure-fey',
        'infernal-calling','phantom-steed','flock-of-familiars','find-steed','find-greater-steed'].includes(id));
  }
  for(const t of arrivalIds){
    const u=n.units[t],p=u.position;
    check(!Object.hasOwn(f.units,t)&&u.place===f.source&&u.hp>0&&!u.dead&&
      shape.knownPoint(actor,p)&&shape.ray(s.units[actor].position,p)?.visible);
    if(extra.includes(t)){
      const width=u.width??1;
      check(width===1||width===2&&['phantom-steed','find-steed','find-greater-steed'].includes(id));
      for(let x=0;x<width;x++)for(let y=0;y<width;y++){
        const cell={q:p.q+x,r:p.r+y,z:p.z??0};
        check(shape.knownPoint(actor,cell)&&!used.has(key(cell)));used.add(key(cell));
      }
    }
    f.units[t]={hp:u.hp,position:{...p},...Number.isSafeInteger(u.ac)?{ac:u.ac}:{}};
  }
  f.waitForRoster={id,actor,rank,revision:n.revision,members:arrivalIds};
}
function state(s){
  const v=s.encounter?.revival?require('../spell-build/integration/overnight-revival.cjs').state(s):
    s.encounter?.ritualPins?require('../spell-build/integration/overnight-measured.cjs').riteState(s):
    continuity.state(s.pending?{...s,pending:null}:s);
  const f=s.encounter,p=s.pending;
  check(typeof f.castingRounds==='string'&&Number.isSafeInteger(f.round)&&f.round>0&&
    [0,1].includes(f.actions)&&ordinary(s)&&!s.pendingFall&&!s.interrupt&&!s.turn.prompt&&
    !Object.keys(s.turn.held).length);
  if(p){
    const timer=p.choice.id==='contingency'?p.pair:['heroes-feast','create-homunculus'].includes(p.choice.id)?p.extended:p.local;
    check(minuteAllowed(p.choice.id,p.choice.mode,p.choice.rank,s.context)&&
      p.choice.id===f.castingRounds&&p.choice.actor===f.actor&&timer&&
      p.remaining>0&&p.remaining<=castSeconds(p.choice.id,p.choice.mode)&&p.remaining%6===0&&
      timer.startedAt+castSeconds(p.choice.id,p.choice.mode)===s.clock+p.remaining&&
      p.round===f.round-f.actions&&Focus.current(s,f.actor)?.pending);
  }
  if(f.waitForRoster){
    check(!p&&f.waitForRoster.revision===s.revision);
    return {actor:v.actor,held:true};
  }
  return p?{...v,held:true}:v;
}
// Only for a quiet, already witnessed encounter history. The host supplies
// every dated pass and every intervening casting action. No user clock
// input or continuation by default. Leave the final action to the reader.
function sequence(s,proof,receipts){
  const f=s.encounter,p=s.pending,actor=f.actor;
  const count=receipts?.length;
  check(Array.isArray(receipts)&&count>1&&count*6<p.remaining&&Number.isSafeInteger(count+f.round)&&
    !s.effects.length&&!s.focusSave&&!s.pendingContacts&&!s.pendingFall&&!s.spellPath&&
    s.clock>=0&&Number.isSafeInteger(s.clock+p.remaining));
  const end=s.clock+6*count;
  const advance=require('./field.cjs').elapsed(s,end-s.clock);
  check(!advance.interrupt&&advance.seconds===end-s.clock);
  const digest=createHash('sha256');
  for(let i=0;i<count;i++){
    const step={...proof,from:s.clock+i*6,until:s.clock+(i+1)*6,round:f.round+i,
      action:i?'continue':'spent'};
    check(equal(receipts[i],step));
    digest.update(JSON.stringify(step));
  }
  return {kind:'witnessed',revision:s.revision,count,proof,digest:digest.digest('hex')};
}
function witnessed(s,cmd){
  const n=structuredClone(s),f=n.encounter,k=f.actor;
  const delta=6*cmd.count;
  const events=require('../spell-engine/links.cjs').elapse(n,delta);
  check(!events.length&&n.clock===s.clock+delta&&equal({...n,clock:s.clock},s));
  let turn=n.turn;
  for(let i=0;i<cmd.count;i++){
    if(i)turn=timing.use(turn,k,'action',0);
    for(const step of cmd.proof.turns)turn=timing.next(turn,step.actor);
    turn=timing.next(turn,k);
  }
  n.turn=turn;n.revision++;
  f.round+=cmd.count;
  n.pending.remaining-=delta;
  n.pending.round=f.round-1;
  return n;
}
function reader(options){
  const {handlers,library,geometryFor,roundFor}=options;
  const id=options.eligibleIds[0],repair=id==='mending',gift=id==='gift-of-alacrity',title=library.lookup(id).name;
  const direct=typeof handlers[0]?.subjectFor==='function';
  check(equal(options.eligibleIds,[id])&&(!direct||options.subjectFor===handlers[0].subjectFor)&&
    handlers.length===1&&handlers[0].id===id&&handlers[0].initiative===true&&typeof roundFor==='function'&&
    !options.houseProjection&&!options.transitions&&!options.ongoing);
  const duration=castSeconds(id,options.encounterRitual?'ritual':'slot'),steps=duration/6;
  // The general selector may supply both the ordinary paid action and
  // the ritual at this rank. Only the latter belongs to this clock.
  const timed=direct&&options.encounterRitual?{...options,candidates(s){
    return Array.from(options.candidates(s)).filter(({choice:q})=>
      q.id===id&&q.mode==='ritual'&&q.provider==='class'&&minuteAllowed(id,q.mode,q.rank,s.context));
  }}:options;
  const host=create(timed),cast=open(library,geometryFor,handlers);
  // Requote the same choice at every action and time boundary. The live
  // pending decision must survive intact, even between a hit and its save.
  function inspect(s){
    const {choice:q,object,origin}=s.pending,k=q.actor;
    const status=traits(s,k);
    check(status.canAct&&status.canSpeak&&!status.incapacitated&&s.units[k].hp>0&&
      !s.focusSave&&!s.turn.bonusCast&&(repair||gift?equal(s.units[q.targets[0]],object):equal(q.targets.map(t=>s.units[t]),s.pending.subjects))&&
      equal(s.units[k].position,origin));
    if(direct)check(equal(options.subjectFor(s)?.targets,q.targets));
    if(!repair&&s.localChoice)check(s.localChoice.revision===q.revision&&s.localChoice.token===q.decision);
    const a=cast.quote({...s,pending:null,...(repair||!s.localChoice?{}:{localChoice:{...s.localChoice,revision:s.revision}}),turn:{...s.turn,actions:1}},{...q,revision:s.revision}).approval;
    check(a.seconds===duration&&a.id===id&&a.mode===q.mode&&a.rank===q.rank&&minuteAllowed(id,q.mode,q.rank,s.context)&&a.provider==='class');
  }
  function menu(record,play){
    const {state:s,revision}=record;
    state(s);
    if(s.encounter.waitForRoster||s.encounter.ritualPins?.done)return {actions:[],stamp:createHash('sha256').update(JSON.stringify([play,revision,'held'])).digest('hex'),resolve(){check(false)}};
    check(s.encounter.castingRounds===id);
    if(!s.pending||s.focusSave)return host.menu(record,play);
    const actions=[{id:'stop-'+revision,verb:'cancel',label:'Stop casting '+title}];
    if(s.turn.actions===1){
      try{
        inspect(s);
        actions.unshift({id:'continue-'+revision,verb:'ability',
          label:'Continue '+title+' · Action '+(steps+1-s.pending.remaining/6)+' of '+steps});
      }catch{/* Keep cancellation available when the opportunity has gone. */}
    }
    const stamp=createHash('sha256').update(JSON.stringify([play,revision,s.turn.active,actions])).digest('hex');
    return {actions,stamp,resolve(expected,id){
      const action=actions.find(a=>a.id===id);
      check(stamp===expected&&action);
      return {kind:action.verb==='cancel'?'abandon':'continue',revision:s.revision};
    }};
  }
  function elapsed(s){
    state(s);
    check(s.pending&&!s.focusSave&&!s.turn.actions&&ordinary(s,6)&&s.encounter.round<Number.MAX_SAFE_INTEGER);
    const proof=roundFor(structuredClone(s)),f=s.encounter,k=f.actor;
    // A missing witness is never a successful interval. Disruption can
    // cancel at the current instant without granting time or another action.
    const base={actor:k,round:f.round,revision:s.revision,stamp:s.sceneStamp,from:s.clock};
    if(equal(proof,{...base,interrupted:true}))return {kind:'abandon',revision:s.revision};
    inspect(s);
    const turns=proof?.turns;
    check(Array.isArray(turns)&&turns.length===Object.keys(f.units).length-1&&
      new Set(turns.map(t=>t.actor)).size===turns.length&&
      turns.every(t=>t.actor!==k&&Object.hasOwn(f.units,t.actor)&&
        equal(t,{actor:t.actor,action:'pass'}))&&
      equal(proof,{...base,until:s.clock+6,...(repair?{object:s.pending.object.instance,touch:true}:
          gift?{subject:s.pending.choice.targets[0],touch:true}:
          {spell:id,subjects:s.pending.choice.targets,
            ...(s.pending.choice.decision===undefined?{}:{decision:s.pending.choice.decision}),contactReviewed:true}),
        uninterrupted:true,turns}));
    if(duration>=3600&&s.pending.remaining>12&&typeof options.sequenceFor==='function'){
      const receipts=options.sequenceFor(structuredClone(s));
      if(receipts!==null)return sequence(s,proof,receipts);
    }
    return {kind:'round',proof:structuredClone(proof)};
  }
  function execute(s,cmd,draw){
    state(s);
    const actor=s.turn.active;
    check(!s.encounter.waitForRoster&&!s.encounter.ritualPins?.done&&s.encounter.castingRounds===id);
    let n;
    if(cmd.kind==='witnessed'){
      check(equal(cmd,elapsed(s)));
      n=witnessed(s,cmd);
    }else if(cmd.kind==='round'){
      check(equal(cmd,elapsed(s)));
      const counted=require('./field.cjs').elapsed(s,6);
      check(!counted.interrupt&&counted.seconds===6);
      n=host.execute(s,counted,draw);
      let turn=s.turn;
      for(const step of cmd.proof.turns)turn=timing.next(turn,step.actor);
      n.turn=timing.next(turn,actor);
      n.encounter={...n.encounter,round:s.encounter.round+1};
    }else if(cmd.kind==='abandon'){
      check(s.pending&&!s.focusSave&&cmd.revision===s.revision);
      n=host.execute(s,{kind:'elapsed',revision:s.revision,seconds:0,interrupt:true},draw);
    }else if(cmd.kind==='continue'){
      check(s.pending&&s.turn.actions===1&&cmd.revision===s.revision);
      inspect(s);
      n={...s,revision:s.revision+1,turn:timing.use(s.turn,actor,'action',0),
        pending:{...s.pending,round:s.encounter.round}};
    }else{
      check(s.focusSave?cmd.kind==='resistance':cmd.kind==='injury'&&cmd.actor===actor||
        !s.pending&&['review','cancel','cast'].includes(cmd.kind));
      n=host.execute(s,cmd,draw);
      if(cmd.kind==='cast'){
        check(n.pending?.remaining===duration&&n.pending.choice.id===id&&n.turn.actions===0);
        const target=n.pending.choice.targets[0];
        const targets=n.pending.choice.targets;
        if(s.encounter.revival){
          const b=s.encounter.revival;
          check(id===b.id&&n.pending.choice.mode==='slot'&&equal(targets,[b.target])&&
            equal(b.body,s.units[target])&&s.clock===b.startedAt&&!Object.hasOwn(s.encounter.units,target));
        }else if(s.encounter.ritualPins){
          const b=s.encounter.ritualPins;
          check(b.id===id&&n.pending.choice.mode==='ritual'&&(id==='gentle-repose'?
            targets.length===1&&b.pins[target]?.dead===true&&target===s.localChoice.target:
            id==='wristpocket'&&!targets.length&&b.pins[s.localChoice.item]?.heldBy===actor));
        }else check(repair?Object.hasOwn(s.encounter.staticProps??{},target):targets.every(t=>
          Object.hasOwn(s.encounter.staticProps??{},t)||Object.hasOwn(s.encounter.units,t)&&s.units[t].hp>0));
        const pins=repair||gift?{object:structuredClone(s.units[target])}:
          {subjects:targets.map(t=>structuredClone(s.units[t]))};
        n.pending={...n.pending,round:s.encounter.round,...pins,
          origin:structuredClone(s.units[actor].position)};
      }
    }
    const f=structuredClone(n.encounter);
    f.revision=n.revision;f.actions=n.turn.actions;
    if(!repair)f.slots=require('./encounter.cjs').slots(n,actor);
    if(!repair&&cmd.kind==='round'&&!n.pending&&s.pending.remaining===6&&n.last?.choice?.id===id)
      if(f.revival)require('../spell-build/integration/overnight-revival.cjs').finish(s,n,f);
      else if(f.ritualPins)require('../spell-build/integration/overnight-measured.cjs').finishRite(s,n,f);
      else finishRoster(s,n,f,geometryFor);
    if(cmd.kind==='injury')f.units[actor].hp=n.units[actor].hp;
    n={...n,encounter:f};
    if(n.focusSave){
      const {focusSave,...base}=n;
      n=Focus.offer(base,focusSave.actor,focusSave.damage);
    }
    state(n);
    return n;
  }
  return {state,menu,elapsed,execute};
}
module.exports={reader};
