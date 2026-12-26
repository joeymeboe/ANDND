'use strict';
// Sole desktop transition entry for this edition. Never deserialize or
// trust offers, effect rows, derived facts or positions from the phone.
const {isDeepStrictEqual:eq}=require('node:util');
const {Area:A,Characters:C,AreaPlay:P}=require('./game-runtime.cjs');
const {check,fields,integer}=require('./rules-expansion/record.cjs');
const {pins,sources}=require('./dm-house-sources43.cjs');
const G=require('./room-geometry43.cjs');
const Volley=require('./session-volley.cjs');
const E=require('./dm-house-events43.cjs');
const lifecycle=require('./dm-house-lifecycle43.cjs');
const powersSource=require('./session-powers43.cjs');
const T=require('./dm-house-crossings43.cjs');
const rooms=require('./dm-house-rooms43.cjs');
const awards=require('./dm-house-awards43.cjs');
const incidents=require('./dm-house-incidents43.cjs');
const economy=incidents.ActionEconomy;
const {effect,tag,canSee}=E;
const guard=fn=>(...args)=>{try{return fn(...args)}catch{throw Error('Campaign choice unavailable.')}};
// One replay step for a revalidated routine action. Earlier histories
// retain their original reader, prompts, rolls and head sequence.
const mystic=Object.hasOwn(C.creator2.classes,'mystic')?require('./mystic10/powers-rules.cjs'):null;
const readerVersion=41,runVersion='house.1.reader.'+readerVersion;
// Only restore creates these input objects. Share the historical selection
// across survey readers without adding an argument or a client option.
const replayRules=new WeakMap();
function open(){return reader(new WeakMap())}
function reader(cache,legacy={}){
  const {content:legacyContent,stance:legacyStance,con:legacyCon,targets:legacyTargets,economy:legacyEconomy}=legacy;
  const source=sources(),atlas=T.floorPlan(G.load(G.full));
  const {x,geo}=require('./shared-world/index.cjs').extend(source,atlas,legacyContent);
  const world=T.bind(x,geo);
  const rest=require('./session-rest43.cjs').create(E);
  const catchUp=awards.thresholds(x.rules);
  const powers=powersSource.create(E,require('./dm-house-subjects43.cjs').bind(x,geo),
    readerVersion>=11?require('./personal-flames11.cjs'):null);
  const fixtures=require('./dm-house-fittings43.cjs').bind(x);
  const carry=readerVersion>=10?require('./carry-weight10.cjs').bind(x):null;
  const risk=incidents.bind(x,world,fixtures,readerVersion>=18);
  const heroes={creator:2,classes:Object.keys(C.creator2.classes),packs:[]};
  const area=A.read(A.pack({format:1,campaign:'local',area:'inside',revision:1,rules:'5e-2014',
    title:'House',startLevel:1,entry:'entry',places:[{id:'entry',name:'Entrance',text:'Outside.'}],
    clock:null,people:[],items:[],routes:[],facts:[],events:[],heroes}));
  const rules=tag([runVersion,pins,G.full,fixtures.revision,risk.revision,area.digest]);
  const revision=tag(['andnd.house',rules,x.inventory.edition]);
  // History is a compact stream of offered choice IDs. The head commits to
  // its predecessor, the exact action and effects, and the derived state.
  // Each historical reader keeps its own geometry and offer cache. The
  // validated head chain is shared so a current choice can follow an old save.
  const readers=new Map();
  function withVersion(version,fn){
    return T.withSurvey(version,()=>{
      if(!readers.has(version))readers.set(version,reader(cache,legacy));
      return fn(readers.get(version));
    });
  }
  function published(play,prev,rows){
    const {history,...payload}=play;
    const state=A.freeze({revision,play});
    const head=tag([revision,prev?.head??null,history.at(-1)??null,payload,rows]);
    cache.set(state,{head,prev,revision:play.revision,rows:A.freeze(rows),survey:prev?T.version():0,
      rosterCon:prev?.rosterCon||history.at(-1)?.rosterCon===1,
      rosterTargets:prev?.rosterTargets||history.at(-1)?.rosterTargets===1,
      economy58:prev?.economy58||history.at(-1)?.economy58===1});
    return state;
  }
  function start(input){
    fields(input,['play','seed','partyBuild'],carry?['creationRules','campaign']:[]);
    check(/^[0-9a-f]{32}$/.test(input.play)&&typeof input.play==='string'&&integer(input.seed,0,0xffffffff));
    check(P.canBuild(area,input.partyBuild,input.creationRules));
    mystic?.party(C,input.partyBuild,input.creationRules);
    const s=E.start(x,input);
    if(Object.hasOwn(input,'campaign')){
      const a=x.content.adventure;
      check(a&&input.campaign===a.source.pack.id&&!legacyContent);
      s.campaign=input.campaign;
      s.journey={revision:a.revision,done:[],used:[],flags:{},stock:{},water:a.source.pack.components.water.capacities.map(()=>0)};
      s.journey.restInterval=a.source.restInterval;
      s.journey.rosters={};
      for(const [place,[lo,hi]] of Object.entries(a.source.pack.encounters)){
        const count=lo===hi?lo:lo+E.die(s,hi-lo+1)-1;
        const id=s.campaign+'-'+place;
        s.journey.rosters[id]='enc-'+id+'-'+count;
      }
      s.grouped=true;s.following=true;s.started=true;
      const area=a.areas.find(v=>v.id===a.start),node=x.content.nodes[a.start];
      for(const [i,k] of T.actors.entries()){
        s.members[k].visited=[];s.members[k].seen=[];
        const at=node.at(area.spawn[i]);check(node.byAt.has(String(at)));
        world.land(s,k,at,canSee);
      }
    }
    if(carry)s.creationRules=require('../game/optional-rules.js').normalize({v:1,values:input.creationRules??{}}).values;
    return published(s,null,[]);
  }
  function restore(saved,expected){
    if(cache.has(saved)){check(cache.get(saved).head===expected);return saved}
    fields(saved,['revision','play']);
    check(saved.revision===revision);
    const {play,seed,partyBuild,history}=saved.play;
    check(Array.isArray(history)&&history.length<=A.maxHistory&&saved.play.revision===history.length);
    // A historical transition is accepted only when replay regenerates the
    // very same marker, rows, state and head. Never trust the requested map.
    const v2=history.findIndex(cmd=>cmd.survey===2);
    if(v2>=0){check(v2>0);return replay(1)}
    try{return replay(2)}catch(error){
      if(!saved.play.members||!Object.values(saved.play.members).some(m=>
        m.visited?.includes('h6a735825d26f76a')||m.place==='h6a735825d26f76a'))throw error;
      return replay(1);
    }
    function replay(version){
      let current=start({play,seed,partyBuild,...(saved.play.campaign?{campaign:saved.play.campaign}:{}),...(carry?{creationRules:saved.play.creationRules}:{})});
      for(const entry of history){
        const {survey,worldRevision,stance,rosterCon,rosterTargets,economy58,returnTogether,...cmd}=entry;
        check(stance===undefined||stance===1);
        check(rosterCon===undefined||rosterCon===1);
        check(rosterTargets===undefined||rosterTargets===1);
        check(returnTogether===undefined||returnTogether===1);
        check(economy58===undefined||economy58===1);
        if(worldRevision!==undefined)check(worldRevision===x.content.identity);
        if(survey!==undefined){
          check((survey===2||survey===3||survey===4||survey===5||survey===6)&&survey>version&&survey<=T.version());
          version=survey;
        }
        fields(cmd,['id'],['advance','routine','spatial',...(carry?['carry','quickRitual','extendedBuffs','houseLevels','triplePsi','tripleMoxie']:[])]);
        const {spatial,...intent}=cmd;
        check(spatial===undefined||spatial===1||spatial===2);
        const input={...intent,head:cache.get(current).head};
        replayRules.set(input,{con:rosterCon===1,targets:rosterTargets===1,economy:economy58===1,returnTogether:returnTogether===1});
        current=version===T.version()?choose(current,input,spatial??false,worldRevision===undefined,stance===1):
          withVersion(version,old=>old.choose(current,input,spatial??false,worldRevision===undefined,stance===1));
      }
      check(cache.get(current).head===expected&&eq(saved,current));
      return current;
    }
  }
  function trusted(state){const record=cache.get(state);check(record);return record}
  // Derive the shared player history from verified commits, never the
  // incoming command stream. A second witness does not duplicate an event.
  function gameLog(state,since=0,budget=1024*1024){
    const groups=[],feedback=require('./combat-feedback.cjs');
    for(let c=trusted(state);c.prev&&c.revision>since;c=c.prev){
      const arrivals=new Set();
      const rows=feedback.timeline(c.rows).flatMap(({result,row})=>{
        if(result)return [result];
        // The House records a separate private arrival for each traveler.
        // Merge only the identical public arrival within this single crossing.
        if(row?.cause==='travel'&&row.line){
          if(arrivals.has(row.line))return [];
          arrivals.add(row.line);
        }
        return row?.line&&row.audience.some(k=>T.actors.includes(k))?[{line:row.line}]:[];
      });
      if(!rows.length)continue;
      const group={revision:c.revision,rows};
      budget-=A.size(JSON.stringify(group))+1;
      if(budget<0)break;
      groups.push(group);
    }
    return groups.reverse();
  }
  function speech(before,after,view){
    const row=trusted(after);
    check(row.prev===trusted(before));
    return require('./session-speech10.cjs').project(revision,x,before.play,after.play,row.rows,view);
  }
  // Project a preference without rewriting a saved head. The next command
  // pins the mode for replay, including toggling back to the default.
  const poolCache=Array.from({length:4},()=>new WeakMap());
  function psiState(state,enabled,moxie=false){
    const record=trusted(state),s=state.play;
    const projections=poolCache[Number(enabled)+2*Number(moxie)];
    if(projections.has(state))return projections.get(state);
    let sheets;
    for(const k of T.actors){
      const prior=s.sheets[k];
      if(!['mystic','pugilist'].includes(prior.cls))continue;
      const [on,flag,key,debt]=prior.cls==='mystic'?[enabled,'triplePsi','psi','psiDebt']:
        [moxie,'tripleMoxie','moxie','moxieDebt'];
      if(!!prior[flag]===on)continue;
      sheets??={...s.sheets};
      const a=sheets[k]=structuredClone(prior);
      if(on)a[flag]=true;else delete a[flag];
      if(!Object.hasOwn(prior.resources,key))continue;
      const old=C.profile(prior).resourceLimits[key].max;
      const spent=old-prior.resources[key]+(prior[debt]||0),max=on?old*3:old/3;
      a.resources[key]=Math.max(0,max-spent);
      if(spent>max)a[debt]=spent-max;else delete a[debt];
    }
    if(!sheets)return state;
    const projected=A.freeze({...state,play:{...s,sheets}});
    cache.set(projected,record);projections.set(state,projected);
    return projected;
  }
  function head(state){return trusted(state).head}
  function member(state,k){
    trusted(state);check(T.actors.includes(k));
    const a=state.play.sheets[k];C.profile(a);
    return a;
  }
  function carried(state,k){
    member(state,k);
    const unit=state.battle?.board?.battle?.units[k]??state.play.fight?.board?.units?.[k];
    return rooms.sheetInventory(state.play,k,unit);
  }
  // A read-only sheet needs the measured total, never the other member's
  // list of possessions, room offers or a synthetic change of actor.
  function memberLoad(state,k,mode){
    trusted(state);check(T.actors.includes(k));
    return carry.inventory(state.play,k,mode);
  }

  const ancestry=new WeakMap(),derived=new Map();
  // Lookup is by reader-owned record identity, never by an incoming head
  // or supplied ledger. Match the ten states kept warm by the runtime.
  function verifiedEffects(state){
    const tip=trusted(state),missing=[];
    let base=tip;
    while(base&&!derived.has(base)&&missing.length<8){
      missing.push({revision:base.revision,head:base.head});
      base=base.prev;
    }
    const previous=derived.get(base);
    if(previous&&base===tip)return previous.ledger;
    // The effects API accepts only ledgers previously issued by this
    // binding. Its synchronous resolver sees just the verified descendant.
    const chain=previous?.chain??{};
    if(!previous)chain.api=require('./session-effects43.cjs').bind(
      {play:state.play.play,edition:revision,rules},header=>resolve(chain.active,header));
    check(!chain.active);
    let ledger;
    try{
      chain.active=state;
      if(previous){
        ledger=previous.ledger;
        for(let i=missing.length-1;i>=0;i--)ledger=chain.api.append(ledger,missing[i]);
      }else ledger=chain.api.rebuild(steps(state));
    }finally{chain.active=null}
    check(ledger.revision===tip.revision&&ledger.play===state.play.play);
    derived.set(tip,{ledger,chain});
    if(derived.size>10)derived.delete(derived.keys().next().value);
    return ledger;
  }
  function steps(state){
    const list=[];
    for(let c=trusted(state);c.prev;c=c.prev)list.push({revision:c.revision,head:c.head});
    return list.reverse();
  }
  function resolve(state,header){
    fields(header,['play','edition','rules','revision','head']);
    let row=trusted(state);
    check(header.edition===revision&&header.rules===rules&&header.play===state.play.play&&
      integer(header.revision,1,row.revision));
    
    if(row.revision>header.revision){
      let index=ancestry.get(state);
      if(!index){
        index=[];
        for(let r=row;r.prev;r=r.prev)index[r.revision]=r;
        ancestry.set(state,index);
      }
      row=index[header.revision];
    }
    check(header.head===row.head);
    return row.rows;
  }
  function paused(s){return !s.pending&&s.revision>A.maxHistory-2&&(!s.ending||
    T.actors.some(k=>s.members[k].status==='alive'&&s.awards.members[k].queue.length))}
  function labels(s,token){
    if(x.content.links[token])return x.content.links[token].label;
    const m=s.members[s.actor],e=world.side(token);
    const suffix=m.seen.includes(e.destination)?x.rules.rooms[e.destination].name:
      e.mode==='stairs'?'Stairs':['door','doorway'].includes(e.mode)?'Door':'Passage';
    const candidates=world.at(m.place).filter(t=>{
      const side=world.side(t);
      return T.admits(s,x,side,s.actor)&&!m.seen.includes(side.destination)&&side.mode===e.mode;
    });
    const number=!m.seen.includes(e.destination)&&candidates.length>1?' '+(candidates.indexOf(token)+1):'';
    return (m.last===token?'Return · ':'Go · ')+suffix+number;
  }
  // An older split return can leave one living traveler at the named
  // exit. Only that traveler can finish onto the matching surveyed street.
  function streetExit(s,k){
    const m=s.members[k];
    if(!s.journey?.outcome||s.ending||s.campaign||s.world.returning||s.fight||
       s.withdrawn||m.status!=='alive'||m.bound||!m.emerged||m.position||m.place!==x.inventory.entry)return;
    return Object.keys(x.content.joins).find(key=>world.side(key).reverse===m.last);
  }
  function options(s,settling=false){
    const k=s.actor,m=s.members[k],list=[];
    const push=(op,key,label,verb=op,mode=null)=>list.push({op,key,mode,verb,label});
    if(s.revision>=A.maxHistory||!settling&&paused(s))return [];
    if(s.pending){
      // A saved burst with no remaining subjects can be canceled safely.
      // Only its already queued confirmation may replay the old effect.
      if(mystic?.targeting(s,s.pending.key)&&mystic.individual(s)&&
         !options({...s,pending:null},true).some(c=>eq(c,s.pending))){
        push('cancel',null,'Cancel');
        return list;
      }
      push('confirm',null,'Confirm · '+s.pending.label);
      push('cancel',null,'Cancel');
      return list;
    }
    if(s.fight){risk.options(s,push);return s.fight.board?list:Volley.menu(s,list)}
    if(s.withdrawn){push('resume',null,'Resume this visit');return list}
    if(s.campaign&&!s.restChoices&&!s.journey.prepared&&!s.ending&&x.content.adventure.source.startLevel>1)
      push('prepare',null,'Prepare party · Level '+x.content.adventure.source.startLevel,'prepare');
    rest.options(s,push);
    if(s.restChoices)return list;
    const w=T.other(k),partner=s.members[w],eligible=key=>s.members[key].status==='alive'&&
      !!C.growth&&s.awards.members[key].queue.length>0;
    if(m.fallen&&!s.ending&&m.status==='alive'){risk.recover(s,push);return list}
    if(eligible(k))push('advance',k,'Advance to level '+s.awards.members[k].queue[0].level);
    if(partner.status==='alive'&&(!s.ending||eligible(w)))push('switch',w,'Control '+s.sheets[w].name);
    if(s.ending&&s.ending!=='Defeat'&&m.emerged&&m.place===x.inventory.entry){
      for(const [key,j] of Object.entries(x.content.joins))
        push('continue',key,'Continue to '+x.rules.rooms[j.place].name,'go');
    }
    if(s.ending)return list;
    if(m.emerged){
      const key=streetExit(s,k);
      if(key)push('continue',key,'Continue to '+x.rules.rooms[x.content.joins[key].place].name,'go');
      return list;
    }
    if(risk.back.turn(s)&&risk.back.turn(s)!==k)return list;
    fixtures.options(s,push);
    if(fixtures.seated(s,k))return list;
    // Retain the original group choice and ID for saved decisions and
    // old outboxes. The phone presents the newer companion controls.
    if(!T.following(s)&&!s.world.rider&&T.here(s,m.place).length===2&&
        (s.grouped||!s.world.returning||s.world.due.includes(w)))
      push('group',null,s.grouped?'Travel separately':'Travel together');
    if(s.grouped&&partner.status==='alive')push('stay',w,'Stay here');
    if(!T.following(s)&&lifecycle.quiet(s)&&lifecycle.quiet({...s,actor:w})&&
       !rooms.onTop(s,w)&&!partner.emerged&&
       risk.allows({...s,actor:w,grouped:false},{origin:partner.place,destination:m.place})&&
       world.seat(s,q=>risk.safeSeat(s,q))!==undefined)
      push('follow',w,'Keep with me');
    if(s.campaign)require('./shared-world/components.cjs').personal(s,x.content.adventure.source,push);
    rooms.localOptions(s,x,push);
    if(canSee(s,k))rooms.contextOptions(s,x,push);
    if(lifecycle.quiet(s))powers.options(s,push);
    if(lifecycle.canSearch(s)&&canSee(s,k))push('recover-ammo',null,'Search for ammunition · 1 min','inspect');
    if(T.movers(s).some(who=>rooms.onTop(s,who)))return list;
    risk.explore(s,push);
    for(const token of world.at(m.place)){
      const edge=world.side(token);
      const link=x.content.links[token];
      if(link?.row&&!x.content.visible(s,link.row))continue;
      if(!risk.allows(s,edge))continue;
      for(const action of T.operations(s,x,token,canSee,E.trained)){
        if(!risk.permits(s,edge,action))continue;
        const suffix=action.skill?' · '+action.skill:'';
        push('gate',token,action.label+suffix,action.skill?'check':'inspect',action.op);
      }
      if(!canSee(s,k)&&!m.known.includes(token))continue;
      const plan=world.plan(s,token);
      if(plan&&risk.canCross(s,plan)&&(!s.world.returning||plan.who.every(id=>s.world.due.includes(id))))
        push('go',token,labels(s,token));
    }
    if(canSee(s,k)||s.world.returning){
      for(const q of world.steps(s)){
        if(risk.obstacle(s,q))continue;
        if(!canSee(s,k)&&!m.cells.some(v=>eq(v,q)))continue;
        const dx=q[1]-m.position[1],dy=q[2]-m.position[2];
        const dir=dx===-1?'north':dx===1?'south':dy===-1?'east':'west';
        push('step',q,'Step '+dir,'step');
      }
    }
    if(m.place===x.inventory.entry&&!s.resolution)push('withdraw',null,'Pause this visit','finish');
    return list;
  }
  function perform(s,c,rows,prior=false,grant=false,completion){
    const k=s.actor,m=s.members[k];
    const turn=s.world.returning&&!s.fight&&c.op!=='continue';
    const spent=c.op==='go'?T.movers(s):[k];
    if(turn&&c.op!=='study')delete m.study;
    if(turn&&!risk.back.first(s,rows,spent)){
      risk.back.pass(s,rows,spent);
      return;
    }
    if(c.op!=='gate'||c.mode!=='support')T.releaseLever(s);
    const trigger=id=>risk.trigger(s,id,rows);
    switch(c.op){
      case 'continue':
        world.depart(s,c.key,canSee,rows,streetExit(s,k)?[k]:undefined);
        break;
      case 'prepare':{
        check(s.campaign&&!s.journey.prepared);
        const {start}=x.content.adventure;
        awards.accelerate(s,s,rows,{[start]:x.content.adventure.source.startLevel});
        s.journey.prepared=true;
        break;
      }
      case 'cargo':require('./shared-world/components.cjs').use(s,x.content.adventure.source,c.key,rows);break;
      case 'subject':
        if(rooms.contextAction(s,x,c,rows,trigger)?.ignite)risk.ignite(s,rows);
        break;
      case 'lift':fixtures.operate(s,c,rows);break;
      case 'platform':rooms.platform(s,x,c,rows);break;
      case 'recover-ammo':lifecycle.search(s,rows,E);break;
      case 'ability':
        check(lifecycle.quiet(s));
        powers.perform(s,c,rows);
        break;
      case 'interact':case 'give':case 'illuminate':case 'dismiss':case 'inspire':
        rooms.interact(s,x,c,rows,trigger);break;
      case 'gate':rooms.gate(s,x,c,rows,trigger);break;
      case 'step':case 'go':{
        const edge=c.op==='go';
        if(edge&&s.fight)risk.escape(s,c.key,rows);
        const moved=world.advance(s,edge?{token:c.key}:{at:c.key},canSee,{
          start:plan=>!rooms.possession(s,x,plan.who,rows),
          incident:edge?at=>risk.near(s,m.place,[at],rows):undefined,
          witnessed:(points,reach)=>risk.near(s,m.place,points,rows,reach),
          gate:plan=>risk.back.checkDoor(s,plan,rows)
        });
        if(!edge){
          if(moved&&x.content.nodes[m.place]?.env.land?.tiles)E.tick(s,1,rows);
          effect(rows,'step',k,[k],c.label+'.',{position:c.key});
          risk.near(s,m.place,[c.key],rows);
          break;
        }
        if(!moved)break;
        for(const who of moved.who){
          const name=canSee(s,who)?x.rules.rooms[moved.to].name:'an unlit space';
          effect(rows,'travel',who,[who],'You reach '+name+'.',{token:c.key,charge:moved.charge});
        }
        s.started=true;
        risk.arrive(s,moved,rows);
        const link=x.content.links[c.key];
        if(link?.row)E.tick(s,link.row.cost,rows);
        if((!prior||s.journey)&&x.content.joins[c.key]&&s.ending!=='Defeat'&&(!s.resolution||s.ending||s.journey?.outcome)){
          // The qualifying decision closes the return for every survivor.
          // Include a companion who *already* completed this very exit, never
          // one elsewhere, bound, defeated or waiting for another decision.
          const waiting=completion&&s.ending&&T.actors.find(id=>{
            const member=s.members[id];
            return !moved.who.includes(id)&&member.status==='alive'&&member.emerged&&
              !member.bound&&member.place===x.inventory.entry&&member.last===world.side(c.key).reverse;
          });
          if(waiting)completion.returnTogether=1;
          world.depart(s,c.key,canSee,rows,waiting?[...moved.who,waiting]:moved.who);
        }
        break;
      }
      case 'withdraw':
        s.withdrawn=true;
        effect(rows,'withdraw',k,[k],'The visit is paused.');
        break;
      default:risk.perform(s,c,rows,grant);
    }
    if(s.campaign&&!s.ending){
      if(c.op==='step')E.tick(s,1,rows);
      risk.environment(s,c,rows);
    }
    if(turn&&s.world.returning){
      if(s.fight)s.fight.spent=spent;
      else risk.back.pass(s,rows,spent);
    }else if(c.op==='go'&&!s.fight&&!s.ending&&risk.back.turn(s))s.actor=risk.back.turn(s);
    lifecycle.invalidate(s);
    for(const id of T.actors)if(s.members[id].status==='alive')world.notice(s,id,canSee(s,id));
  }

  // Only reader-published, frozen states have offers. Neither the transient
  // mutable confirmation check nor choices for a new head use an old list.
  const lists=[new WeakMap(),new WeakMap()];
  function offers(state,quickRitual){
    const byState=lists[quickRitual===1?1:0];
    if(!byState.has(state))byState.set(state,computeOffers(state,quickRitual));
    return structuredClone(byState.get(state));
  }
  function computeOffers(state,quickRitual,prior=legacyTargets&&!trusted(state).rosterTargets){
    const h=head(state);
    let play=carry&&quickRitual===1?{...state.play,quickRitual:1}:state.play;
    if(prior&&mystic?.mixed(play))play=mystic.previousTargets({...play});
    return options(play).map(c=>({...c,id:tag([h,c])}));
  }
  // Only decorate projections, after the real choice IDs are fixed. Keep
  // scene and view in agreement for the desktop and the phone. A trusted
  // state is immutable. No knowledge survives a rollback or another play.
  const memories=new WeakMap();
  function partyMemory(state){
    if(memories.has(state))return memories.get(state);
    const s=state.play,k=s.actor,m=s.members[k],scout=s.members[T.other(k)];
    const places=new Set(m.seen),links=new Set(),added=[];
    if(!s.ending&&!s.withdrawn&&scout){
      // Shared geography comes from actually observed places, never a
      // nearby marker, a preview landing, or a visit made in the dark.
      const visits=new Set(scout.visited),samples=new Set(scout.cells.map(String));
      for(const id of scout.seen){
        const room=geo.places[id];
        if(places.has(id)||!visits.has(id)||!room)continue;
        if(room.status==='measured'?room.cells.some(c=>!c.solid&&samples.has(String(c.at))):
           id===x.inventory.entry&&room.status==='named'){
          places.add(id);added.push(id);
        }
      }
      // A personally discovered secret can now be reported to the party.
      // Remembering it never opens it or supplies an unavailable action.
      for(const token of scout.known){
        const e=world.side(token),g=e&&x.rules.gates[e.route];
        if(!g||e.status==='held'||!places.has(e.origin)||!scout.seen.includes(e.origin))continue;
        if(T.hidden(g.mode)&&!scout.discoveries.includes(e.route))continue;
        const row=x.content.links[token]?.row;
        if(row&&!x.content.visible(s,row))continue;
        if(places.has(e.destination)||e.at&&samples.has(String(e.at)))links.add(token);
      }
    }
    const result={added,links,places};
    memories.set(state,result);
    return result;
  }
  function travelLabel(state,c){
    const s=state.play,confirm=c.op==='confirm',go=confirm?s.pending:c;
    if(go?.op!=='go'||x.content.links[go.key])return c.label;
    const m=s.members[s.actor],to=world.side(go.key).destination;
    if(m.seen.includes(to)||!partyMemory(state).places.has(to))return c.label;
    return (confirm?'Confirm · ':'')+(m.last===go.key?'Return · ':'Go · ')+x.rules.rooms[to].name;
  }
  function presented(state,quickRitual){
    const list=require('./session-spell-preview.cjs').present(state.play,offers(state,quickRitual));
    return list.map(c=>{
      const label=travelLabel(state,c);
      return c.label===label?c:{...c,label};
    });
  }
  function routine(state){
    const list=offers(state);
    // Only newly submitted recovery choices skip the confirmation. Saved
    // two-command decisions replay exactly as issued, including cancel.
    const s=state.play;
    if(!s.pending&&!s.fight&&!s.world.returning&&s.members[s.actor].fallen)
      return list.filter(c=>c.op==='stand'||c.op==='climb').map(c=>c.id);
    return require('./routine-actions.cjs').ids(state.play,x,head(state),list,
      require('./session-spell-preview.cjs').present(state.play,list));
  }
  function rollers(state){
    if(!carry)return [];
    const s=state.play,m=s.members[s.actor];
    const pairs=require('./skill-suggestions10.cjs').pairs(s,x,offers(state),options);
    for(const pair of pairs)if(pair.action.op==='gate'){
      const key=pair.action.key,e=world.side(key);
      if(e.at&&e.origin===m.place&&m.known.includes(key)&&eq(e.at,m.position))pair.atThreshold=true;
    }
    return pairs;
  }
  function choose(saved,input,spatial=true,prior=false,recordEngagement=!legacyStance){
    fields(input,['head','id'],['advance','routine',...(carry?['carry','quickRitual','extendedBuffs','houseLevels','triplePsi','tripleMoxie']:[])]);
    const state=psiState(restore(saved,input.head),input.triplePsi===1,input.tripleMoxie===1);
    const replay=replayRules.get(input),priorTargets=!trusted(state).rosterTargets&&!(replay?.targets??!legacyTargets);
    const menu=priorTargets!==!!legacyTargets&&mystic?.mixed(state.play)?
      computeOffers(state,input.quickRitual,priorTargets):offers(state,input.quickRitual);
    const c=menu.find(t=>t.id===input.id)??
      rollers(state).map(p=>({...p.action,id:p.display.choice})).find(t=>t.id===input.id);
    const requested=c?.op==='confirm'?state.play.pending:c;
    // Finish an already offered crossing at its historical frontage.
    // A fresh decision always uses the surveyed road beyond the bridge.
    const oldSurvey=trusted(state).survey;
    if(T.version()>=6&&oldSurvey>0&&oldSurvey<6&&c?.op==='confirm'&&requested?.op==='go'&&
       ['leg-1','back-leg-1'].includes(x.content.links[requested.key]?.row?.id))
      return withVersion(oldSurvey,old=>old.choose(state,input,spatial,prior,recordEngagement));
    if(requested?.op==='go'&&x.content.joins[requested.key]&&(!prior||state.play.journey))
      check(eq(world.side(requested.key).at,state.play.members[state.play.actor].position));
    if(c?.op==='subject'||c?.op==='go'&&x.content.links[c.key]){
      const m=state.play.members[state.play.actor],node=x.content.nodes[m.place];
      const at=c.op==='subject'?node.at(node.env.anchors[c.key].at):world.side(c.key).at;
      check(eq(at,m.position));
    }
    check(prior||legacyContent||!x.content.missing||c?.op!=='go'||world.side(c.key).destination!==x.inventory.entry);
    check(c&&Object.hasOwn(input,'advance')===(c.op==='advance'));
    const {history,...body}=state.play;
    const s=structuredClone(body),rows=[],cmd={id:c.id},k=s.actor;
    const completion=(replay?.returnTogether??!legacy.splitReturn)?cmd:null;
    // Prior journals did not retain an engagement before Rage was selected.
    // Stamp only transactions that use the added fact. This switch is
    // internal to replay and cannot be supplied by an action.
    require('./field-casting.cjs').track(s,recordEngagement?cmd:null);
    // A branch cannot switch back after its first corrected creature save.
    const recordCon=trusted(state).rosterCon||(replay?.con??!legacyCon);
    mystic?.trackCon(s,recordCon?cmd:null);
    if(priorTargets)mystic?.previousTargets(s);
    else if(mystic?.targeting(s,requested?.key))cmd.rosterTargets=1;
    const priorSurvey=trusted(state).survey;
    if(T.version()>=3&&priorSurvey!==T.version())cmd.survey=T.version();
    else if(T.version()===2&&priorSurvey===1)cmd.survey=2;
    if(input.triplePsi===1&&T.actors.some(id=>s.sheets[id].cls==='mystic'))cmd.triplePsi=1;
    if(input.tripleMoxie===1&&T.actors.some(id=>s.sheets[id].cls==='pugilist'))cmd.tripleMoxie=1;
    // A historical choice always resolves under its original board rules.
    // Eligible ongoing fights expand only after the next accepted decision.
    if(spatial&&!s.fight)s.spatial=spatial===true?2:spatial;
    // Keep the terms of the selected ability for replay. These flags are
    // internal reader inputs and never become player character properties.
    const ability=c.op==='confirm'?s.pending:c;
    if(carry&&ability?.op==='ability'){
      if(input.quickRitual===1&&ability.key.method==='ritual')cmd.quickRitual=s.quickRitual=1;
      if(input.extendedBuffs===1&&(c.op==='confirm'||input.routine))cmd.extendedBuffs=s.extendedBuffs=1;
    }
    if(Object.hasOwn(input,'routine')){
      check(input.routine===1&&routine(state).includes(c.id));
      const {id,...action}=c;
      cmd.routine=1;
      perform(s,action,rows,prior);
    }else if(c.op==='advance'){
      const selected=input.advance;
      fields(selected,['level','picks']);
      check(s.members[k].status==='alive'&&s.awards.members[k].queue[0]?.level===selected.level);
      mystic?.choices(C,s,selected);
      const prior=s.sheets[k];
      const updated=C.growth.apply(prior,structuredClone(selected),s.awards.members[k]);
      check(updated.id===k&&updated.level===selected.level);
      C.profile(updated);
      s.sheets[k]=updated;
      if(updated.cls==='mystic')require('./mystic10/n109-pools.cjs').advance(C,E,s,k,prior,rows);
      rows.push(...awards.accept(s.awards,k,selected));
      cmd.advance=structuredClone(selected);
    }else if(c.op==='confirm'){
      const action=s.pending;
      s.pending=null;
      // The last slot is reserved for this confirmation or cancellation.
      // Recheck the actual offer without asking to reserve another pair.
      const list=options(s,true);
      if(carry&&action.roller){
        check(require('./skill-suggestions10.cjs').pairs(s,x,list,options,true).some(p=>eq(p.action,action)));
        // Only this validated physical interaction runs on the roller's
        // sheet. The initiator remains in control, including after restore.
        s.actor=action.roller;
        perform(s,action,rows,prior);
        s.actor=k;
      }else{
        check(list.some(e=>eq(e,action)));
        // Record only a committed grant. Restore supplies its historical
        // flag internally. A marked branch cannot revert to the old price.
        const grant=action.op==='battle'&&economy.isGrant(action.key)&&
          (trusted(state).economy58||(replay?.economy??!legacyEconomy));
        if(grant)cmd.economy58=1;
        perform(s,action,rows,prior,grant,completion);
      }
    }else if(c.op==='cancel'){s.pending=null;s.cancelled++}
    else if(Volley.navigation(c))Volley.navigate(s,c);
    else if(c.op==='switch'){T.releaseLever(s);s.actor=c.key;delete s.parked}
    else if(c.op==='group'){T.releaseLever(s);s.grouped=!s.grouped;delete s.parked}
    else if(c.op==='follow'){
      T.releaseLever(s);
      delete s.parked;
      world.join(s,q=>risk.safeSeat(s,q),canSee);
      lifecycle.invalidate(s);
      effect(rows,'party.follow',c.key,[k,c.key],s.sheets[c.key].name+' joins you.');
    }
    else if(c.op==='stay'){
      T.releaseLever(s);s.grouped=false;s.parked=c.key;
      effect(rows,'party.stay',c.key,[k,c.key],s.sheets[c.key].name+' stays here.');
    }
    else if(c.op==='resume')s.withdrawn=false;
    else if(c.op==='rest'){
      const {id,...decision}=c;
      rest.perform(s,decision,rows);
      lifecycle.invalidate(s);
    }
    else if(c.op==='step'&&!s.world.returning)perform(s,c,rows);
    else if(c.op==='ability'&&['cards-force-menu','cards-ace-menu','cards-select','cards-cancel',
                               'cards-rank','cards-ranks','cards-ace'].includes(c.key.id)){
      // Browse the hand without spending resources or releasing an interaction.
      // Every debit, cast and discard still needs its original confirmation.
      const {id,...navigation}=c;
      powers.perform(s,navigation,rows);
    }
    else{
      const {id,...choice}=c;
      s.pending=choice;
    }
    if(s.journey&&!s.campaign&&x.content.land){
      const b=s.journey;
      check(!b.geography||b.geography===x.content.land.revision);
      b.geography=x.content.land.revision;
      // Charge only committed elapsed time. Subject interactions may have
      // charged the consequence clock already, including their own effects.
      const elapsed=s.clock-state.play.clock-(b.state.time-(state.play.journey?.state.time??0));
      if(elapsed>0)b.state=x.content.effects.elapse(b.state,elapsed);
    }
    if(s.journey&&!state.play.journey)cmd.worldRevision=s.journey.revision;
    if(s.spatial==='started')cmd.spatial=1;
    if(s.spatial==='positioned')cmd.spatial=2;
    delete s.spatial;delete s.quickRitual;delete s.extendedBuffs;
    if(!s.grouped)delete s.following;
    if(s.aidRecovery)risk.settleAid(s,rows);
    // Replay the mode that authorized the transaction. Later preference
    // changes never remove possessions or rewrite a prior decision.
    const action=c.op==='confirm'?state.play.pending:input.routine?c:null;
    if(carry&&action&&(action.op==='give'||action.op==='recover-ammo'||
        action.op==='interact'&&x.rules.actions[action.key]?.op==='take')){
      carry.validate(state.play,s,input.carry);
      if(input.carry&&input.carry!=='standard')cmd.carry=input.carry;
    }
    // Pin the setting on decisions that earned levels so replay never
    // consults today's preference for an earlier victory or arrival.
    if(input.houseLevels===1&&awards.accelerate(state.play,s,rows,catchUp))cmd.houseLevels=1;
    if(T.version()>=5&&s.fight&&state.play.fight&&!s.pending)
      require('./combat-space.cjs').promote(s);
    E.saveLines(s,rows);
    require("./field-casting.cjs").track(s,undefined);
    mystic?.trackCon(s,undefined);
    s.history=history.concat(cmd);
    s.revision++;
    const next=published(s,trusted(state),rows);
    require('./roll-public.cjs').observe(next,state,c.op==='confirm',rows,x);
    return next;
  }
  // The vector is presentation only. A named boundary contributes one
  // stride, never a new surveyed cell, roll, route or terrain permission.
  function threshold(key){
    const edge=world.side(key),join=x.content.joins[key]??x.content.joins[edge.reverse];
    let delta,identity=edge.route;
    if(join){
      identity=join.key;
      if(x.content.joins[key]){
        const neighbors=geo.places[edge.origin].cells.find(p=>eq(p.at,edge.at))?.neighbors;
        if(neighbors?.length===1)delta=[neighbors[0][2]-edge.at[2],edge.at[1]-neighbors[0][1]];
      }else{
        const node=x.content.nodes[join.place],seat=node.xy(join.seats[0]);
        delta=node.xy(join.at).map((n,i)=>n-seat[i]);
      }
    }else if(x.content.links[key]){
      const node=x.content.nodes[edge.origin],at=node.xy(edge.at);
      const exterior=Object.values(x.content.joins).find(j=>j.key===key);
      if(exterior){
        const seat=node.xy(exterior.seats[0]);delta=at.map((n,i)=>n-seat[i]);
      }else{
        const front=node.env.objects.find(o=>o.entrance&&eq(o.entrance,at))?.front;
        const opening=node.env.openings.find(v=>v[0]===at[0]&&v[1]===at[1]);
        if(front)delta=front.slice(2).map(n=>-n);
        else if(opening)delta=opening.slice(2);
      }
    }
    if(delta&&delta.length===2&&Math.hypot(...delta)===1)
      return {threshold:{key:tag([x.content.identity,identity]),delta:[...delta,0]}};
    return {};
  }
  // Shared knowledge is a display policy. The per-member arrays and canSee
  // remain the authority for saves, target eligibility and costs.
  function companion(state){
    const s=state.play,k=T.other(s.actor),m=s.members[k];
    if(!m||s.ending||s.withdrawn)return;
    const observer={...s,actor:k},v=rooms.brief(observer,x);
    const sees=canSee(s,k)&&m.seen.includes(m.place)&&!m.emerged&&
      require('./creature-sight.cjs').canObserve(s,k)&&s.sheets[k].hp>0;
    return {observer,sees,v};
  }
  function view(state,quickRitual){
    const h=head(state),s=state.play,k=s.actor,w=T.other(k);
    const own=rooms.brief(s,x),peer=companion(state);
    const sharedRoom=peer?.sees&&s.members[k].place===s.members[w].place&&!s.fight;
    // Build a display description. Only the movement engine writes a location.
    const v=sharedRoom&&!canSee(s,k)?{...own,place:peer.v.place,text:peer.v.text}:own;
    if(peer){
      const join=(a,b)=>[...new Set([...a,...b])];
      v.facts=join(v.facts,peer.v.facts);
      if(sharedRoom){
        v.people=join(v.people,peer.v.people);
        v.items=join(v.items,peer.v.items);
      }
    }
    if(s.fight){v.text=risk.status(s);v.items=[];v.people=[]}
    else if(risk.back.turn(s)&&!s.ending)v.text='Round '+s.world.round+' · '+
      s.sheets[risk.back.turn(s)].name+' to act. '+v.text;
    // Classify only the current, already stamped offers. A key used at a
    // door is still a room action. Only a personal inspection travels with
    // its owner (the same owns: predicate as localOptions).
    const inventoryActions=[];
    const actions=presented(state,quickRitual).filter(a=>legacyContent||!x.content.missing||a.op!=='go'||world.side(a.key).destination!==x.inventory.entry).map(({id,verb,label,op,key})=>{
      if(op==='give'||op==='illuminate'&&['torch','candle','oil'].includes(key)||
         op==='interact'&&verb==='inspect'&&x.rules.actions[key].needs.startsWith('owns:'))
        inventoryActions.push(id);
      if(op==='cargo')inventoryActions.push(id);
      if(op==='rest')label=(s.restChoices?'Rest recovery · ':'Rest · ')+label;
      // Only the named exterior has no pair of physical endpoints.
      const edge=op==='go'&&world.side(key);
      if(op==='subject'||edge&&(x.content.links[key]||x.content.joins[key])){
        const m=s.members[k],node=x.content.nodes[m.place];
        const at=edge?edge.at:node.at(node.env.anchors[key].at);
        const passageKey=tag([x.content.identity,m.place,op,key]),atSite=eq(at,m.position);
        return {id,verb,label,passageKey,atSite,...(edge&&atSite?{exterior:true,...threshold(key)}:{})};
      }
      const exterior=op==='continue'||edge?.status==='named';
      return exterior?{id,verb,label,exterior:true,...(edge?threshold(key):{})}:{id,verb,label};
    });
    if(s.ending){v.text=s.ending;v.items=[];v.people=[]}
    if(streetExit(s,k))v.text='You are at the exit. Continue to the street.';
    else if(membersWaiting(s,k))v.text='You are outside. Switch to the other adventurer to finish the return.';
    const result={...v,paused:paused(s),actor:k,name:s.sheets[k].name,role:s.sheets[k].cls,
      other:s.sheets[w].name,grouped:s.grouped,together:T.here(s,s.members[k].place).length===2,
      head:h,pending:!!s.pending,outcome:actions.length||paused(s)?null:s.ending||null,actions};
    if(s.campaign){
      const {pack,adaptation,rules}=x.content.adventure.source;
      const {author,title,source,license}=pack;
      result.adventure={author,title,source,license,adaptation,rules};
    }
    if(x.content.missing&&(s.ending&&s.members[k].emerged||world.at(s.members[k].place).some(t=>world.side(t).destination===x.inventory.entry))){
      result.contentNeeded='Install the additional world data to continue outside.';
    }
    if(inventoryActions.length)Object.defineProperty(result,'inventoryActions',{value:inventoryActions});
    return result;
  }
  function membersWaiting(s,k){return !s.ending&&s.members[k].emerged}
  function observe(state,mode){
    return observation(state.play,mode,head(state),offers(state),state);
  }
  function observation(s,mode,h,list,state){
    const m=s.members[s.actor],exits=[];
    // Only chart and remembered floors request the party layer. The
    // personal observation still drives active geometry and live sight.
    const shared=mode==='party'?partyMemory(state):null;
    const names=shared?m.seen.concat(shared.added):m.seen;
    const visited=shared?[...new Set([...m.visited,...shared.added])]:m.visited;
    const trail={visits:Object.fromEntries(names.map(p=>[p,x.rules.rooms[p].name])),exits:{}};
    // Map-only knowledge. Keep the actual footsteps and discoveries for
    // movement checks, dark play, replay and other consumers of observe().
    const map=(mode==='map'||shared)&&m.position&&m.seen.includes(m.place)&&canSee(s,s.actor)&&
      !s.ending&&!s.withdrawn&&m.cells.some(at=>eq(at,m.position));
    const cells=m.cells.slice(),known=m.known.slice(),walked=new Set(m.cells.map(String));
    if(shared)for(const token of shared.links)if(!known.includes(token))known.push(token);
    if(map||shared?.added.length){
      const seen=new Set(cells.map(String));
      // Append after the real trail to preserve each floor's origin.
      for(const id of map?names:shared.added)for(const {at} of geo.places[id].cells){
        if(!seen.has(String(at))){cells.push(at);seen.add(String(at))}
      }
    }
    for(const c of list)if(c.op==='go'&&(legacyContent||!x.content.missing||world.side(c.key).destination!==x.inventory.entry)){
      const path=world.plan(s.fight?{...s,fight:null}:s,c.key).paths[0];
      // A new marker needs a current, permitted crossing. No discovery
      // is written and an unvisited destination keeps its generic label.
      if(map&&path.length&&!known.includes(c.key)&&
          require('../game/room-travel.js').markerInRange(m.position.slice(1),path.at(-1).slice(1)))
        known.push(c.key);
      const show=path.length&&(map?known.includes(c.key):path.every(point=>walked.has(String(point))));
      exits.push({token:c.key,id:c.id,...(show?{path}:{} )});
      trail.exits[c.key]=state?travelLabel(state,c):c.label;
    }
    // A known, admitted opening remains visible while initiative suspends
    // travel offers. Never issue a passage or reveal an undiscovered route.
    const apertures=map&&s.fight?world.at(m.place).filter(token=>{
      const e=world.side(token);
      return e.status==='measured'&&e.at&&T.admits(s,x,e,s.actor)&&
        (known.includes(token)||require('../game/room-travel.js').markerInRange(m.position.slice(1),e.at.slice(1)));
    }):null;
    return structuredClone({edition:x.inventory.edition,play:s.play,head:h,actor:s.actor,place:m.place,
      ...(apertures?{apertures}:{}),
      floor:x.inventory.places[m.place].floor,position:m.position,facing:m.facing,visited,
      cells,known,exits,trail,...(shared?{witnessed:[...shared.links]}:{}),
      ...(map||shared?{walked:{cells:m.cells,known:m.known,...(shared?{visited:m.visited}:{})}}:{}),
      pending:!!s.pending,combat:!!s.fight,
      concluded:!!s.ending||s.withdrawn,paused:paused(s)});
  }
  // Secondary rendering receives the same approved display inputs as the
  // scout. This uses no alternate trusted state or actionable command IDs.
  // Internal references exist only to join the projected prop bindings.
  function sight(state,report=false){
    const h=head(state),p=companion(state);
    if(!p?.sees||paused(state.play))return;
    const s=p.observer,m=s.members[s.actor];
    if(m.place===state.play.members[state.play.actor].place)return;
    if(report){
      const {place,text,people,items}=p.v;
      const name=require('./creature-sight.cjs').partyVisible(state.play,state.play.actor,s.actor)?
        s.sheets[s.actor].name:'Companion';
      return {name,place,text,people,items};
    }
    if(!m.position||m.ambient)return;
    const list=s.fight||s.pending?[]:options(s).filter(a=>a.op==='interact'||a.op==='go')
      .map((a,i)=>({...a,id:tag(['observer',h,s.actor,i])}));
    const o=observation(s,'map',h,list);
    const actions=list.map(({id,verb,label,op,key})=>({id,verb,label,op,target:key}));
    return {o:{...o,pending:false,combat:false},actions};
  }
  // Private, read-only movement constraints for the current scene. A path
  // is advisory. Only choose() may validate and spend a current step ID.
  function walkGraph(state){
    trusted(state);
    const s=state.play,m=s.members[s.actor],p=geo.places[m.place];
    if(s.fight||s.pending&&p?.status==='measured'&&m.status==='alive'&&m.position&&
       canSee(s,s.actor)&&!s.ending&&!s.withdrawn&&!m.fallen&&!paused(s)){
      // The compositor needs actor anchors, never exploration routes.
      const other=s.members[T.other(s.actor)];
      return {cells:p.cells.filter(c=>!c.solid&&(s.fight||eq(c.at,m.position))),pairs:new Map(),manual:true,
        occupied:other.status==='alive'&&other.place===m.place?other.position:null};
    }
    check(p.status==='measured'&&m.status==='alive'&&m.position&&canSee(s,s.actor)&&
      !s.pending&&!s.fight&&!s.ending&&!s.withdrawn&&!m.fallen&&!paused(s));
    const other=s.members[T.other(s.actor)];
    const occupied=other.status==='alive'&&other.place===m.place?other.position:null;
    const cells=p.cells.filter(c=>!c.solid&&(T.following(s)||!eq(c.at,occupied))&&
      (eq(c.at,m.position)||!risk.obstacle(s,c.at)));
    const pairs=new Map();
    for(const token of world.at(m.place)){
      const e=world.side(token),back=world.side(e.reverse);
      if(e.status==='measured'&&back?.status==='measured'&&back.reverse===token&&
        back.origin===e.destination&&back.destination===e.origin&&
        eq(e.at,back.landing)&&eq(e.landing,back.at)&&e.landing&&
        m.known.includes(token)&&m.known.includes(e.reverse)&&m.seen.includes(e.destination)&&
        m.cells.some(q=>eq(q,e.landing)))pairs.set(token,e.landing);
    }
    // A compelled move needs its own confirmation. Never queue a follow-up.
    return structuredClone({cells,occupied,pairs,manual:!!s.world.returning});
  }
  function scene(state){
    const o=observe(state),s=state.play;
    const per=key=>Object.fromEntries(T.actors.map(k=>[k,s.members[k][key]]));
    return structuredClone({...o,grouped:s.grouped,at:per('place'),positions:per('position'),visited:per('visited'),
      actions:presented(state).map(({id,verb,key,label,mode,op})=>({id,verb,target:key,label,mode,op,
        destination:op==='go'?world.side(key).destination:null}))});
  }
  let previousContent,previousStance,previousCon,previousTargets,previousEconomy,previousReturn;
  return Object.freeze({revision,rules,unlit:({play:s})=>!!s.members[s.actor].position&&!canSee(s,s.actor),
    ...(!legacy.splitReturn?{withPriorReturn:fn=>fn(previousReturn??=reader(cache,{...legacy,splitReturn:true}))}:{}),
    ...(!legacyContent?{withPriorContent:fn=>fn(previousContent??=reader(cache,{...legacy,content:true}))}:{}),
    ...(!legacyStance?{withPriorStance:fn=>fn(previousStance??=reader(cache,{...legacy,stance:true}))}:{}),
    ...(!legacyEconomy?{withPriorEconomy:fn=>fn(previousEconomy??=reader(cache,{...legacy,economy:true}))}:{}),
    ...(!legacyCon?{withPriorCon:fn=>fn(previousCon??=reader(cache,{...legacy,con:true}))}:{}),
    ...(!legacyTargets&&mystic?{mixedRoster:mystic.mixed,withPriorTargets:fn=>fn(previousTargets??=reader(cache,{...legacy,targets:true}))}:{}),geometry:()=>geo,
    exterior:state=>{
      trusted(state);
      const s=state.play,m=s.members[s.actor];
      if(m.place!==x.inventory.entry||m.position||m.status!=='alive')return null;
      const pair=Object.entries(x.content.joins).find(([key])=>world.side(key).destination===m.place);
      if(!pair)return null;
      const [key,j]=pair;
      return {id:j.place,anchor:x.content.links[j.key].anchor,at:j.at,other:j.seats[0],
        party:T.here(s,m.place),entry:world.side(key).reverse};
    },linkAnchor:token=>x.content.links[token]?.anchor,
    ...(T.version()>=3?{surveyVersion:T.version(),withPreviousSurvey:fn=>withVersion(T.version()-1,fn)}:{}),gameLog:guard(gameLog),catalog:()=>structuredClone(area),
    volley:guard(state=>Volley.present(state.play,offers(state),key=>geo.places[key])),
    areaAim:guard(state=>risk.areaAim(state.play,offers(state))),
    boardTurn:guard(state=>{
      trusted(state);
      const s=state.play;
      if(!s.fight||s.fight.field||s.pending||paused(s)||s.ending)return null;
      return economy.otherTurn(s,{actor:s.actor},presented(state));
    }),
    ...(carry?{ruleEffects:1,rollers:guard(rollers),speech:guard(speech),memberLoad:guard(memberLoad),
      carry:guard((state,mode)=>carry.project(state.play,offers(state),mode))}:{}),
    ...Object.fromEntries(Object.entries({start,head,restore,psiState,choose,routine,view,scene,observe,sight,walkGraph,member,carried,resolve,steps,verifiedEffects})
      .map(([name,fn])=>[name,guard(fn)]))});
}
module.exports={open:guard(open)};
