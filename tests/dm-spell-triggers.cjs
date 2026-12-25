'use strict';
// Raw host and earned fixture input only. No shared writer registration.
// Distinct cases at the two seats cover different branches.
const assert=require('node:assert/strict'),lib=require('./spell-source-join.cjs');
const {record,host}=require('./dm-spell-access.cjs'),{pick}=require('./dm-spell-learning.cjs');
const K=require('../campaign/dm-spell-learning.cjs'),X=require('../campaign/dm-spell-access.cjs');
const Tr=require('../campaign/dm-spell-triggers.cjs'),L=require('../campaign/dm-spell-lists.cjs');
const {pilot}=require('./spell-engine/pilot.cjs'),Timing=require('../game/spell-timing.js');
const cold=x=>JSON.parse(JSON.stringify(x));
const sha=x=>require('node:crypto').createHash('sha256').update(JSON.stringify(x)).digest('hex');
const glamour='subclass-xge-bard-glamour',peace='subclass-phb-monk-open-hand',sun='subclass-xge-monk-sun-soul';
const fey='xml-fey-reinforcements',deep='xml-grasping-tentacles',step='xml-ethereal-step';
const cases=[
  [glamour,glamour],[peace,peace],[sun,sun],
  [fey,'subclass-tce-ranger-fey-wanderer'],[deep,'subclass-tce-warlock-fathomless'],
  [step,'subclass-xge-ranger-horizon-walker']
];
let refusals=0;
const refuse=f=>{assert.throws(f,err=>!(err instanceof assert.AssertionError||err instanceof TypeError));refusals++};
function actorRecord(k,group,path,level){
  const g=L.get(group);
  const cls=g.class,since=g.routes[0].min,r=record(k,cls,level,cls==='monk'?null:path);
  r.policy.books.push('xge');
  if(cls==='monk')r.features={actor:k,path:group===sun?'sun-soul':'open-hand',
    verified:true,ki:level,serial:0};
  else{
    r.steps=[];
    for(let i=0;i<level;i++)r.steps.push(pick(K.options(lib,r.policy,r.steps)));
  }
  r.trigger={actor:k,verified:true,earned:true,enabled:true,group,since,path};
  return r;
}
const actor=s=>s.turn.active;
function event(s,kind,extra={}){
  const k=actor(s),t=s.triggerLedger?.[k];
  return {actor:k,turn:s.turnNo,revision:s.revision,stamp:s.sceneStamp,kind,reviewed:true,
    group:s.records[k].trigger.group,serial:t?.serial??0,...extra};
}
function fixture(k,group,path){
  const level=group===sun&&k==='ally'?7:L.get(group).routes[0].min;
  const {state:s,other}=pilot(k),records={[k]:actorRecord(k,group,path,level),[other]:record(other,'monk',1)};
  Object.assign(s,host(records),{turnNo:1,sceneStamp:'public',areas:{},walls:{}});
  for(const t of [k,other])s.casters[t]={...X.restore(lib,s,t),components:{canSpeak:true,freeHands:1,
    armorProficient:true,focusTypes:[],items:group===deep?[{id:'pouch',owner:t,type:'components',quantity:1}]:[]}};
  s.units.guardian.saves={wis:0};
  const e=event(s,'acquire',{acquired:true});
  const out=Tr.issue(lib,s,e);
  if(k==='hero'){
    refuse(()=>Tr.issue(lib,out,event(out,'acquire',{acquired:true})));
    const lost=cold(out);lost.records[k].trigger.enabled=false;
    assert.deepEqual(Tr.offers(lib,lost,k),[]);
    const bad=cold(s);bad.records[k].trigger.since--;
    refuse(()=>Tr.issue(lib,bad,e));
  }
  return out;
}
function next(s){
  const out=cold(s);
  out.revision++;out.turnNo++;out.turn=Timing.next(out.turn,actor(s));return out;
}
const options=s=>Tr.offers(lib,s,actor(s));
function pay(s,q,extra={}){
  assert(q);
  const e=event(s,'commit',{effectsReviewed:true,binding:'selection',replace:q.replace,...extra});
  const out=Tr.commit(lib,s,e,q),k=actor(s);
  assert.deepEqual(out.casters[k].grants,s.casters[k].grants);
  assert.equal(options(out).length,0);
  return out;
}
function finish(s,outcome,extras={}){
  const {instance,binding}=s.triggerPending;
  return Tr.receipt(lib,s,event(s,'receipt',{instance,binding,outcome,...extras}));
}
function rest(s,type,id,outcome='complete',meditatedMinutes=30){
  const k=actor(s),balance=s.balances[k].serial;
  const first=event(s,'rest',{type,id,balance,outcome:'begin',authorized:true});
  const marked=Tr.rest(lib,s,first);
  marked.clock+=outcome==='complete'?type==='short'?3600:28800:60;
  const last=event(marked,'rest',{type,id,balance,outcome,authorized:true,
    completedByHost:outcome==='complete',meditatedMinutes,kiSerial:marked.records[k].features?.serial});
  return Tr.rest(lib,marked,last);
}
function snapshot(s,k){
  const t=s.triggerLedger[k],p=s.casters[k];
  return {level:p.level,revision:s.revision,serial:t.serial,used:t.used,
    pools:Object.fromEntries(Object.entries(p.pools).map(([id,b])=>[id,b.remaining])),
    ...(p.cls==='monk'?{ki:s.records[k].features.ki}:{}),
    ...(t.ward?{ward:t.ward.dc}:{}),restReceipts:s.balances[k].receipts.length,
    pending:s.triggerPending?.instance??null};
}
const rows=[];
for(const [group,path] of cases)for(const k of ['hero','ally']){
  if(process.argv[2]&&group!==process.argv[2])continue;
  const other=k==='hero'?'ally':'hero';
  let s=fixture(k,group,path);
  const original=cold(s),before=snapshot(s,k);
  const trace=[],mark=(name,state)=>trace.push({name,...snapshot(state,k)});
  const hero=k==='hero';
  if(group===glamour){
    s.units.guardian.conditions=[{kind:'charmed',id:'bond',caster:hero?k:other,magical:true}];
    const q=options(s)[0];
    assert.equal(q.action,'bonus');assert.equal(q.dc,13);
    const command={target:'guardian',validCommand:true};
    const declared=pay(s,q,command);
    assert.equal(declared.triggerPending.autoFail,hero);assert(!declared.turn.bonus);
    mark('activation',declared);
    s=finish(cold(declared),'resolved');
    const m=Tr.mantle(s,k);assert.equal(m.until,60);
    if(hero){
      const turn=next(s),more=options(turn)[0];assert.equal(more.mode,'repeat');
      s=finish(pay(turn,more,command),'countered');
      assert.equal(Tr.mantle(s,k).instance,m.instance);
      s=Tr.endMantle(s,event(s,'mantle',{instance:m.instance,reason:'damage',damage:12}),()=>1);
      assert(!Tr.mantle(s,k));assert(!options(next(s)).length);
      s=rest(s,'long','rest-one');assert.equal(options(next(s))[0].mode,'open');
    }else{
      s.clock=60;assert(!options(next(s)).length);
      s=Tr.endMantle(s,event(s,'mantle',{instance:m.instance,reason:'expired'}));
      s=rest(s,'short','rest-two');assert(!options(next(s)).length);
    }
  }else if(group===peace){
    assert(!options(s).length);
    s.casters[k].components.canSpeak=false;
    s=rest(s,'long','initial');
    const {instance,dc}=s.triggerLedger[k].ward;
    assert.equal(dc,15);mark('automatic',s);
    const e=event(s,'ward',{instance,reason:'incoming-attack',source:'guardian',
      targeted:true,area:false,declarationReviewed:true,sequence:1});
    if(hero)refuse(()=>Tr.ward(s,{...e,area:true},{revision:s.revision},()=>1));
    s=Tr.ward(cold(s),e,{revision:s.revision},()=>hero?1:20);
    assert.equal(s.lastWard.retargetOrLose,hero);
    if(hero){
      s=Tr.ward(s,event(s,'ward',{instance,reason:'dealt-damage-to-another'}),{revision:s.revision});
    }else s=rest(s,'long','aborted','cancel');
    assert(!s.triggerLedger[k].ward);
  }else if(group===sun){
    assert(!options(s).length);
    s.turn.actions--;
    s.lastAction={kind:'attack',cost:'action',reviewed:true,completed:true,actor:k,
      turn:s.turnNo,stamp:s.sceneStamp,revision:s.revision,serial:1};
    const a=options(s);assert.deepEqual(a.map(x=>x.ki),[2,3]);
    const q=hero?a[0]:a[1];
    if(hero){
      const expired=cold(s);expired.revision++;
      assert(!options(expired).length);
      refuse(()=>pay(s,{...q,ki:1}));
    }
    s=finish(pay(s,q),hero?'countered':'resolved');
    assert.equal(s.records[k].features.ki,before.ki-q.ki);
    mark('spent',s);
    s=rest(s,'short','meditation','complete',hero?29:30);
    assert.equal(s.records[k].features.ki,hero?before.ki-q.ki:before.ki);
  }else if(group===fey||group===deep){
    const free=options(s).find(t=>t.mode==='use'&&t.focus===(!hero||group===deep));
    assert.equal(free.rank,group===deep?4:3);
    const extra=group===deep?{takeTemp:hero}:{};
    if(group===deep){
      s.units[k].temp=hero?3:14;
      const missing=cold(s);missing.casters[k].components.items=[];
      if(hero)refuse(()=>options(missing));
    }else{
      assert.equal(free.parts.method,'none');assert(free.waiveMaterial);
      assert.equal(free.seconds,hero?60:3600);
    }
    const paid=pay(s,free,extra);
    assert.deepEqual(paid.casters[k].pools,s.casters[k].pools);
    mark('free-use',paid);
    if(group===deep){
      assert.equal(paid.units[k].temp,hero?10:14);
      const {instance}=paid.triggerPending;
      paid.effects.push({spell:free.id,caster:k,target:k,instance,rank:4,concentration:true,until:60});
      s=finish(paid,'resolved');
      assert(Tr.protectedFocus(s,k,instance,'damage'));
      assert(!Tr.protectedFocus(s,k,instance,'incapacitated'));
      assert(!Tr.protectedFocus(s,k,instance+1,'damage'));
    }else{
      if(hero)refuse(()=>finish(paid,'resolved',{concentration:true,duration:60}));
      s=finish(paid,'resolved',{concentration:free.focus,duration:free.seconds});
    }
    const turn=next(s),slots=options(turn);
    assert(slots.every(q=>q.mode==='slot'));
    const slot=slots.find(q=>q.focus);
    assert.equal(slot.pool,group===deep?'pact':'slot-3');
    if(group===deep)assert.deepEqual(slot.aliases,['class']);
    s=finish(pay(turn,slot,extra),'countered');
    assert.equal(s.casters[k].pools[slot.pool].remaining,before.pools[slot.pool]-1);
    mark('slot',s);
    if(hero){
      if(group===fey){
        const original=s.records[k];
        const revoked=cold(s);revoked.records[k].trigger.enabled=false;
        assert(!options(next(revoked)).length);
        s=next(revoked);s.records[k]=actorRecord(k,group,path,original.policy.level+1);
        s.casters[k]={...X.restore(lib,s,k),components:s.casters[k].components};
        assert(!options(s).some(t=>t.mode==='use'));
        assert.equal(s.casters[k].pools[slot.pool].remaining,s.casters[k].pools[slot.pool].max-1);
        mark('rebuilt',s);
      }
      s=rest(s,'long','interrupted','cancel');mark('cancel',s);
      assert(!options(next(s)).some(q=>q.mode==='use'));
      s=rest(s,'long','complete');mark('restored',s);
      assert(options(next(s)).some(q=>q.mode==='use'));
      refuse(()=>rest(s,'long','complete'));
    }else{
      s=rest(s,'short','brief');
      assert(!options(next(s)).some(q=>q.mode==='use'));
      assert.equal(s.casters[k].pools[slot.pool].remaining,before.pools[slot.pool]-Number(group===fey));
    }
  }else{
    const q=options(s)[0];assert(q.rank===7&&q.self===k&&q.untilTurn===s.turnNo);
    if(hero)refuse(()=>pay(s,q,{target:other}));
    s=pay(s,q,{target:k});mark('self',s);
    assert.equal(s.turn.actions,1);
    if(hero){
      // A synthetic, already approved border arrival exercises the current
      // world reader's return only. Never infer a legal outward crossing.
      const position={q:0,r:0,z:0},site={authorized:true,cells:[position],links:[]};
      const instance=s.triggerPending.instance;
      s.places={room:{...site,plane:'material',ethereal:'edge',solidCells:[],
        landingComplete:true,landingOrder:[position]},edge:{...site,plane:'ethereal'}};
      Object.assign(s.units[k],{place:'edge',position});
      s.etherealTransit={[k]:{place:'room',plane:'material',ethereal:'edge',instance,until:28800}};
      s.effects.push({spell:'etherealness',caster:k,target:k,instance,rank:7,concentration:false,until:28800});
      s=finish(s,'resolved');
      const end=event(s,'end-turn',{instance,landingReviewed:true,contactFree:true});
      refuse(()=>Tr.returnStep(s,{...end,landingReviewed:false}));
      s=Tr.returnStep(cold(s),end,()=>assert.fail());
      assert.equal(s.units[k].place,'room');assert(!s.effects.length);
      assert.equal(s.clock,0);assert(!options(next(s)).length);
    }else s=finish(s,'countered');
    s=rest(s,hero?'short':'long','border-rest');
    assert.equal(options(next(s)).length,1);
  }
  assert.deepEqual(s.casters[other],original.casters[other]);
  assert.deepEqual(s.balances[other],original.balances[other]);
  assert.deepEqual(s.records[other],original.records[other]);
  rows.push({actor:k,group,before,trace,after:snapshot(s,k),digest:sha(s)});
}
console.log(JSON.stringify({edition:lib.edition,groups:new Set(rows.map(r=>r.group)).size,rows,refusals}));
