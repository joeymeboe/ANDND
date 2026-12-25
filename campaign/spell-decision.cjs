// One host-owned, replayable transaction. Supplying a book row alone cannot
// enable casting. Only registered effects and trusted grants can be quoted.
// Keep quote bindings and state in the host. Never serialize the host to a UI.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const Access=require('./spell-access.cjs');
const Components=require('../game/spell-components.js');
const World=require('./spell-world/targets.cjs');
const Attacks=require('./spell-engine/attacks.cjs');
const Saves=require('./spell-engine/saves.cjs');
const Conditions=require('./spell-engine/conditions.cjs');
const {handlers:register}=require('./spell-engine/handlers.cjs');
const {createHash}=require('node:crypto');
const Timing=require('../game/spell-timing.js');
const Support=require('./spell-support.cjs');
const Focus=require('./spell-focus.cjs');
const Links=require('./spell-engine/links.cjs');
const check=(ok,why)=>{if(!ok)throw Error('Cannot cast: '+why)};
const choiceKeys=['schema','actor','revision','id','provider','rank','mode','targets','condition','trigger','point','boost','decision','ready'];
// Only an explicitly supplied host handler can use these continuations.
// The second column requires a private host choice in addition to targets.
const {localRule}=require('./spell-build/routes.cjs');
// The trusted grant sets the price. A rank does not imply a charge count.
// A conjured blade occupies a hand only while held. The permanent sheet
// continues to count physical equipment alone, including spent materials.
function componentsFor(s,p){
  const reserved=s.effects.filter(r=>r.target===p.actor&&r.reservesHand===true&&
    (r.spell==='flame-blade'||r.spell==='shadow-blade')&&!r.suppressed&&Conditions.inTime(s,r)).length;
  if(!reserved)return p;
  const freeHands=p.components.freeHands-reserved;
  check(freeHands>=0,'reserved hands');
  return {...p,components:{...p.components,freeHands}};
}
function payment(p,grant){
  const {pool,charges,itemInstance}=grant;
  // Charged staves project a normal item pool. Awards and at-will
  // staves have their own namespaces. Never downgrade a broken projection.
  const staff=Object.hasOwn(grant,'staffInstance'),award=Object.hasOwn(grant,'award');
  const feature=grant.provider==='subclass-phb-monk-shadow'||(grant.provider.startsWith('optionalfeature-')&&
    ['EI','ED'].includes(require('./dm-spell-lists.cjs').get(grant.provider).feature));
  check(feature===Object.hasOwn(grant,'special')&&(!feature||
    !!grant.special&&!award&&!staff&&!itemInstance&&grant.mode==='use'&&
    grant.special.provider===grant.provider&&grant.special.attack===grant.attack),'feature origin');
  check(!(staff&&award)&&staff===Object.hasOwn(grant,'staffRoute')&&
    (!staff||!!grant.staffInstance&&!!grant.staffRoute)&&
    (!grant.provider.startsWith('staff-')||staff)&&
    award===(grant.stat==='award')&&award===grant.provider.startsWith('award-')&&
    (!award||!!grant.award&&!itemInstance)&&(!pool?.startsWith('award-')||award),'grant origin');
  const item=pool?.startsWith('item-');
  if(item)check(grant.stat==='item'&&typeof itemInstance==='string'&&itemInstance.length>0&&pool==='item-'+itemInstance&&
    grant.provider===pool&&grant.mode==='use'&&p.pools[pool].spell===grant.id&&
    Number.isSafeInteger(charges)&&charges>0,'item grant');
  else check(grant.stat!=='item'&&!grant.provider.startsWith('item-')&&
    itemInstance===undefined&&charges===undefined,'unexpected charges');
  const before=pool?p.pools[pool].remaining:null;
  const units=item?charges:pool?1:0;
  check(!pool||Number.isSafeInteger(before)&&before>=units,'balance');
  return {pool,units,before,after:pool?before-units:null};
}
// The inventory adapter owns physical settlement, including the final charge.
function fromDetectionWand(s,actor,grant,debit){
  if(!grant.itemInstance||grant.id!=='detect-magic')return false;
  const matches=s.spellItems?.filter(row=>row.instance===grant.itemInstance);
  const wand=matches?.[0];
  check(grant.rank===1&&debit.units===1&&matches?.length===1&&wand.group==='dmg-item-281'&&
    wand.held===true&&!wand.destroyed&&
    wand.holder===actor&&wand.remaining===debit.before,'held wand');
  return true;
}
// Called only for a host-validated profile. Reaction handlers must also bind
// the offered spell to the precise triggering event, not just its rank.
function authorize(s,q,library){
  check(!s.focusSave&&q&&q.schema===1&&Object.keys(q).every(k=>choiceKeys.includes(k))&&
    Number.isSafeInteger(q.revision)&&q.revision===s.revision&&['hero','ally'].includes(q.actor)&&
    Array.isArray(q.targets)&&q.targets.every(id=>typeof id==='string'),'stale decision');
  const p=s.casters[q.actor];
  const unit=s.units[q.actor];
  check(p?.actor===q.actor&&p.edition===library.edition&&unit&&unit.mayCast!==false&&Conditions.traits(s,q.actor).canAct,'caster');
  check(!Conditions.active(s,q.actor,'gaseous-form'),'gaseous caster');
  check(!Conditions.active(s,q.actor,'tensers-transformation'),'transformed caster');
  const row=library.lookup(q.id);
  const matches=Access.funding(p,q.id).filter(g=>g.rank===q.rank&&g.provider===q.provider&&g.mode===q.mode);
  check(row&&matches.length===1,'grant');
  const [grant]=matches;
  if(grant.provider==='feat-mtf-svirfneblin-magic'&&q.id==='nondetection'||
    grant.provider==='race-mpmm-duergar'&&['enlarge-reduce','invisibility'].includes(q.id))
    check(q.targets.length===1&&q.targets[0]===q.actor,'self only');
  const debit=payment(p,grant);
  // Only these projected origins may use the object's action instead
  // of the spell's printed casting time. Their grants are validated again
  // by the physical staff or award adapter before the quote is sealed.
  const override=!!grant.staffInstance&&['awaken','conjure-elemental'].includes(q.id)||
    !!grant.award&&q.id==='misty-step';
  check(override?grant.activation==='action':!Object.hasOwn(grant,'activation'),'activation permission');
  if(!override&&(grant.staffInstance||grant.award||grant.itemInstance))
    check(equal(row.casting,[[1,'action']]),'activation timing');
  const reaction=row.casting.some(([,kind])=>kind==='reaction');
  if(reaction){
    check(!Conditions.traits(s,q.actor).noReaction&&s.turn.prompt?.kind==='reaction'&&s.turn.prompt.actor===q.actor&&s.turn.prompt.rank===q.rank&&
      s.turn.prompt.event===q.trigger&&s.offeredReactions?.includes(q.id),'reaction');
  }else check(q.actor===s.turn.active&&q.trigger===null&&!s.turn.prompt,'turn');
  return {p,row,grant,debit};
}
function create(library,sceneFor,handlers=[]){
  check(new Set(handlers.map(h=>h.id)).size===handlers.length,'duplicate spell handler');
  const counters=handlers.filter(h=>h.id==='counterspell');
  check(counters.length<=1,'duplicate reaction');
  const dialogues=new Map();
  for(const h of handlers.filter(h=>h.kind==='dialogue')){
    check(['sending','speak-with-dead'].includes(h.id)&&!dialogues.has(h.id)&&
      h.level===3&&typeof h.bind==='function'&&typeof h.finish==='function','dialogue');
    h.spec(library.lookup(h.id));
    dialogues.set(h.id,h);
  }
  const locals=new Map();
  for(const h of handlers.filter(h=>h.kind==='local-effect')){
    const level=localRule(h.id)?.level;
    check(level!==undefined&&h.level===level&&library.lookup(h.id)?.level===level&&typeof h.bind==='function'&&
      typeof h.finish==='function'&&h.spec(library.lookup(h.id)).local===true,'local effect');
    locals.set(h.id,h);
  }
  const pairs=handlers.filter(h=>h.kind==='contingency');
  const pair=pairs[0];
  check(pairs.length<=1&&(!pair||pair.id==='contingency'&&pair.level===6),'paired cast');
  if(pair)pair.spec(library.lookup(pair.id));
  const extended=new Map();
  for(const h of handlers.filter(h=>h.kind==='long-effect')){
    check(['create-homunculus','heroes-feast'].includes(h.id)&&!extended.has(h.id)&&
      h.level===6&&typeof h.bind==='function'&&typeof h.finish==='function','long effect');
    h.spec(library.lookup(h.id));
    extended.set(h.id,h);
  }
  const nativeRound=handlers.find(h=>h.kind==='direct-round');
  if(nativeRound)check(((nativeRound.id==='regenerate'&&nativeRound.level===7)||
    (nativeRound.id==='detect-magic'&&nativeRound.level===1))&&nativeRound.initiative===true&&
    typeof nativeRound.subjectFor==='function','native casting clock');
  const spec=register(library,handlers.filter(h=>h!==nativeRound&&h.id!=='counterspell'&&h.kind!=='dialogue'&&h.kind!=='local-effect'&&h!==pair&&h.kind!=='long-effect'));
  const reactions=require('./spell-engine/reactions.cjs').create({
    counter:counters[0],library,sceneFor,authorize,pay,resolve,componentsFor
  });
  // Keep native healing, the paired reservation and the meal's paid
  // ingredient on their original resolvers throughout the casting clock.
  const directSubject=id=>['regenerate','motivational-speech','detect-magic','water-breathing','water-walk','feign-death'].includes(id);
  function initiative(id){
    return (id===nativeRound?.id&&nativeRound?.initiative===true)||locals.get(id)?.initiative===true||
      (id==='contingency'?pair:['heroes-feast','create-homunculus'].includes(id)?extended.get(id):null)?.initiative===true;
  }
  function review(s,q,continuing=false,linkedCast=false){
    check(!s.interrupt&&!s.pendingFortune&&!s.pendingBlast&&!s.pendingLevitation&&!s.pendingWhirlwindThrow&&!s.pendingWhirlwindFalls&&
      !s.barbsVerdict&&(!s.pending||continuing),'pending cast');
    const {p,row,grant,debit}=authorize(s,q,library);
    check(['cantrip','slot','use','ritual'].includes(q.mode),'grant');
    if(q.mode==='ritual'){
      check(row.tags.includes('ritual')&&q.rank===row.level&&!grant.pool,'ritual');
      if(p.cls==='wizard')check(p.components.items.some(i=>i.type==='book'&&i.quantity>0),'spellbook');
    }
    const split=row.id==='flame-strike'&&grant.rank>row.level;
    check(split?['fire','radiant'].includes(q.boost):!Object.hasOwn(q,'boost'),'damage choice');
    const dialogue=dialogues.get(q.id);
    // Only the sealed pair can request a private local handler. Do not
    // add standalone choices or weaken the reader's handler selection.
    const local=linkedCast&&localRule(q.id)?require('./spell-build/bind.cjs').bind(library,[q.id])[0]:locals.get(q.id);
    const paired=pair&&q.id===pair.id;
    const needsDecision=local?localRule(q.id).decision:!!(dialogue||paired);
    check(needsDecision===Object.hasOwn(q,'decision'),'decision reference');
    const timed=extended.get(q.id);
    const special=dialogue||timed||(paired&&pair);
    const effect=local?local.spec(row,grant):special?special.spec(row):spec(row,grant,p,q.boost);
    if(grant.staffInstance||grant.award||grant.itemInstance){
      if(grant.staffInstance)
        check(require('./dm-spell-staff.cjs').exempt(s,q.actor,grant,debit),'staff activation');
      else if(grant.award)
        debit.award=require('./dm-spell-awards.cjs').price(s,q.actor,grant,debit);
      else check(fromDetectionWand(s,q.actor,grant,debit)||
        require('./dm-spell-wands.cjs').exempt(s,q.actor,grant,debit),'item activation');
      effect.component={verbal:false,somatic:false};
    }else if(grant.special){
      effect.component=require('./dm-spell-special.cjs').bind(p,grant,q,effect.component);
      const {serial,ki,remaining,daily,pact}=grant.special;
      debit.feature={serial,ki,remaining,daily,pact};
      check(['action','bonus'].includes(row.casting[0][1])&&!Object.hasOwn(q,'ready'),'feature activation');
    }else if(grant.mode==='use'||grant.mode==='slot'&&grant.provider.startsWith('race-mpmm-')||
      grant.mode==='cantrip'&&['feat-sato-scion-of-the-outer-planes','feat-tce-telekinetic'].includes(grant.provider)){
      effect.component=require('./dm-spell-traits.cjs').components(p,grant,effect.component);
    }
    if(effect.component.verbal)check(Conditions.traits(s,q.actor).canSpeak,'verbal component');
    const components=Components.plan(componentsFor(s,p),effect.component);
    const scene=sceneFor(s,q.actor);
    check((effect.target.kind==='point')===Object.hasOwn(q,'point'),'point');
    const binding=local?local.bind(s,q,scene,components,grant,debit):timed?timed.bind(s,q,scene,components,grant,debit):dialogue?dialogue.bind(s,q,scene,effect.target):
      (effect.bind??World.bind)(scene,q.actor,effect.target,q.targets,q.point);
    const reservation=paired?pair.reserve(s,q,components,debit,linked=>review(s,linked,continuing,true)):null;
    if(reservation){
      binding.reservation=reservation.seal;
      debit.linked=reservation.linked.debit;
    }
    if(timed)check(binding.reservation&&q.targets.length===0,'duration subjects');
    else if(local||dialogue||paired)check(equal(binding.result.ids,q.targets),'decision subjects');
    else if(effect.flight)check(q.condition===undefined&&binding.result.ids.every(id=>s.units[id]&&!s.units[id].dead),'flight');
    else if(effect.apply)check(q.condition===undefined&&q.targets.length===1&&q.targets[0]===q.actor,'recipient');
    else if(effect.hit){
      const visibility=Attacks.validate(s,q,binding.result);
      if(visibility)binding.visibility=visibility;
    }
    else if(effect.save)Saves.validate(s,q,effect,binding.result);
    else Support.validate(s,q,effect);
    if((effect.hit||effect.save)&&Saves.hasAuras(s))
      binding.auras=Saves.measure(s,effect,binding.result,scene);
    if(effect.hold||effect.selected){
      check(equal(binding.result.ids,q.targets),'chosen targets');
      binding.types=q.targets.map(id=>s.units[id].type);
    }
    const multiple=local&&q.id==='plant-growth';
    if(multiple)check(equal(row.casting,[[1,'action'],[8,'hour']])&&
      [0,1].includes(binding.castingIndex),'casting choice');
    else check(row.casting.length===1&&!Object.hasOwn(binding,'castingIndex'),'casting choice');
    const [count,kind]=grant.activation==='action'?[1,'action']:row.casting[multiple?binding.castingIndex:0];
    const long=kind==='minute'||kind==='hour'||q.mode==='ritual';
    check(!long||s.context==='field'||initiative(q.id)&&s.encounter?.castingRounds===q.id&&
      require('./spell-world/pending.cjs').minuteAllowed(q.id,q.mode,q.rank,s.context)&&q.provider==='class'&&
      (kind==='hour'||kind==='minute'||q.mode==='ritual'&&kind==='action')&&
      count*(kind==='hour'?3600:kind==='minute'?60:6)+(q.mode==='ritual'?600:0)===require('./spell-world/pending.cjs').castSeconds(q.id,q.mode)&&
      ['board','room'].includes(s.context)&&s.context===s.encounter.mode&&s.turn.active===s.encounter.actor&&
      !s.turn.bonusCast,'casting time');
    if(long&&s.context!=='field'&&directSubject(q.id)){
      const offered=(local??nativeRound).subjectFor(s);
      check(offered?.rank===q.rank&&equal(offered.targets,q.targets),'timed subjects');
    }
    const ready=Object.hasOwn(q,'ready');
    if(Conditions.active(s,q.actor,'power-word-pain')){
      check(!long&&!ready&&kind!=='reaction'&&!s.counterOffers,'unresolved pain timing');
      binding.pain=require('./spell-levels/7/power-word-pain.cjs').active(s,q.actor);
    }
    if(ready){
      // Limited to a preselected touch recipient, with a witnessed trigger
      // supplied by the host. Do not silently bypass a possible counter.
      check(q.id==='cure-wounds'&&kind==='action'&&q.mode==='slot'&&s.context==='board'&&
        s.readyOffers?.[q.actor]?.includes(q.ready)&&!s.turn.held[q.actor]&&
        !Object.values(s.counterOffers??{}).some(ids=>ids.includes(q.actor)),'ready');
    }
    const old=continuing?null:Focus.current(s,q.actor);
    const replace=old&&(effect.focus||long||ready)?old.instance:null;
    const initial=old?.held&&replace!==null?Timing.loseFocus(s.turn,q.actor):s.turn;
    const turn=ready?Timing.ready(initial,q.actor,q.rank,q.ready):Timing.use(initial,q.actor,long?'action':kind,q.rank);
    const healing=effect.heal;
    if(healing&&healing.flat===null)healing.flat=grant.attack-p.proficiency;
    const seconds=long?(q.mode==='ritual'?600:0)+count*(kind==='hour'?3600:kind==='minute'?60:6):0;
    const preview={...structuredClone(q),edition:p.edition,kind,seconds,pool:grant.pool,replace,
      ending:replace!==null?old.spell:null,material:components.consume?components.itemId:null,
      healing:healing?{min:Math.max(0,healing.count+healing.flat),
        max:Math.max(0,healing.count*healing.sides+healing.flat)}:null};
    if(components.method==='bundle'&&components.consume){
      preview.material=components.items.filter(i=>i.spent).map(i=>({id:i.itemId,quantity:i.spent,copper:i.copper}));
    }
    if(q.condition)preview.conditionKind=q.condition==='exhaustion'?'exhaustion':
      Conditions.list(s,q.targets[0]).find(c=>c.id===q.condition).kind;
    // Private approval only. Project individual display fields, never this
    // digest, target positions, cover, prices or hidden occupants to the UI.
    const facts=[binding,components,grant,effect,grant.pool?p.pools[grant.pool]:null];
    if(debit.award)facts.push(debit.award);
    preview.binding=createHash('sha256').update(JSON.stringify(facts)).digest('hex');
    // Live geometry and clock may change during a long cast. Seal the
    // original selection separately and remeasure before the first debit.
    const directRound=long&&s.context!=='field'&&directSubject(q.id);
    const continuation=long&&(local&&needsDecision||directRound)?createHash('sha256').update(JSON.stringify([
      {...q,revision:0},binding.castingIndex,binding.result.reference,seconds,grant,debit])).digest('hex'):null;
    return {preview,turn,components,effect,result:binding.result,debit,reservation,continuation,seal:timed&&binding.reservation,
      pain:!!binding.pain};
  }
  const quote=(s,q)=>review(s,q).preview;
  // Host inspection of the same reviewed transaction. No second resolver or
  // payable command. Only the opaque public menu is safe for a client.
  function plan(s,q){
    const {preview:a,effect,debit}=review(s,q);
    const {apply,bind,...parameters}=effect;
    const items=a.material===null?[]:Array.isArray(a.material)?a.material:[{id:a.material,quantity:1}];
    return structuredClone({approval:a,rank:a.rank,parameters,
      start:{action:a.seconds?'action':a.kind,seconds:a.seconds,replace:a.replace},
      debit:{when:a.seconds?'completion':'confirmation',...debit,items}});
  }
  function pay(next,q,materials,debit){
    const k=q.actor;
    const spent=Access.spend(next.casters[k],q),held=componentsFor(next,spent);
    let paid=Components.pay(held,materials);
    if(held!==spent)paid={...paid,components:{...paid.components,
      freeHands:paid.components.freeHands+(spent.components.freeHands-held.components.freeHands)}};
    if(debit?.pool)check(paid.pools[debit.pool].remaining===debit.after,'payment changed');
    next.casters[k]=paid;
    if(q.id==='borrowed-knowledge'&&next.effects.some(e=>e.spell===q.id&&e.caster===k))
      require('./spell-levels/2/borrowed-knowledge.cjs').recast(next,k);
    Attacks.reveal(next,k,'cast');
  }
  function resolve(next,q,plan,draw){
    const rolls=[];
    const drawOne=sides=>{
      const value=draw(sides,rolls.length);
      check(Number.isInteger(value)&&value>=1&&value<=sides,'roll');
      rolls.push({sides,value});
      return value;
    };
    let events;
    const frame=(plan.effect.hit||plan.effect.save)&&Saves.hasAuras(next)?sceneFor(next,q.actor):undefined;
    if(plan.effect.hit)events=Attacks.apply(next,q,plan.effect,plan.result,drawOne,frame);
    else if(plan.effect.save)events=Saves.apply(next,q,plan.effect,plan.result,drawOne,frame);
    else if(plan.effect.flight){
      events=plan.result.ids.map(target=>({caster:q.actor,target,spell:q.id,rank:q.rank,instance:next.revision+1,
        concentration:true,start:next.clock,until:next.clock+plan.effect.seconds,speed:plan.effect.flight.speed}));
      next.effects.push(...structuredClone(events));
    }else if(plan.effect.apply){
      const {apply,...effect}=plan.effect;
      const paid=structuredClone(next.casters);
      events=apply(next,structuredClone(q),effect);
      check((!events||Array.isArray(events))&&equal(paid,next.casters),'effect changed payment');
    }else if(!plan.effect.dialogue&&!plan.effect.local)Support.apply(next,q,plan.effect,drawOne);
    next.last={choice:structuredClone(q),rolls};
    if(events)next.last.events=events;
  }
  function finish(s,next,q,result,draw){
    const handler=locals.get(q.id)||dialogues.get(q.id);
    if(!handler||next.pending||next.interrupt||next.last?.countered)return Links.reconcile(s,next);
    const paid=structuredClone(next.casters);
    const out=handler.finish(s,next,sceneFor(s,q.actor),result,draw);
    check(out.revision===s.revision+1&&equal(out.casters,paid),'effect changed payment');
    return Links.reconcile(s,out);
  }
  function respond(s,command,draw){
    const next=reactions.respond(s,command,draw);
    return finish(s,next,s.interrupt.choice,s.interrupt.result,draw);
  }
  function commit(s,q,approved,replace,draw){
    const plan=review(s,q);
    check(equal(plan.preview,approved)&&replace===approved.replace,'confirmation changed');
    const next=structuredClone(s);
    next.turn=plan.turn;
    if(replace!==null)Focus.release(next,q.actor);
    if(plan.preview.seconds){
      next.pending={choice:structuredClone(q),remaining:plan.preview.seconds,components:plan.components};
      if(plan.continuation)next.pending.local={seal:plan.continuation,startedAt:s.clock};
      if(plan.reservation)next.pending.pair={seal:plan.reservation.seal,startedAt:s.clock};
      if(plan.seal)next.pending.extended={seal:plan.seal,startedAt:s.clock};
    }else{
      pay(next,q,plan.components,plan.debit);
      if(plan.pain){
        const rolls=[];
        const pain=require('./spell-levels/7/power-word-pain.cjs').attempt(next,q.actor,sceneFor(s,q.actor),
          require('./dm-spell-instant.cjs').series(rolls,draw));
        if(!pain.passes){
          next.last={choice:structuredClone(q),rolls,pain,wasted:true};
          next.revision++;
          return Links.reconcile(s,next);
        }
        const later=(sides,i)=>draw(sides,i+rolls.length);
        resolve(next,q,plan,later);
        next.revision++;
        const out=finish(s,next,q,plan.result,later);
        out.last.pain=pain;out.last.rolls=[...rolls,...out.last.rolls];
        return out;
      }
      if(q.ready){
        next.turn.held[q.actor].cast={choice:structuredClone(q),effect:plan.effect,instance:s.revision+1};
      }else if(!reactions.begin(next,q,plan))resolve(next,q,plan,draw);
    }
    next.revision++;
    return finish(s,next,q,plan.result,draw);
  }
  // The host observes the trigger. A later reply can use only that prompt.
  function readyEvent(s,event,draw){
    const {kind,actor,revision,number,triggerId}=event;
    const hold=s.turn.held[actor];
    check(hold?.cast&&s.revision===revision&&!s.interrupt&&!s.review&&!s.pending&&
      !s.pendingFall&&hold.triggerId===triggerId&&Conditions.traits(s,actor).canAct,'held spell');
    const next=structuredClone(s);
    if(kind==='signal')next.turn=Timing.signal(s.turn,actor,number,triggerId);
    else{
      check(s.turn.prompt?.kind==='release','release prompt');
      if(kind==='pass')next.turn=Timing.pass(s.turn,actor,number);
      else{
        check(kind==='release','release');
        const {choice,effect}=hold.cast;
        const {result}=World.bind(sceneFor(s,actor),actor,effect.target,choice.targets);
        Support.validate(s,choice,effect);
        next.turn=Timing.release(s.turn,actor,number);
        resolve(next,choice,{effect,result},draw);
      }
    }
    next.revision++;
    return next;
  }
  // A trusted clock advances a long field cast. The adapter checks external
  // interruptions before every step. Loss before completion costs no slot.
  function progress(s,revision,seconds,interrupt,draw){
    check(s.pending&&s.revision===revision&&Number.isInteger(seconds)&&(seconds>0||interrupt&&seconds===0)&&
      seconds<=s.pending.remaining&&typeof interrupt==='boolean','pending cast');
    const next=structuredClone(s);
    const {choice,components}=next.pending;
    if(s.context!=='field'){
      check(require('./spell-world/pending.cjs').minuteAllowed(choice.id,choice.mode,choice.rank,s.context)&&initiative(choice.id)&&
        s.encounter?.castingRounds===choice.id&&(interrupt?seconds===0:
          seconds===6&&s.turn.actions===0&&s.pending.round===s.encounter.round),'initiative interval');
    }
    Links.elapse(next,seconds);
    // A suppressed hold can resume during this step and cancel the cast.
    if(!next.pending){
      next.revision++;
      return Links.reconcile(s,next);
    }
    next.pending.remaining-=seconds;
    let resolved;
    if(interrupt)next.pending=null;
    else if(!next.pending.remaining){
      const q={...choice,revision};
      next.turn=Timing.next(next.turn,q.actor);
      const plan=review(next,q,true);
      check(equal(plan.components,components),'materials changed');
      const local=next.pending.local;
      check((local?.seal??null)===plan.continuation&&(!local||next.clock-local.startedAt===plan.preview.seconds),
        'local cast changed');
      const reserved=next.pending.pair;
      check(plan.reservation?.seal===reserved?.seal,'paired payment changed');
      const interval=next.pending.extended;
      check(plan.seal===interval?.seal&&(!interval||next.clock-interval.startedAt===plan.preview.seconds),
        'long cast changed');
      pay(next,q,plan.components,plan.debit);
      if(interval){
        next.pending=null;
        return Links.reconcile(s,extended.get(q.id).finish(next,q,interval.startedAt,draw,plan.result));
      }
      if(plan.reservation){
        const {request,linked}=plan.reservation;
        pay(next,request,linked.components,linked.debit);
        next.pending=null;
        return Links.reconcile(s,pair.arm(next,q,plan.reservation,reserved.startedAt,library));
      }
      resolve(next,q,plan,draw);
      next.pending=null;
      if(locals.has(q.id))resolved={q,result:plan.result};
    }
    next.revision++;
    return resolved?finish(s,next,resolved.q,resolved.result,draw):Links.reconcile(s,next);
  }
  function repeat(s,event,draw){
    check(!s.focusSave,'pending saving throw');
    return Links.reconcile(s,Saves.repeat(s,event,draw,Saves.hasAuras(s)?sceneFor(s,event.actor):undefined));
  }
  return {quote,plan,commit,progress,readyEvent,repeat,repeatDue:(s,actor)=>Saves.due(s,actor).length>0,
    offers:reactions.offers,respond,
    ...(pair?{activate:pair.activate}:{}),
    ...(extended.has('heroes-feast')?{eat:extended.get('heroes-feast').eat,
      attend:extended.get('heroes-feast').attend}:{})};
}
module.exports={create,authorize};
