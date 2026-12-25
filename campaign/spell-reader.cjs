// Host-only spell reader for a pinned session. The caller supplies the current
// House or encounter and authoritative scene functions. Only view() and the
// results of start/choose/advance are suitable for the paired client.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const House=require('./dm-house-events43.cjs');
const field=require('./spell-world/field.cjs');
const encounter=require('./spell-world/encounter.cjs');
const continuity=require('./spell-world/continuity.cjs');
const {bind}=require('./spell-journal.cjs');
const {options:selector}=require('./spell-options.cjs');
const check=v=>{if(!v)throw Error('Spell action unavailable.')};

// Do not run past an intervening room event, even when the client requested
// the full ritual. Conditions may shorten this bound again inside field.elapsed.
function untilEvent(s){
  const h=s.fieldHost;
  check(h&&s.clock===h.clock&&s.pending?.remaining>0);
  const times=[h.clock+s.pending.remaining,...h.delays.map(r=>r.at)];
  for(const m of Object.values(h.members)){
    if(m.light)times.push(m.light.until);
    for(const at of m.immune)if(at>h.clock)times.push(at);
  }
  check(times.every(t=>Number.isSafeInteger(t)&&t>h.clock));
  return Math.min(...times)-h.clock;
}
function tick(h,seconds){
  const events=[];
  House.tick(h,seconds,events);
  // The ordinary House writer owns observation and history. Its lines are
  // recorded in this same private snapshot, never in the spell preview.
  House.saveLines(h,events);
}
function inField(options){
  // At completion, the decision engine re-queries permission and targeting
  // after advancing the spell clock. Evaluate geometry with the corresponding
  // House clock as well, including an expiring light at that exact instant.
  function geometryFor(s,actor){
    const delta=s.clock-s.fieldHost.clock;
    if(!delta)return options.geometryFor(s,actor);
    check(delta>0);
    const projected=structuredClone(s);
    tick(projected.fieldHost,delta);
    return options.geometryFor(projected,actor);
  }
  return field.reader({...options,geometryFor},tick);
}
// A strike finishes its attacks before the caster picks a landing. Hold the
// turn, including ordinary transitions, until that separate choice is saved.
function strikeOptions(config,battle){
  const id='steel-wind-strike',rule=config.handlers?.find(h=>h.id===id);
  if(!rule)return config;
  const enabled=(battle||config.measuredStrike===true)&&config.worldArrivals===true&&typeof rule?.arrive==='function'&&
    typeof config.strikeDestination==='function';
  function resolve(s,key){
    const {actor,instance}=s.steelWind;
    check(enabled&&['stay','teleport'].includes(key));
    const event={kind:key,actor,instance,revision:s.revision};
    let scene;
    if(key==='teleport'){
      check(s.strikeLabel&&s.localChoice?.kind==='destination');
      event.decision=s.localChoice.token;
      scene=require('./spell-world/scene.cjs').adapt(s,config.geometryFor(s,actor),actor);
    }
    return rule.arrive(s,scene,event);
  }
  return {...config,
    candidates:s=>[...config.candidates(s)].filter(({choice:q})=>q.id!==id||(enabled&&!q.ready)),
    transitions(s){
      if(!s.steelWind)return config.transitions?.(s)??[];
      const rows=[{key:'stay',label:'Stay here'}];
      if(s.strikeLabel)try{
        const next=resolve(s,'teleport');
        // Check the encounter projection as well as the effect. A legal
        // square can still require contact or inventory work we cannot save.
        if(battle)continuity.project(s,next,{kind:'boundary'},config);
        else require('./spell-build/integration/overnight-strike-field.cjs').project(s,next,{kind:'boundary',key:'teleport'},config);
        rows.push({key:'teleport',label:'Teleport · '+s.strikeLabel});
      }catch{/* The caster can still stay. */}
      return rows;
    },
    endTurn:(s,key)=>s.steelWind?null:config.endTurn?.(s,key),
    transition:(s,key)=>s.steelWind?resolve(s,key):config.transition(s,key)
  };
}
function connect({store,play,rules,state,house,frame,options,draw,ledger}){
  const {library,handlers=[]}=options;
  const battle=['board','room'].includes(state.context);
  check(battle?frame&&!house:house&&!frame);
  check(!state.encounter&&!state.fieldHost&&typeof draw==='function');
  check(!state.spellLedger);
  check(options.eligibleIds===undefined||ledger);
  if(ledger){
    check(options.plans&&!options.inventory);
    const funding=require('./spell-ledger.cjs');
    state=funding.attach(library,state,ledger);
    const inventory=options.eligibleIds===undefined?funding.ledger(library):
      require('./spell-build/integration/knowledge-eligibility.cjs').ledger(library,options.geometryFor,options.eligibleIds);
    options={...options,inventory};
  }
  const instant=battle&&options.measuredInstant?
    require('./spell-build/integration/overnight-measured.cjs'):null;
  if(instant)check(ledger&&!options.roundFor&&!options.nativeAbsence);
  const joined=battle&&options.joinedInstant?require('./spell-build/integration/overnight-scene.cjs'):null;
  if(joined)check(ledger&&!instant&&!options.roundFor&&!options.nativeAbsence&&!options.earnedSpirit);
  const custody=battle&&options.ritualCustody===true;
  if(custody)check(ledger&&!instant&&!joined&&!options.nativeAbsence&&!options.earnedSpirit);
  const revival=battle&&options.revivalFor!==undefined;
  if(revival)check(ledger&&!custody&&!instant&&!joined&&!options.nativeAbsence&&!options.earnedSpirit);
  const initial=revival?require('./spell-build/integration/overnight-revival.cjs').attach(state,frame,options):
    custody?require('./spell-build/integration/overnight-measured.cjs').attachRite(state,frame,options):
    joined?joined.attach(state,frame,options):instant?instant.attach(state,frame,options):
    battle?encounter.attach(state,frame):field.attach(state,house);
  const rounds=battle&&typeof options.roundFor==='function';
  if(rounds){
    check(ledger&&options.eligibleIds?.length===1);
    initial.encounter.castingRounds=options.eligibleIds[0];
  }
  const config=strikeOptions(options.plans?{...options,...selector(options)}:options,battle);
  const absence=battle&&options.nativeAbsence===true;
  if(absence){
    check(!rounds&&ledger&&typeof options.absenceFor==='function');
    require('./spell-world/absence.cjs').pin(initial,options.absenceOrder);
  }
  const roster=battle&&options.earnedSpirit?require('./spell-build/integration/overnight-roster.cjs'):null;
  if(roster){
    check(ledger&&!rounds&&!absence&&!instant);
    roster.pin(initial,config);
  }
  const adapter=joined?joined.reader(config):roster?roster.reader(config):instant?instant.reader(config):absence?require('./spell-world/absence.cjs').reader(config):rounds?require('./spell-world/initiative-cast.cjs').reader(config):
    battle?continuity.reader(config):inField(config);
  function menuFor(s,revision){
    if(!config.spellPages)return adapter.menu({state:s,revision},play);
    const {spellPage=0,...state}=s;
    return adapter.menu({state,revision,page:state.review?0:spellPage},play);
  }
  function prepare(s,revision,request){
    if(s.focusSave||s.steelWind)check(request.kind==='choose');
    if(roster&&request.kind==='roster'){
      check(equal(request,{kind:'roster'}));
      return adapter.event(s);
    }
    if(request.kind==='injury'){
      check(equal(request,{kind:'injury'})&&typeof options.injuryFor==='function');
      const event=options.injuryFor(s);
      check(event?.kind==='injury'&&event.reviewed===true&&event.stamp===s.sceneStamp&&
        event.revision===s.revision&&(battle||event.actor===s.turn.active));
      if(s.contingencies?.[event.actor]?.occurrence){
        check(!battle&&!config.houseProjection);
        return require('./spell-engine/witnessed-trigger.cjs').prepare(s,event,options.contingencyFor);
      }
      return structuredClone(event);
    }
    if(request.kind==='clock'){
      check((!battle||rounds||absence)&&equal(request,{kind:'clock'}));
      if(rounds||absence)return adapter.elapsed(s);
      return adapter.elapsed(s,untilEvent(s));
    }
    if(request.kind==='land'){
      check(battle&&s.pendingFall&&!s.interrupt&&equal(request,{kind:'land'}));
      return {kind:'land',revision:s.revision};
    }
    if(request.kind==='signal'){
      const {actor,triggerId,number}=request;
      check(battle&&equal(request,{kind:'signal',actor,triggerId,number}));
      return {kind:'ready-signal',actor,triggerId,number,revision:s.revision};
    }
    if(request.kind==='expire'){
      check((battle||config.measuredStrike===true&&s.interrupt)&&(s.interrupt||s.turn.prompt?.kind==='release')&&equal(request,{kind:'expire'}));
      const pass=adapter.menu({state:{...s,counterReview:null},revision},play);
      const cmd=pass.resolve(pass.stamp,pass.actions.find(a=>a.verb==='pass').id);
      return s.interrupt?{...cmd,kind:'expire'}:cmd;
    }
    const {actor,stamp,id}=request;
    check(equal(request,{kind:'choose',actor,stamp,id}));
    const menu=menuFor(s,revision);
    // The existing paired phone sends a menu stamp instead of an actor.
    // That stamp binds the current seat and revision. Restore it against
    // the original event, including after a reply that changed the seat.
    check((config.houseProjection&&actor===null)||actor===(menu.actor??s.turn.active));
    return menu.resolve(stamp,id);
  }
  check(typeof rules==='string'&&/^[a-f0-9]{64}$/.test(rules));
  const pin=createHash('sha256').update((ledger?'andnd/spell-reader/ledger-1/':'andnd/spell-reader/1/')+rules).digest('hex');
  function execute(s,cmd,draw){
    if(!config.spellPages)return apply(s,cmd,draw);
    // Only a command reconstructed from the stamped page may navigate.
    // Keep the bookmark out of effect approvals, costs and targeting.
    const {spellPage,...state}=s;
    if(cmd.kind==='page')return cmd.to?{...state,spellPage:cmd.to}:state;
    const result=apply(state,cmd,draw);
    const keep=result.review||cmd.kind==='cancel'||(cmd.kind==='boundary'&&cmd.key==='keep-focus');
    return keep&&spellPage?{...result,spellPage}:result;
  }
  function apply(s,cmd,draw){
    if(config.houseProjection&&cmd.kind==='boundary'){
      // Reconstructed by prepare from the current menu. Changing initiative
      // replaces the encounter frame, unlike a same-seat movement.
      return config.transition(s,cmd.key);
    }
    let next=adapter.execute(s,cmd,draw);
    if(cmd.kind==='injury'&&s.contingencies?.[cmd.actor]?.occurrence){
      const handler=handlers.find(h=>h.kind==='contingency');
      check(handler?.witnessed&&cmd.witness);
      next=handler.witnessed(s,next,cmd,draw);
    }
    if(s.steelWind&&!next.steelWind){
      delete next.strikeLabel;
      delete next.localChoice;
    }
    if(next.steelWind&&!s.steelWind){
      // Capture the host's fresh witnessed offer in the same private event
      // as the attack rolls. The phone never supplies a square or token.
      const offer=config.strikeDestination(structuredClone(next));
      if(offer?.proof&&typeof offer.label==='string'&&offer.label.trim()){
        next.localChoice=structuredClone(offer.proof);
        next.strikeLabel=offer.label;
      }
    }
    // Only the final authorized interval can settle a paid cast.
    const settled=rounds&&cmd.kind==='round'&&s.pending?.remaining===6&&!next.pending&&
      s.pending.choice.mode==='slot'&&s.encounter.castingRounds===s.pending.choice.id;
    const paid=ledger?config.inventory.record(s,next,settled?
      (s.pending.choice.id==='contingency'?{kind:'elapsed',seconds:cmd.proof.until-cmd.proof.from}:{kind:'elapsed'}):cmd):next;
    return config.houseProjection?config.houseProjection.sync(s,paid,cmd,tick):paid;
  }
  const writer=bind({store,play,rules:pin,initial,library,handlers,
    session:{prepare,execute}});
  function project({state:s,revision}){
    const menu=menuFor(s,revision);
    const actor=menu.actor??s.turn.active;
    const view={revision,actor,stamp:menu.stamp,actions:menu.actions,
      pending:!!(s.focusSave||s.review||s.pending||s.interrupt||s.pendingFall||s.steelWind||s.turn.prompt),
      ...(s.pending&&!s.focusSave?{casting:{name:library.lookup(s.pending.choice.id).name,remaining:s.pending.remaining}}:{})};
    // Decorate only the already authorized follow-up. Preserve the exact
    // journal command, ticket, stamp and button ID for interrupted reviews.
    if(config.ongoing&&battle){
      view.actions=menu.actions.map(a=>{
        if(a.verb!=='ability'&&a.verb!=='confirm')return a;
        const ticket=menu.resolve(menu.stamp,a.id).ticket;
        if(!ticket?.follow||ticket.event.actor!==actor)return a;
        const links=s.effects.filter(e=>e.spell===ticket.follow&&e.caster===actor&&
          e.instance===ticket.event.instance&&!e.suppressed);
        if(links.length!==1||!Number.isSafeInteger(links[0].until))return a;
        const left=links[0].until-s.clock;
        if(!Number.isSafeInteger(left)||left<=0)return a;
        const time=[left>=60&&Math.floor(left/60)+'m',left%60&&left%60+'s'].filter(Boolean).join(' ');
        const label=a.label+' · '+time+' left';
        return Buffer.byteLength(label)<=192?{...a,label}:a;
      });
    }
    const out=config.houseProjection?config.houseProjection.view(s,view):view;
    if(config.spellPages)check(Buffer.byteLength(JSON.stringify(out))<=192000);
    return out;
  }
  function choose({revision,operation,actor,stamp,id}){
    return project(writer.submit(revision,operation,{kind:'choose',actor,stamp,id},draw));
  }
  // A separate trusted clock entry point. A phone choice can never inject
  // a delay, interrupt flag, ticket, price or command.
  function advance(revision,operation){
    return project(writer.submit(revision,operation,{kind:'clock'},draw));
  }
  function snapshot(){
    const {revision,state:s}=writer.resume();
    return {revision,state:s,...(battle?{changes:rounds||absence||instant||roster||joined?adapter.state(s):continuity.state(s)}:{})};
  }
  return {start:()=>project(writer.start()),view:()=>project(writer.resume()),choose,advance,snapshot,
    ...roster?{roster:(revision,operation)=>project(writer.submit(revision,operation,{kind:'roster'},draw))}:{},
    injury:(revision,operation)=>project(writer.submit(revision,operation,{kind:'injury'},draw)),
    signal:(revision,operation,{actor,triggerId,number})=>
      project(writer.submit(revision,operation,{kind:'signal',actor,triggerId,number},draw)),
    land:(revision,operation)=>project(writer.submit(revision,operation,{kind:'land'},draw)),
    expire:(revision,operation)=>project(writer.submit(revision,operation,{kind:'expire'},draw))};
}
module.exports={connect};
