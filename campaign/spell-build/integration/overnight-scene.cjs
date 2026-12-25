'use strict';
// Host-only one-decision bridge for paid encounter outcomes. No implicit
// initiative placement, creature control or new geometry for ordinary play.
const {isDeepStrictEqual:eq}=require('node:util');
const {createHash}=require('node:crypto');
const E=require('../../spell-world/encounter.cjs'),C=require('../../spell-world/continuity.cjs');
const {ordinary}=require('../../spell-world/pending.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {adapt}=require('../../spell-world/scene.cjs');
const {create:session}=require('../../spell-session.cjs');
const check=b=>{if(!b)throw Error('Unsupported scene decision.')};
const empty=x=>!x||Object.keys(x).length===0;
const doors=['arcane-lock','continual-flame','knock'];
const groups=['conjure-animals','conjure-woodland-beings','summon-lesser-demons','summon-greater-demon'];
const ids=[...doors,...groups,'thunder-step','meld-into-stone','revivify','call-lightning'];
function quiet(s){
  return ordinary(s)&&!s.pending&&!s.pendingFall&&!s.pendingContacts&&!s.spellPath&&!s.focusSave&&
    !s.interrupt&&!s.travelPending&&!s.counterReview&&!s.steelWind&&!s.turn.prompt&&!s.stride&&
    !s.triggerPending&&!s.legacyPending&&!s.fieldHost&&empty(s.turn.held)&&empty(s.wards)&&
    empty(s.banishmentTransit)&&empty(s.controlled)&&empty(s.animations)&&empty(s.shelters)&&
    empty(s.areas)&&empty(s.walls)&&empty(s.effects)&&empty(s.summons)&&empty(s.calls)&&empty(s.conjurations);
}
function create(factory,library,geometryFor,policy,approvedFor,skyFor){
  const {actor,id,rank,context,mode}=policy;
  check(ids.includes(id)&&mode==='slot'&&Number.isInteger(rank)&&rank>=library.lookup(id).level&&rank<=7&&
    ['room','board'].includes(context)&&['hero','ally'].includes(actor)&&typeof approvedFor==='function'&&
    (id==='call-lightning'?context==='board'&&typeof skyFor==='function':skyFor===undefined));
  const spec=Object.freeze({actor,id,rank,context,mode});
  function approve(s,k,name){
    const f=s.encounter,g=geometryFor(s,k);
    if(name!==id||k!==actor||s.turn.active!==actor||!eq(f?.joined?.policy,spec)||f.joined.done||
      f.source!==g.id||!quiet(s)||g.stamp!==s.sceneStamp||g.revision!==undefined&&g.revision!==s.revision)return [];
    const rows=approvedFor(s,k,name),a=rows?.[0]?.record;
    if(!Array.isArray(rows)||rows.length!==1||a?.contactFree!==true||a.rank!==rank||
      a.actor!==actor||a.spell!==id||a.place!==f.source||a.stamp!==s.sceneStamp||a.revision!==s.revision||
      a.reviewed!==true)return [];
    if(doors.includes(id)&&(!eq(a.subjects,[a.target])||s.units[a.target]?.instance!==a.object))return [];
    if(id==='thunder-step'&&(!eq(a.subjects,[])||!a.complete||!a.supported))return [];
    if(id==='meld-into-stone'&&(a.subjects?.length!==1||!a.anchor||s.units[a.subjects[0]]?.instance!==a.anchor))return [];
    if(id==='revivify'&&(a.subject!==f.joined.remains?.id||!eq(a.subjects,[a.subject])||
      !a.deathId||a.deathId!==s.units[a.subject]?.deathId||a.deathId!==f.joined.remains.deathId))return [];
    if(id==='summon-lesser-demons'&&a.contain!==false||id==='summon-greater-demon'&&a.circle!==false)return [];
    return rows;
  }
  // Only this caster-to-cloud ray may be supplied by the independent
  // vertical survey. Strike visibility and cover remain with Square.
  function sky(s,scene){
    if(id!=='call-lightning')return scene;
    const a=approve(s,actor,id)[0]?.record,from=s.units[actor].position,p=a?.cloud;
    const witness=skyFor(structuredClone(s),actor,id,rank);
    check(a&&p&&a.surveyed===true&&a.clearRadius>=60&&a.clearHeight>=10&&a.verticalClear===true&&
      s.places[a.place].cells.some(x=>eq(x,p))&&!scene.cells.some(x=>key(x)===key(p))&&
      eq(witness,{actor,spell:id,rank,context,revision:s.revision,stamp:s.sceneStamp,place:a.place,
        from,to:p,point:a.point,reviewed:true,visible:true,clear:true,verticalClear:true,
        clearRadius:a.clearRadius,clearHeight:a.clearHeight,outdoors:a.outdoors,storm:a.storm}));
    return {...scene,knownPoint:(k,x)=>k===actor&&eq(x,p)||scene.knownPoint(k,x),
      ray:(u,v,subject)=>subject==null&&eq(u,from)&&eq(v,p)?{visible:true,clear:true,cover:0}:scene.ray(u,v,subject)};
  }
  const base=factory(library,geometryFor,[id],approve,null,false,false,rank,context);
  const handlers=base.handlers.map(h=>Object.freeze({...h,bind(s,q,scene,...args){
    check(s.turn.actions===1&&q.actor===actor&&q.id===id&&q.rank===rank&&q.provider==='class');
    return h.bind(s,q,sky(s,scene),...args);
  },finish(before,next,scene,...args){
    return h.finish(before,next,sky(before,scene),...args);
  }}));
  return Object.freeze({...base,joinedInstant:spec,handlers:Object.freeze(handlers),plans(s){
    if(!quiet(s)||s.turn.active!==actor||s.turn.actions!==1||s.encounter?.actions!==1)return [];
    return base.plans(s);
  }});
}
function attach(s,f,opts){
  const policy=opts.joinedInstant,{actor,id,context}=policy,units={...s.units},joined={policy,done:false};
  check(quiet(s)&&!s.review&&actor===f.actor&&f.mode===context&&s.context===context&&f.actions===1&&
    !f.joined&&!f.projectilePin&&!f.instant&&!f.spirit&&
    eq(Object.keys(s.casters).sort(),['ally','hero'])&&!opts.ongoing&&!opts.transitions&&!opts.spellPages&&
    !opts.worldArrivals&&!opts.houseProjection&&s.places[f.source]?.authorized===true);
  const g=opts.geometryFor(s,actor),scene=adapt(s,g,actor);
  check(g.actor===actor&&g.stamp===s.sceneStamp&&f.source===g.id);
  if(id==='revivify'){
    const dead=Object.keys(units).filter(k=>units[k].dead),k=dead[0],u=units[k];
    check(dead.length===1&&!s.casters[k]&&u.deathId&&u.hp===0&&u.place===f.source&&scene.known(actor,k)&&
      !u.hidden&&!u.invisible&&(u.width??1)===1&&Number.isSafeInteger(u.ac)&&
      !Object.values(f.units).some(v=>key(v.position)===key(u.position)));
    joined.remains={id:k,deathId:u.deathId,position:{...u.position}};
    delete units[k];
  }
  const actors=Object.keys(units).filter(k=>units[k].kind!=='object'),foes=actors.filter(k=>!s.casters[k]);
  check(actors.length===3&&foes.length===1&&actors.every(k=>units[k].hp>0&&!units[k].dead&&
    units[k].place===f.source&&!units[k].mount&&!units[k].rider&&(units[k].width??1)===1)&&
    eq(actors.sort(),Object.keys(f.units).sort())&&(context==='board'||eq(foes,f.foeIds))&&
    Object.keys(f.staticProps??{}).length===Number(doors.includes(id)||id==='meld-into-stone'));
  const initial=E.attach({...s,units},f);
  initial.units=structuredClone(s.units);initial.encounter.joined=structuredClone(joined);
  return initial;
}
function projected(s){
  const r=s.encounter.joined.remains;
  if(!r||!s.units[r.id]?.dead)return s;
  check(s.units[r.id].deathId===r.deathId&&eq(s.units[r.id].position,r.position)&&s.units[r.id].hp===0);
  const units={...s.units};delete units[r.id];return {...s,units};
}
function state(s){
  const b=s.encounter.joined,view=C.state(projected(s));
  if(!b.done){check(quiet(s));return view}
  // Host has to integrate the exact outcome first. Do not expose a
  // provisional initiative, altered enemy count or targetable stone.
  return {actor:view.actor,held:true};
}
function arrivals(s,n,f,scene,id,k){
  const greater=id==='summon-greater-demon',wood=id==='conjure-woodland-beings';
  const g=greater?n.calls?.[0]:wood?n.conjurations?.[0]:Object.values(n.summons??{})[0];
  check(g?.caster===k&&g.instance===n.revision&&g.spell===id&&g.rank===n.last.choice.rank&&
    Number.isSafeInteger(g.initiative)&&g.members.length&&new Set(g.members).size===g.members.length&&
    g.until===s.clock+3600&&n.effects.some(r=>r.caster===k&&r.concentration&&r.instance===g.instance&&r.spell===id)&&
    eq(Object.keys(n.units).filter(t=>!Object.hasOwn(s.units,t)).sort(),[...g.members].sort()));
  const taken=new Set(Object.values(s.units).map(u=>key(u.position)));
  for(const t of g.members){
    const u=n.units[t],pos=u.position;
    check(u.place===f.source&&u.hp>0&&!u.dead&&(u.width??1)===1&&!taken.has(key(pos))&&
      scene.knownPoint(k,pos)&&scene.ray(s.units[k].position,pos)?.visible);
    taken.add(key(pos));
    if(greater)check(u.called===g.instance&&!u.owner&&u.order==='retaliate'&&g.lastTurn===-1);
    else if(wood)check(u.owner===k&&u.order==='defend'&&u.origin?.instance===g.instance&&!g.hostile);
    else check(n.summons[u.summon]===g&&g.order==='group'&&g.hostile===(id==='summon-lesser-demons')&&
      u.team===(g.hostile?'enemy':'ally'));
    f.units[t]={hp:u.hp,position:{...pos},...Number.isSafeInteger(u.ac)?{ac:u.ac}:{}};
  }
  f.joined.group={instance:g.instance,initiative:g.initiative,members:[...g.members]};
}
function reader(options){
  const host=session(options),{actor:k,id,rank}=options.joinedInstant;
  function menu(rec,play){
    state(rec.state);const b=rec.state.encounter.joined;
    check(eq(b.policy,options.joinedInstant));
    if(!b.done)return host.menu(rec,play);
    const stamp=createHash('sha256').update(JSON.stringify([play,k,rec.revision,'held'])).digest('hex');
    return {actor:k,stamp,actions:[],resolve(){check(false)}};
  }
  function execute(s,cmd,draw){
    state(s);
    const f=structuredClone(s.encounter),b=f.joined;
    check(!b.done&&eq(b.policy,options.joinedInstant)&&['review','cancel','cast'].includes(cmd.kind));
    const n=host.execute(s,cmd,draw);
    check(eq(n.encounter,s.encounter)&&n.clock===s.clock&&n.turn.active===k&&n.context===s.context&&n.sceneStamp===s.sceneStamp);
    if(cmd.kind!=='cast'){
      check(n.revision===s.revision&&eq(n.units,s.units)&&eq(n.casters,s.casters)&&eq(n.turn,s.turn));
      state(n);return n;
    }
    check(eq(cmd.ticket,s.review.ticket)&&n.revision===s.revision+1&&n.turn.actions===0&&
      n.last.choice.id===id&&n.last.choice.rank===rank&&n.last.choice.actor===k&&
      n.spellLedger.balances[k].serial===s.spellLedger.balances[k].serial+1&&
      eq(E.slots(n,k),f.slots.map((v,i)=>v-Number(i+1===rank))));
    const scene=adapt(s,options.geometryFor(s,k),k);
    for(const [t,entry] of Object.entries(f.units)){
      const u=n.units[t];check(u?.place===f.source);
      if(!eq(entry.position,u.position)){
        check(id==='thunder-step'&&t===k&&scene.knownPoint(k,u.position)&&
          !Object.values(s.units).some(x=>key(x.position)===key(u.position)));
        entry.position={...u.position};
      }
      entry.hp=u.hp;
    }
    if(groups.includes(id))arrivals(s,n,f,scene,id,k);
    if(b.remains){
      const t=b.remains.id,u=n.units[t];
      check(u.place===f.source&&eq(u.position,b.remains.position));
      if(!u.dead){
        check(u.hp===1&&!u.deathSaves&&u.diedAt===undefined);
        f.units[t]={position:{...u.position},hp:1,ac:u.ac};b.recovered=t;
      }
    }
    if(id==='meld-into-stone')check(n.units[k].occupies===false&&
      require('../../spell-levels/3/meld-into-stone.cjs').traits(n,k)?.exitOnly===true);
    b.done=true;f.revision=n.revision;f.actions=n.turn.actions;f.slots=E.slots(n,k);
    const out={...n,encounter:f};state(out);return out;
  }
  return {execute,state,menu};
}
module.exports={create,reader,attach};
