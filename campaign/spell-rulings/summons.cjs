// Private host adapter for approved creature profiles. Neither the spell
// choice nor a save may supply stat blocks, challenge ratings or commands.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const {createHash}=require('node:crypto');
const {check,valid,choice,subject,sync,stamp}=require('./host.cjs');
const {completed}=require('../spell-engine/completion.cjs');
const {effect}=require('./routes.cjs');
const {key,graph,distance}=require('../spell-world/geometry.cjs');
const {land}=require('../spell-world/space.cjs');
const {bind}=require('../spell-world/targets.cjs');
const Conditions=require('../spell-engine/conditions.cjs');
const {run}=require('../spell-world/path.cjs');
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const n=Number.isSafeInteger;
const same=(a,b)=>a.spell===b.spell&&a.instance===b.instance&&a.caster===b.caster;
function source(s,g){
  return s.effects.find(x=>same(x,g)&&Conditions.inTime(s,x));
}
// A proof selects an authorized roster entry. Only the fields used by
// this adapter are projected. The battle owner retains the full sheet.
function sheet(s,d,o,branch,grant){
  check(valid(o.profile));
  if(!Object.hasOwn(s.summonSheets??{},o.profile))throw Error('Missing reviewed summon sheet.');
  const ref=choice(s.summonSheets,o.profile);
  check(ref.reviewed===true&&ref.allowed?.includes(d.id)&&stamp(ref.pin)&&valid(ref.type)&&
    [ref.hp,ref.ac,ref.width,ref.speed].every(x=>n(x)&&x>0)&&ref.width<=4&&n(ref.initiative)&&
    (d.spirit||ref.width===(d.mount?2:1)));
  if(d.spirit){
    // Validate every projected field against the pinned rank and form.
    // Never copy host-held actions, alternate attacks or extra statistics.
    // Roster-backed level 4/5 definitions reconstruct the full sheet in
    // extra() in this same private review and bind its pin on finish.
    if(!d.profile){
      check((d.level===4||d.level===5)&&typeof d.extra==='function'&&
        ref.source===d.source&&ref.spellPage===d.page&&ref.page===d.page&&ref.rank===o.rank&&
        ref.form===o.form&&ref.species===d.spirit&&ref.receipt===o.receipt&&o.rosterApproved===true&&
        ref.attack===grant.attack&&ref.dc===grant.dc&&n(grant.attack)&&n(grant.dc)&&grant.dc>0);
      return {profile:o.profile,pin:ref.pin,type:ref.type,ac:ref.ac,hp:ref.hp,maxHp:ref.hp,width:ref.width,
        speed:ref.speed,initiative:ref.initiative,conditions:[],kind:'creature',
        form:o.form,spellAttack:grant.attack,spellDC:grant.dc};
    }
    const expected=d.profile(o.rank,o.form);
    check(Object.entries(expected).every(([k,v])=>Object.hasOwn(ref,k)&&equal(ref[k],v))&&
      ref.attack===grant.attack&&ref.dc===grant.dc&&n(grant.attack)&&n(grant.dc)&&grant.dc>0);
    return {...expected,profile:o.profile,maxHp:expected.hp,conditions:[],kind:'creature',
      spellAttack:grant.attack,spellDC:grant.dc};
  }else{
    check(ref.source==='mm'&&n(ref.page)&&ref.page>0&&Number.isFinite(ref.cr)&&ref.cr>=0);
    if(d.mount)check(ref.species==='riding-horse'&&ref.page===336&&ref.type==='beast');
    else check(ref.cr<=branch.max&&ref.type===branch.type&&(!d.demons||ref.demon===true));
  }
  return {profile:o.profile,pin:ref.pin,type:ref.type,ac:ref.ac,hp:ref.hp,maxHp:ref.hp,width:ref.width,
    speed:d.mount?100:ref.speed,initiative:ref.initiative,conditions:[],kind:'creature',
    ...(d.demons?{demon:true}:{}),...(d.animals||d.fey?{alsoFey:true}:{})};
}
function space(s,scene,o,d,sheet,count){
  check(Array.isArray(o.positions)&&o.positions.length===count);
  const units={...s.units},place=o.place,site=s.places[place],g=graph(site);
  const arrivals=o.positions.map((position,i)=>{
    const id='preview-'+i;
    check(!Object.hasOwn(units,id));
    const binding=bind(scene,o.actor,{kind:'point',range:d.feet,sight:!d.mount},[],position);
    check(key(binding.positions[0])===key(units[o.actor].position));
    if(d.mount){
      check(site.groundReviewed===true);
      for(let q=0;q<2;q++)for(let r=0;r<2;r++){
        const p={q:position.q+q,r:position.r+r,z:position.z??0};
        g.position(p);
        check(site.ground.some(cell=>key(cell)===key(p)));
      }
    }
    units[id]=sheet;
    return {id,position:g.position(position)};
  });
  const base={...s,units,walls:s.walls??{}};
  check(land(base,s.revision,place,arrivals).arrived);
  return arrivals.map(a=>a.position);
}
function handler(d,lookup){
  const {id,level}=d;
  function spec(row,grant){
    const rank=grant?.rank??level;
    check(row.id===id&&row.level===level&&row.source===d.source&&row.page===d.page&&n(rank)&&
      rank>=level&&rank<=7&&equal(row.casting,[[1,d.minute?'minute':'action']])&&
      equal(row.range,['point','feet',d.feet])&&equal(row.duration,[['timed','hour',1]])&&
      row.tags.includes('ritual')===!!d.mount&&row.tags.includes('concentration')===!d.mount&&
      row.components.join('')===(d.material?'VSM':'VS')&&(row.costCp??0)===(d.copper??0)&&
      (d.demons?row.consumes==='optional':!row.consumes));
    const component={verbal:true,somatic:true};
    if(d.material)component.material={id:d.material,minCopper:d.copper??0};
    return {local:true,component,target:{kind:'local'},focus:!d.mount,seconds:3600};
  }
  function inspect(s,q,scene,grant){
    const a=subject(s,q.actor),place=a.place;
    check(q.actor===s.turn.active&&q.id===id&&q.revision===s.revision&&scene.revision===s.revision&&
      stamp(s.sceneStamp)&&s.places?.[place]?.authorized===true&&n(s.clock)&&s.clock>=0&&n(s.clock+3660)&&
      !q.targets.length&&['ready','point','boost','condition'].every(k=>!Object.hasOwn(q,k))&&
      (q.mode==='slot'||d.mount&&q.mode==='ritual'));
    const o=choice(lookup(s,q.actor),q.decision);
    check(o.reviewed===true&&o.actor===q.actor&&o.place===place&&o.revision===s.revision&&o.stamp===s.sceneStamp&&
      o.rank===q.rank&&o.spell===id&&equal(o.subjects,q.targets));
    const branches=d.branches(o,s).map(b=>{
      const selected={...o,profile:b.profile??o.profile,positions:b.positions??o.positions};
      if(d.spirit){
        check(Array.isArray(selected.positions)&&selected.positions.length===1);
        bind(scene,o.actor,{kind:'point',range:d.feet,sight:true},[],selected.positions[0]);
      }
      const body=sheet(s,d,selected,b,grant);
      return {body,positions:space(s,scene,selected,d,body,b.count)};
    });
    check(branches.length===(d.demons?3:1));
    const extra=d.extra?d.extra(s,o):{};
    const {revision,...choiceFacts}=o;
    const reference=digest([scene.id,choiceFacts,a.position,branches,extra]);
    return {reference,seal:digest([reference,s.clock]),branches,extra,place};
  }
  function bindRule(s,q,scene,components,grant,debit){
    check(grant.id===id&&grant.rank===q.rank&&grant.pool===debit.pool);
    if(d.copper){
      const item=s.casters[q.actor].components.items.find(x=>x.id===components.itemId);
      check(components.method==='item'&&!components.consume&&item?.owner===q.actor&&item.copper>=d.copper);
    }
    const a=inspect(s,q,scene,grant);
    if(d.items)d.items(s,q,a.extra,components);
    return {result:{ids:[],reference:a.reference,seal:a.seal,
      ...(d.spirit?{attack:grant.attack,dc:grant.dc}:{})}};
  }
  function finish(before,after,scene,result,draw){
    const c=completed(before,after);
    if(!c)return after;
    check(c.id===id&&!after.last.local&&before.sceneStamp===after.sceneStamp);
    const s={...after,revision:before.revision},q={...after.last.choice,revision:before.revision};
    const a=inspect(s,q,scene,result);
    check(a.seal===result.seal&&a.reference===result.reference);
    const next=structuredClone(after),rolls=next.last.rolls;
    const roll=sides=>{
      const value=draw(sides,rolls.length);check(n(value)&&value>0&&value<=sides);
      rolls.push({sides,value});return value;
    };
    const index=d.demons?Math.floor((roll(6)-1)/2):0;
    const {body,positions}=a.branches[index];
    const name='group-'+c.actor+'-'+c.instance;
    check(!Object.hasOwn(next.summons??{},name));
    const members=positions.map((position,i)=>{
      const k=name+'-'+i;
      check(!Object.hasOwn(next.units,k)&&
        !require('../spell-levels/2/flock-of-familiars.cjs').reserved(next,k));
      next.units[k]={...structuredClone(body),position:{...position},place:a.place,
        team:d.demons?'enemy':'ally',summon:name,remaining:0};
      return k;
    });
    const order=d.mount?'rider':d.spirit?'after-caster':'group';
    const g={spell:id,instance:c.instance,rank:c.rank,caster:c.actor,place:a.place,start:s.clock,until:s.clock+3600,
      members,order,hostile:!!d.demons,orders:{},turns:{},...structuredClone(a.extra)};
    if(order==='group')g.initiative=roll(20)+body.initiative;
    if(d.demons)g.outcome=index;
    (next.summons??={})[name]=g;
    effect(next,c,c.actor,3600,{group:name,concentration:!d.mount});
    next.last.local={id,instance:c.instance,group:name};
    return next;
  }
  return Object.freeze({id,level,kind:'local-effect',spec,bind:bindRule,finish});
}
function group(s,e){
  sync(s,e);
  const g=choice(s.summons,e.group),link=source(s,g);
  check(e.reviewed===true&&!s.pending&&!s.turn.prompt&&!s.interrupt&&!s.pendingFall&&!s.review&&!s.focusSave&&
    g.caster===e.actor&&g.instance===e.instance&&s.clock<g.until&&
    (link&&!link.suppressed||g.uncontrolled===true)&&!g.fading);
  return g;
}
function member(s,g,id){
  const u=subject(s,id);
  check(g.members.includes(id)&&s.summons[u.summon]===g&&u.hp>0&&!u.dead&&u.place===g.place);
  return u;
}
function command(s,e){
  const g=group(s,e);
  check(!g.hostile&&g.order!=='rider'&&s.turn.active===e.actor&&Conditions.traits(s,e.actor).canSpeak&&
    Conditions.traits(s,e.actor).canAct&&e.verbal===true&&valid(e.order)&&
    Array.isArray(e.targets)&&e.targets.length&&new Set(e.targets).size===e.targets.length);
  const next=structuredClone(s);
  for(const k of e.targets){
    member(s,g,k);
    check(e.heard?.includes(k)&&s.units[e.actor].place===g.place&&
      (g.spell!=='conjure-fey'||e.aligned===true));
    next.summons[e.group].orders[k]=e.order;
  }
  next.revision++;
  return next;
}
// A controlled turn is a private, single-use handoff to the encounter
// reader. Ordinary movement uses actual edges. Attack details stay with
// the authorized creature sheet and the encounter's action resolver.
function turn(s,e){
  const g=group(s,e),u=member(s,g,e.target),k=e.target;
  check(g.order!=='rider'&&n(e.round)&&e.round>(g.turns[k]??-1)&&e.round>=0&&
    (g.order==='after-caster'?e.after===g.caster:e.initiative===g.initiative)&&Conditions.traits(s,k).canAct);
  let next=structuredClone(s);
  const order=g.hostile?(g.spell==='summon-lesser-demons'?'pursue':'hostile'):
    g.orders[k]??(g.order==='after-caster'?'dodge':'defend');
  next.units[k].remaining=u.speed;
  if(e.path?.length){
    check(Conditions.traits(s,k).canMove&&e.open===true);
    const site=choice(s.places,g.place);
    check(site.authorized===true&&Object.values(s.units).every(x=>x.place!==g.place||(x.width??1)===1));
    if(g.circle)check(e.path.every(p=>key(g.circle.at)!==key(p)));
    const {world,events}=run(next,site,{revision:s.revision,kind:'walk',subject:k,path:e.path});
    check(!events.length);next=world;
  }
  const state=next.summons[e.group];
  state.turns[k]=e.round;
  delete state.orders[k];
  next.lastSummonTurn={group:e.group,target:k,round:e.round,order};
  if(order==='pursue'){
    const point=next.units[k].position;
    check(e.nearestReviewed===true);
    const candidates=Object.entries(next.units).filter(([,v])=>!v.dead&&v.hp>0&&!v.demon&&
      v.kind!=='object'&&v.place===g.place&&(!g.circle||key(v.position)!==key(g.circle.at)));
    const min=Math.min(...candidates.map(([,v])=>distance(point,v.position)));
    next.lastSummonTurn.nearest=candidates.filter(([,v])=>distance(point,v.position)===min).map(([id])=>id);
  }
  next.revision=s.revision+1;
  return next;
}
function remove(s,k){
  // Unresolved references require a cross-effect cleanup owner.
  check(!s.effects.some(x=>x.target===k||x.caster===k)&&!s.casters[k]);
  delete s.units[k];
}
// Fold into the same trusted event after damage, release or exact expiry.
// The reason for an early severance must come from the focus owner.
function reconcile(s,causes={}){
  const next=structuredClone(s);
  for(const [name,g] of Object.entries(next.summons??{})){
    const live=source(next,g),reason=causes[name];
    check(!live?.suppressed&&g.members.every(k=>next.units[k]?.summon===name));
    const lost=!live&&next.clock<g.until;
    if(g.spell==='conjure-fey'&&lost&&!g.uncontrolled){
      check(['focus','dispel'].includes(reason));
      if(reason==='focus'){
        g.uncontrolled=true;g.hostile=true;g.orders={};
        for(const k of g.members)next.units[k].team='enemy';
      }
    }
    if(g.order==='rider'){
      const k=g.members[0],u=next.units[k];
      if(!g.fading&&(!live||reason==='damage'||reason==='dismiss'||u.hp<u.maxHp)){
        g.fading=Math.min(next.clock,g.until)+60;
        next.effects=next.effects.filter(x=>!same(x,g));
      }
      if(!g.fading||next.clock<g.fading)continue;
      check(!g.mounted);
    }else if(live||g.uncontrolled&&next.clock<g.until){
      g.members=g.members.filter(k=>{
        const u=next.units[k];
        if(!u.dead&&u.hp>0)return true;
        remove(next,k);delete g.orders[k];delete g.turns[k];return false;
      });
      if(g.members.length||g.circle)continue;
    }
    if(g.circle){
      const item=next.casters[g.caster].components.items.find(x=>x.id===g.circle.item);
      check(item&&item.type==='fresh-humanoid-blood'&&item.owner===g.caster&&item.quantity===1&&!item.held);
      item.quantity=0;
    }
    for(const k of g.members)remove(next,k);
    next.effects=next.effects.filter(x=>!same(x,g));
    delete next.summons[name];
  }
  if(!Object.keys(next.summons??{}).length)delete next.summons;
  return next;
}
function build(d,helpers={}){
  return Object.freeze({id:d.id,level:d.level,handler:lookup=>handler(d,lookup),...helpers});
}
function spirit(id,level,page,spirit,forms,material,copper,measure){
  const d={id,level,source:'tce',page,spirit,material,copper,feet:90,profile,branches(o){
    check(forms.includes(o.form));return [{count:1}];
  }};
  // The host still controls roster admission and full combat sheets.
  function request(rank,form){
    check(n(rank)&&rank>=level&&rank<=7&&forms.includes(form));
    return {id,source:d.source,spellPage:page,species:spirit,rank,form,material,copper,
      order:'after-caster',default:'dodge'};
  }
  function profile(rank,form){
    request(rank,form);
    const measured=measure(rank,form);
    return {source:d.source,spellPage:page,species:spirit,form,rank,
      pin:'tce.'+measured.page+'.'+spirit+'.'+form+'.'+rank,
      dex:16,initiative:3,attacks:Math.floor(rank/2),width:measured.size==='large'?2:1,
      climb:0,fly:0,hover:false,...measured};
  }
  return build(d,{request,profile});
}
module.exports=Object.freeze({build,spirit,command,turn,reconcile,group,member});
