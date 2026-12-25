'use strict';
// Private encounter segment for one paid spirit. Admission stays with the
// existing dispatch, measured sheet, placement and character ledger owners.
// A pending member has no public control, target selector or travel rights.
const {isDeepStrictEqual:eq}=require('node:util');
const {createHash}=require('node:crypto');
const Dispatch=require('./overnight-dispatch.cjs');
const X=require('../../spell-world/encounter.cjs'),C=require('../../spell-world/continuity.cjs');
const S=require('../../spell-rulings/summons.cjs'),Focus=require('../../spell-focus.cjs');
const {ordinary}=require('../../spell-world/pending.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const {adapt}=require('../../spell-world/scene.cjs');
const {create:session}=require('../../spell-session.cjs');
const check=ok=>{if(!ok)throw Error('Unverified spirit encounter.')};
const empty=v=>!v||Object.keys(v).length===0;
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Other forms, summoning methods and allegiance policies stay with their owners.
const forms=Object.freeze({'summon-beast':'land','summon-fey':'fuming','summon-shadowspawn':'despair',
  'summon-undead':'ghostly','spirit-of-death':'reaper','summon-aberration':'slaad',
  'summon-construct':'stone','summon-elemental':'earth','summon-celestial':'defender',
  'summon-draconic-spirit':'gem','summon-fiend':'devil'});
function idle(s){
  return ordinary(s)&&!s.pending&&!s.interrupt&&!s.pendingFall&&!s.pendingContacts&&!s.spellPath&&
    !s.turn.prompt&&!s.focusSave&&!s.steelWind&&!s.counterReview&&!s.travelPending&&!s.stride&&
    !s.fieldHost&&!s.triggerPending&&!s.legacyPending&&empty(s.turn.held)&&empty(s.controlled)&&
    empty(s.areas)&&empty(s.shelters)&&empty(s.walls)&&empty(s.wards)&&empty(s.animations)&&
    empty(s.banishmentTransit)&&empty(s.blinkTransit)&&empty(s.calls)&&empty(s.conjurations);
}
function create(library,geometryFor,policy,approvedFor,eventFor){
  const {id,rank,actor,context,order}=policy;
  check(Object.hasOwn(forms,id)&&policy.mode==='slot'&&['hero','ally'].includes(actor)&&
    Number.isInteger(rank)&&rank>=library.lookup(id).level&&rank<=7&&['board','room'].includes(context)&&
    Array.isArray(order)&&order[0]===actor&&order.length===3&&new Set(order).size===3&&
    typeof eventFor==='function'&&typeof approvedFor==='function');
  const spec=Object.freeze({id,rank,actor,context,order:Object.freeze([...order])});
  const rule=require('../../spell-levels/'+library.lookup(id).level+'/'+id+'.cjs');
  function current(s){
    const f=s.encounter;
    return s.spellLedger&&s.turn.active===actor&&s.context===context&&f?.mode===context&&
      f.actor===actor&&f.revision===s.revision&&f.stamp===s.sceneStamp&&
      eq(f.spirit?.policy,spec)&&!f.spirit.paid&&empty(s.summons)&&idle(s);
  }
  function approved(s,k,name){
    if(k!==actor||name!==id||!current(s))return [];
    const rows=approvedFor(s,k,name);
    if(!Array.isArray(rows)||rows.length!==1)return [];
    const r=rows[0]?.record,g=geometryFor(s,k),ref=s.summonSheets?.[r?.profile];
    if(r?.spell!==id||r.actor!==k||r.rank!==rank||r.form!==forms[id]||r.rosterApproved!==true||
      r.reviewed!==true||r.revision!==s.revision||r.stamp!==s.sceneStamp||r.place!==s.encounter.source||
      g?.id!==r.place||g.mode!==context||g.actor!==k||g.stamp!==r.stamp||!g.permitted?.[k]?.includes(id)||
      !Array.isArray(r.positions)||r.positions.length!==1||!ref||!eq(r.subjects,[]))return [];
    const grant=s.casters[k].grants.find(v=>v.id===id&&v.rank===rank&&v.mode==='slot'&&
      v.attack===ref.attack&&v.dc===ref.dc);
    if(!grant)return [];
    const expected=rule.sheet?rule.sheet(grant,{rank,form:r.form,approved:true,receipt:r.receipt}):
      {...rule.profile(rank,r.form),allowed:[id],reviewed:true,attack:grant.attack,dc:grant.dc};
    if(!eq(ref,expected)||id==='summon-draconic-spirit'&&r.shared!=='force')return [];
    const scene=adapt(s,g,k),p=r.positions[0];
    if(!p||![p.q,p.r,p.z].every(Number.isSafeInteger))return [];
    // Observe the whole footprint. The spell's own land() still checks
    // collision, survey bounds and authority against the current world.
    for(let i=0;i<ref.width;i++)for(let j=0;j<ref.width;j++){
      const cell={q:p.q+i,r:p.r+j,z:p.z};
      if(!scene.knownPoint(k,cell)||!scene.ray(s.units[k].position,cell)?.visible||
        Object.values(s.units).some(u=>key(u.position)===key(cell)))return [];
    }
    return rows;
  }
  const base=Dispatch.create(library,geometryFor,[id],{approvedFor:approved});
  const handlers=base.handlers.map(h=>Object.freeze({...h,bind(s,q,...rest){
    check(current(s)&&q.provider==='class'&&q.mode==='slot'&&q.actor===actor&&q.rank===rank&&
      q.id===id&&!q.ready&&q.trigger===null&&s.turn.actions===1);
    return h.bind(s,q,...rest);
  }}));
  return Object.freeze({...base,handlers:Object.freeze(handlers),earnedSpirit:spec,eventFor,plans(s){
    if(!current(s)||s.turn.actions!==1||s.encounter.actions!==1)return [];
    return base.plans(s).filter(x=>x.id===id&&x.rank===rank);
  }});
}
function pin(s,options){
  const f=s.encounter,p=options.earnedSpirit;
  check(!s.review&&!s.localChoice&&!f.spirit&&!f.instant&&!f.absenceOrder&&!f.staticProps&&!f.projectilePin&&
    f.actor===p.actor&&f.mode===p.context&&f.actions===1&&f.round>=1&&Number.isSafeInteger(f.round)&&
    eq([...p.order].sort(),Object.keys(f.units).sort())&&eq(Object.keys(s.casters).sort(),['ally','hero'])&&
    p.order.includes('hero')&&p.order.includes('ally')&&idle(s)&&empty(s.effects)&&empty(s.summons)&&
    !options.worldArrivals&&!options.transitions&&!options.ongoing&&!options.spellPages&&!options.houseProjection);
  if(s.context==='room')check(eq(f.foeIds,p.order.filter(k=>!s.casters[k])));
  check(Object.values(s.units).every(u=>u.place===f.source&&u.hp>0&&!u.dead&&
    (u.width??1)===1&&!u.summon&&!u.owner&&!u.mount&&!u.rider&&u.kind!=='object'));
  f.spirit={policy:structuredClone(p),order:[...p.order],paid:false,passed:false};
}
function state(s){
  const v=C.state(s),f=s.encounter,b=f.spirit,{actor,id,rank,order}=b.policy;
  check(idle(s)&&actor===f.actor&&v.actor===actor&&f.actions===Number(!b.paid));
  if(!b.live){
    check(empty(s.summons)&&empty(s.effects)&&eq(b.order,order)&&eq(Object.keys(s.units).sort(),[...order].sort()));
    return b.paid&&b.passed?{actor,held:true}:v;
  }
  const {member,group,instance}=b.live,g=s.summons?.[group],u=s.units[member],row=s.effects[0];
  check(b.paid&&g&&u&&s.effects.length===1&&Object.keys(s.summons).length===1&&
    row.group===group&&row.spell===id&&row.caster===actor&&row.target===actor&&row.instance===instance&&
    !row.suppressed&&row.concentration&&row.until===g.until&&row.start===g.start&&
    Focus.current(s,actor)?.instance===instance&&g.order==='after-caster'&&!g.hostile&&
    g.place===f.source&&g.start===s.clock&&g.until===s.clock+3600&&g.caster===actor&&
    g.spell===id&&g.rank===rank&&g.instance===instance&&eq(g.members,[member])&&empty(g.orders)&&
    eq(g.turns,b.passed?{[member]:f.round}:{})&&u.kind==='creature'&&u.hp>0&&!u.dead&&u.team==='ally'&&
    u.summon===group&&u.place===f.source&&u.form===forms[id]&&u.pin===s.summonSheets[u.profile].pin&&
    eq(b.order,[actor,member,...order.slice(1)])&&eq([...b.order].sort(),Object.keys(s.units).sort()));
  // No public HP or sheet projection of the added body until a battle
  // owner adopts its actual initiative and form-specific controls.
  return {actor,held:true};
}
function reader(options){
  const p=options.earnedSpirit,k=p.actor,host=session(options);
  check(eq(options.eligibleIds,[p.id])&&options.handlers.length===1&&options.inventory);
  function inspect(s){
    state(s);const b=s.encounter.spirit;check(eq(p,b.policy));return b;
  }
  function menu(rec,play){
    const {state:s,revision}=rec,b=inspect(s);
    if(!b.paid)return host.menu(rec,play);
    const stamp=digest([play,revision,k,b.live?.instance??null,s.sceneStamp]),id='release-'+stamp.slice(0,16);
    const actions=b.live?[{id,verb:'ability',label:'End concentration on '+options.library.lookup(p.id).name}]:[];
    return {actor:k,actions,stamp,resolve(mark,value){
      check(mark===stamp&&value===id&&b.live);
      return {kind:'release',reason:'release',actor:k,revision:s.revision,instance:b.live.instance};
    }};
  }
  function event(s){
    const b=inspect(s);check(b.live&&!b.passed);
    const {group,instance,member:target}=b.live,round=s.encounter.round;
    const proof=options.eventFor(structuredClone(s));
    check(eq(proof,{actor:k,revision:s.revision,stamp:s.sceneStamp,group,instance,target,round,
      reviewed:true,after:k,casterEnded:true,uninterrupted:true,order:'dodge'}));
    return {kind:'after-caster',proof:structuredClone(proof)};
  }
  function execute(s,cmd,draw){
    const f=structuredClone(s.encounter),b=f.spirit;
    inspect(s);
    let n;
    if(!b.paid){
      check(['review','cancel','cast'].includes(cmd.kind));
      n=host.execute(s,cmd,draw);
      if(cmd.kind!=='cast')return C.project(s,n,cmd,options);
      const group=n.last.local.group,g=n.summons[group],member=g.members[0],u=n.units[member],ref=n.summonSheets[u.profile];
      check(n.last.choice.actor===k&&n.last.choice.id===p.id&&n.last.choice.rank===p.rank&&
        eq(s.review.ticket,cmd.ticket)&&n.turn.actions===0&&eq(s.units,Object.fromEntries(
          Object.entries(n.units).filter(([id])=>id!==member)))&&n.last.rolls.length===0&&
        n.spellLedger.balances[k].serial===s.spellLedger.balances[k].serial+1&&
        eq(X.slots(n,k),f.slots.map((v,i)=>v-Number(i+1===p.rank)))&&
        eq(s.casters[k].components,n.casters[k].components)&&
        u.hp===ref.hp&&u.ac===ref.ac&&u.width===ref.width&&u.spellAttack===ref.attack&&u.spellDC===ref.dc);
      b.paid=true;b.live={group,member,instance:g.instance};b.order.splice(1,0,member);
      f.units[member]={position:{...u.position},hp:u.hp,ac:u.ac};
    }else{
      check(b.live);
      if(cmd.kind==='after-caster'){
        check(eq(cmd,event(s)));
        n=S.turn(s,cmd.proof);check(n.lastSummonTurn.order==='dodge');b.passed=true;
      }else{
        if(cmd.kind==='release'){
          check(cmd.actor===k&&cmd.instance===b.live.instance&&cmd.reason==='release');
          n=Focus.resolve(s,cmd,draw);
        }else{
          check(cmd.kind==='injury'&&!b.passed&&cmd.actor===k&&cmd.stamp===s.sceneStamp&&
            eq(Object.keys(cmd.part).sort(),['sum','type'])&&Number.isSafeInteger(cmd.part.sum)&&cmd.part.sum>0);
          n=require('../../spell-engine/attacks.cjs').injury(s,cmd,draw);
          f.units[k].hp=n.units[k].hp;
        }
        n=S.reconcile(n);
        if(!n.units[b.live.member]){
          delete f.units[b.live.member];delete b.live;b.order=[...b.policy.order];
        }
      }
      check(eq(n.casters,s.casters)&&eq(n.spellLedger,s.spellLedger));
    }
    check(eq(n.encounter,s.encounter)&&n.context===s.context&&n.turn.active===k&&n.clock===s.clock&&
      n.revision===s.revision+1&&n.sceneStamp===s.sceneStamp);
    f.revision=n.revision;f.actions=n.turn.actions;f.slots=X.slots(n,k);
    n={...n,encounter:f};state(n);return n;
  }
  return {menu,event,execute,state};
}
module.exports=Object.freeze({create,pin,reader});
