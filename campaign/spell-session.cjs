// Joined spell reader for disposable sessions. A server-owned candidate list
// supplies witnessed target names and grant choices. The phone sees only
// revision-bound action IDs and public labels. No loader registers this yet.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {open}=require('./spell-world/cast.cjs');
const {create:decisions}=require('./spell-decision.cjs');
const World=require('./spell-world/targets.cjs');
const Support=require('./spell-support.cjs');
const Focus=require('./spell-focus.cjs');
function check(ok){if(!ok)throw Error('Spell decision is no longer available.')}
function caption(library,ticket,target){
  const a=ticket.approval;
  const seconds=a.seconds;
  const time=[Math.floor(seconds/60)?Math.floor(seconds/60)+'m':'',seconds%60?seconds%60+'s':''].filter(Boolean).join(' ');
  const payment=a.mode==='cantrip'?'Cantrip':a.mode==='slot'?'Slot '+a.rank:
    a.mode==='ritual'?'Ritual · No slot':null;
  // Unreviewed provider costs and consumable labels must remain unavailable.
  check(payment&&a.provider==='class'&&a.material===null);
  return [library.lookup(a.id).name,target,payment,time,a.healing&&('Heal '+a.healing.min+'–'+a.healing.max),
    a.replace!==null&&'Ends current concentration'].filter(Boolean).join(' · ');
}
function create({library,geometryFor,handlers=[],candidates,transitions=()=>[],transition,present,landing,inventory,endTurn,ongoing,worldArrivals=false,countercharmFor}){
  const song=countercharmFor&&require('./countercharm10.cjs').bind(countercharmFor);
  const cast=open(library,geometryFor,handlers);
  const engine=decisions(library,cast.scene,handlers);
  const follow=ongoing&&require('./spell-followups.cjs').create({library,geometryFor,scene:cast.scene,handlers,ongoing,worldArrivals});
  function reaction(s){
    // The witnessed counterOffers list is supplied by the host before the
    // original commitment. The current responder may differ from turn.active.
    const offers=engine.offers(s);
    check(offers.length&&offers.every(c=>c.actor===offers[0].actor));
    const actor=offers[0].actor,g=geometryFor(s,actor);
    check(g?.mode===s.context&&g.stamp===s.sceneStamp&&!s.travelPending);
    const choices=offers.flatMap(cmd=>{
      if(cmd.kind==='pass')return [{verb:'pass',label:'Decline reaction',command:cmd}];
      const a=cmd.approval;
      if(a.mode!=='slot'||a.provider!=='class')return [];
      const pool=s.casters[actor].pools[a.pool];
      const label='Counterspell · '+(a.pool==='pact'?'Pact slot ':'Slot ')+a.rank+' · '+pool.remaining+' left';
      return [{verb:'reaction',label,command:{kind:'consider',cmd,label}}];
    });
    if(!s.counterReview)return choices;
    const {cmd,label}=s.counterReview;
    check(choices.some(r=>equal(r.command,s.counterReview)));
    return [{verb:'confirm',label:'Confirm · '+label,command:cmd},
      {verb:'cancel',label:'Back to reactions',command:{kind:'reconsider',actor}}];
  }
  function release(s){
    const {actor,event:number,triggerId}=s.turn.prompt;
    const {choice,effect}=s.turn.held[actor].cast;
    const command={actor,number,triggerId,revision:s.revision};
    const rows=[{verb:'pass',label:'Keep holding the spell',command:{kind:'ready-pass',...command}}];
    // Range and line of sight can change between preparing and releasing.
    // Always allow a decline, even when the original target can no longer be reached.
    try{
      const g=geometryFor(s,actor);
      check(g?.mode===s.context&&g.stamp===s.sceneStamp&&!s.travelPending);
      World.bind(cast.scene(s,actor),actor,effect.target,choice.targets);
      Support.validate(s,choice,effect);
      rows.unshift({verb:'reaction',label:'Release '+library.lookup(choice.id).name+' · Slot already spent',
        command:{kind:'ready-release',...command}});
    }catch{/* Leave only the pass option. */}
    return rows;
  }
  function boundaries(s){
    return Array.from(transitions(s),({label,key,verb='go'})=>{
      check(typeof key==='string'&&typeof label==='string'&&transition&&
        (s.review?.boundary?['confirm','cancel']:['go','ability']).includes(verb));
      return {verb,label,command:{kind:'boundary',key}};
    });
  }
  function list(s){
    if(s.focusSave)return Focus.options(s).map(command=>({
      verb:'reaction',command,label:command.spendResistance?
        'Use Resistance · Add 1d4 to the concentration save':'Save without using Resistance'
    }));
    if(s.interrupt)return reaction(s);
    if(s.pendingFall)return [];
    if(s.turn.prompt?.kind==='release')return release(s);
    if(song&&s.review?.countercharm)return song.rows(s);
    if(s.review?.boundary)return boundaries(s);
    if(s.review){
      const {ticket,label}=s.review;
      const ending=ticket.approval.ending;
      return [{verb:'confirm',label:'Confirm · '+label,command:{kind:'cast',ticket}},
        {verb:'cancel',label:ending?'Keep '+library.lookup(ending).name:'Cancel',command:{kind:'cancel'}}];
    }
    if(s.pending)return [];
    const rows=[],counts=new Map();
    if(follow)for(const {ticket,label} of follow.offers(s)){
      counts.set(label,(counts.get(label)||0)+1);
      rows.push({verb:'ability',label,command:{kind:'review',ticket,label}});
    }
    for(const {choice,target} of candidates(s)){
      let ticket,label;
      try{
        const staged=inventory?.project?inventory.project(s,choice):s;
        ticket=cast.quote(staged,choice);
        if(present){
          const plan=engine.plan(staged,choice);
          check(equal(ticket.approval,plan.approval));
          if(plan.debit.feature)check(inventory?.record&&!choice.ready&&plan.debit.when==='confirmation');
          if(plan.debit.pool?.startsWith('item-')||plan.debit.award||choice.provider.startsWith('staff-')){
            check(inventory);
            inventory.checkPlan(staged,choice,plan.debit);
          }
          label=present(staged,plan,target);
        }else label=caption(library,ticket,target);
        if(!label)continue;
      }catch{continue}
      counts.set(label,(counts.get(label)||0)+1);
      rows.push({verb:'ability',label,command:{kind:'review',ticket,choice,label}});
    }
    if(song)for(const row of song.rows(s)){
      counts.set(row.label,(counts.get(row.label)||0)+1);
      rows.push(row);
    }
    for(const row of boundaries(s)){
      if(row.verb==='ability')counts.set(row.label,(counts.get(row.label)||0)+1);
      rows.push(row);
    }
    // Distinct paid choices must be distinguishable before and during
    // confirmation. The host must supply a witnessed label to break ties.
    return present||follow?rows.filter(r=>r.verb!=='ability'||counts.get(r.label)===1):rows;
  }
  // The journal revision advances even on a cancelled preview. The game
  // revision advances only when game state changes. Never reuse old buttons.
  function menu(snapshot,play){
    const {state:s,revision,page}=snapshot;
    let rows=list(s);
    // Page only after checking legality and duplicate labels across the
    // entire list. The private choices never cross the desktop boundary.
    if(page!==undefined){
      const size=12,total=Math.max(1,Math.ceil(rows.length/size));
      check(Number.isSafeInteger(page)&&page>=0&&page<total);
      if(total>1){
        rows=rows.slice(page*size,(page+1)*size);
        const link=(label,to)=>({verb:'page',label:label+' · Page '+(to+1)+' of '+total,
          command:{kind:'page',to}});
        if(page)rows.push(link('Previous',page-1));
        if(page+1<total)rows.push(link('Next',page+1));
      }
    }
    check(rows.length<=512);
    const actions=rows.map(({label,verb},i)=>({id:'s'+revision+'-'+i,label,verb}));
    const terms=[play,revision,s.turn.active,actions];
    const seal=song&&rows.find(r=>r.command.countercharm)?.command.countercharm;
    if(seal)terms.push(seal);
    const stamp=createHash('sha256').update(JSON.stringify(terms)).digest('hex');
    const responder=s.focusSave?{actor:s.focusSave.actor}:s.interrupt?{actor:engine.offers(s)[0].actor}:
      s.turn.prompt?.kind==='release'?{actor:s.turn.prompt.actor}:{};
    return {...responder,actions,stamp,resolve:(expected,id)=>{
      const i=actions.findIndex(a=>a.id===id);
      check(stamp===expected&&i>=0);
      return structuredClone(rows[i].command);
    }};
  }
  function apply(s,command,draw){
    if(s.focusSave)return Focus.respond(s,command,draw);
    if(command.kind==='injury'){
      check(!s.travelPending&&!s.pendingContacts&&!s.spellPath&&command.stamp===s.sceneStamp);
      const actor=command.actor;
      const options={auraScene:cast.scene(s,actor)};
      return require('./spell-engine/attacks.cjs').injury(s,command,draw,options);
    }
    if(s.interrupt){
      const {counterReview,...clean}=s;
      // Only the host clock can expire a prompt. Expiry is never a menu ID.
      if(command.kind==='expire')return engine.respond(clean,command,draw);
      check(reaction(s).some(r=>equal(r.command,command)));
      if(command.kind==='consider')return {...s,counterReview:structuredClone(command)};
      if(command.kind==='reconsider')return clean;
      return engine.respond(clean,command,draw);
    }
    if(command.kind==='elapsed'){
      check(!s.review&&s.pending);
      return cast.advance(s,command.revision,command.seconds,command.interrupt,draw);
    }
    // A signal comes from the host's observations, never from the menu.
    if(command.kind==='ready-signal'){
      check(s.context==='board'&&!s.travelPending);
      return engine.readyEvent(s,{...command,kind:'signal'},draw);
    }
    check(list(s).some(row=>equal(command,row.command)));
    if(song&&(command.countercharm||s.review?.countercharm))return song.execute(s,command);
    if(command.kind==='ready-pass'||command.kind==='ready-release')
      return engine.readyEvent(s,{...command,kind:command.kind.slice(6)},draw);
    if(command.kind==='review'){
      const {choice,ticket,label}=structuredClone(command);
      if(ticket.follow)return {...s,review:{ticket,label}};
      return {...s,review:{choice,ticket,label}};
    }
    if(command.kind==='boundary'){
      // Repeat saves resolve before the outgoing turn changes. The host
      // identifies actual turn endings and supplies the monotonic turn ID.
      // Fold both parts into this one revision, including the ordered dice.
      const actor=s.turn.active,turn=endTurn?.(s,command.key);
      const due=engine.repeatDue(s,actor);
      let staged=structuredClone(s);
      if(due&&turn!=null){
        staged=engine.repeat(s,{kind:'repeat-save',revision:s.revision,actor,turn},draw);
        staged.revision=s.revision;
      }
      const next=transition(staged,command.key);
      if(due&&next.turn.active!==actor)check(turn!=null);
      check(next&&next.revision===s.revision+1&&!next.review&&!next.pending);
      return next;
    }
    const {review,...clean}=s;
    if(command.kind==='cancel')return clean;
    check(command.kind==='cast'&&review);
    if(review.ticket.follow){
      check(follow&&list(clean).some(({command:c})=>c.kind==='review'&&
        c.label===review.label&&equal(c.ticket,review.ticket)));
      return follow.commit(clean,review.ticket,draw);
    }
    if(present)check(list(clean).some(({command:c})=>c.kind==='review'&&
      c.label===review.label&&equal(c.choice,review.choice)&&equal(c.ticket,review.ticket)));
    const staged=inventory?.project?inventory.project(clean,review.choice):clean;
    const next=cast.confirm(staged,review.choice,review.ticket,review.ticket.approval.replace,draw);
    const external=review.ticket.approval.pool?.startsWith('item-')||inventory?.source?.(review.choice);
    if(external||inventory?.record&&!next.pending&&!review.choice.ready){
      check(inventory&&present&&!next.pending);
      return inventory.pay(staged,next,review.choice,draw,clean);
    }
    return next;
  }
  function execute(s,command,draw){
    // The floor query and reaction clock come exclusively from this reader.
    // A public action carries neither landing coordinates nor a closure flag.
    if(s.pendingFall&&!s.interrupt&&!s.focusSave){
      check(landing&&equal(command,{kind:'land',revision:s.revision}));
      return landing.settle(s,s.revision,landing.floor,landing.closed,draw);
    }
    const next=apply(s,command,draw);
    return landing&&next.revision===s.revision+1?landing.stage(s,next,landing.floor):next;
  }
  return {menu,execute};
}
module.exports={create};
