// Public synthetic campaigns only. No live saves, keyring, device or provider.
'use strict';
const assert=require('node:assert/strict'),zlib=require('node:zlib');
const {spawnSync}=require('node:child_process');
const DM=require('../game/dm-world.js'),A=require('../game/area.js');
const {sample}=require('../campaign/production-world.cjs');
const {inspectReview,reconcile,exploreQuests}=require('../campaign/production-world-audit.cjs');
const g=DM.compile(sample()),on=s=>g.view(s).actions.map(a=>a.id);
const run=(s,ids,game=g)=>ids.split(' ').filter(Boolean).reduce((state,id)=>game.step(state,game.request(state,id)),s);
const start=(ids='',seed=1)=>run(g.create('trial',seed),ids);
const packet=(s,person='mira',opts)=>g.packet(s,person,opts);
const restore=(save,game=g)=>game.restore(save.text,save.head);
const pending=[],covered=new Set(),decisions=new Set(),denials=new Set();
const same=(a,b)=>assert.deepEqual(a,b);
function replay(s){
  const cp=g.save(s);
  same(restore(cp),s);
  return cp;
}
function deny(s,id){
  const before=s.head;
  assert.throws(()=>g.request(s,id));
  assert.throws(()=>g.step(s,{play:s.play,actor:s.actor,revision:s.revision,head:s.head,id}));
  assert.equal(s.head,before);denials.add(id);
}
function invalid(change){
  const d=sample();
  change(d);
  assert.throws(()=>DM.compile(d));
}
function path(s,ids){
  for(const id of ids.split(' ')){
    const cmd=g.request(s,id),next=g.step(s,cmd);
    assert.equal(g.step(next,cmd),next);
    assert.ok(next.ending||on(next).length,'No continuation');
    covered.add(id);
    if(s.pending||next.pending||s.place!==next.place||next.ending||next.prompt){
      const cp=g.save(s);
      pending.push({cp,cmd,after:g.save(next).head});
    }
    s=next;
  }
  return s;
}
if(process.argv[2]==='--replay'){
  for(const {cp,cmd,after} of JSON.parse(zlib.inflateRawSync(Buffer.from(process.argv[3],'base64')))){
    const s=restore(cp),n=g.step(s,cmd);
    assert.equal(g.save(n).head,after);
    assert.equal(g.step(n,cmd),n);
    assert.throws(()=>g.step(n,{...cmd,id:'stale'}));
  }
  process.exit(0);
}
const promise='ask promise confirm',tower=promise+' out up';
const light=tower+' salvage confirm down back install confirm';
const two=promise+' out discover confirm up';
function memory(){
  invalid(d=>d.people.push(d.people[0]));
  invalid(d=>d.people[0].role='absent');
  invalid(d=>d.people[0].trait='Unknown');
  const original=start(),ally=start('swap');
  for(const person of ['mira','ison','orl']){
    assert.equal(packet(original,person).tone,'warm');
    assert.equal(packet(ally,person).tone,'wary');
    same(packet(original,person).claims,packet(ally,person).claims);
  }
  const distant=start(tower);
  for(const s of [distant,run(distant,'swap')])assert.equal(packet(s,'vale').tone,'reserved');
  const d=sample();d.social=false;
  const disabled=DM.compile(d);
  assert.equal(disabled.packet(disabled.create(),'ison').tone,'neutral');
  const g0=start('greet cancel');same(g0.traits,{});
  const met=path(g0,'greet confirm');
  assert.equal(Object.keys(met.traits).length,1);
  same(packet(met,'orl').traits,[]);
  same(packet(restore(replay(run(met,'out back'))),'ison').traits,packet(met,'ison').traits);
  let s=path(original,promise+' followup');
  assert.equal(packet(s).promises[0].status,'open');
  assert.equal(s.trust.mira.hero,0);
  const alt=run(s,'abandon confirm');
  assert.equal(packet(alt).promises[0].status,'broken');assert.equal(alt.trust.mira.hero,-1);
  const fixed=path(s,'correct');
  assert.ok(!JSON.stringify(packet(fixed)).includes('bring back'));
  assert.match(packet(fixed).claims[0].text,/loan/);
  const repeated=sample();
  for(const a of repeated.actions)if(['followup','correct'].includes(a.id))a.when=[];
  const channel=DM.compile(repeated);
  const privatePair=run(channel.create(),'followup swap followup correct',channel);
  assert.match(channel.packet(privatePair,'mira').claims[0].text,/loan/);
  assert.match(channel.packet(run(privatePair,'lead',channel),'mira').claims[0].text,/bring back/);
  for(const p of [packet(fixed,'mira',{audience:['hero','ally']}),packet(run(fixed,'swap')),packet(fixed,'ison'),packet(g.create('other'))]){
    assert.ok(!JSON.stringify(p).includes('loan')&&!p.promises.length);
  }
  assert.throws(()=>packet(run(fixed,'out')));
  assert.throws(()=>packet(fixed,'mira',{revision:s.revision}));
  assert.throws(()=>packet(fixed,'mira',{audience:['hero','hero']}));
  assert.throws(()=>packet(run(fixed,'part'),'mira',{audience:['hero','ally']}));
  const spoken=g.say(s,'mira','Please remember the orchard.');
  assert.throws(()=>g.step(s,{...spoken,source:'witness'}));
  assert.throws(()=>g.step(s,{...spoken,actor:'ally'}));
  const once=g.step(s,spoken);
  same(g.step(once,spoken),once);
  assert.throws(()=>g.step(once,{...spoken,text:'Different.'}));
  assert.throws(()=>g.step(g.create('other'),spoken));
  let max=0,restores=0,probes=0;
  for(let n=1;n<=500;n++){
    const to=n%3?'mira':'ison';
    s=g.step(s,g.say(s,to,'Orchard note '+n));
    if(n%42===0||n===500){s=restore(g.save(s));restores++;}
    if(n%25===0){
      const expected=s.speech.filter(m=>m.actor===s.actor&&m.person===to).slice(-6).reverse().map(m=>m.text);
      const p=packet(s,to,{topic:'speech'});
      same(p.claims.map(c=>c.text),expected);probes++;
      assert.equal(packet(s).promises[0].status,'open');
      max=Math.max(max,Buffer.byteLength(JSON.stringify(p)));
    }
  }
  same([probes,restores],[20,12]);assert.ok(max<2048);
  assert.ok(!JSON.stringify([packet(s),g.view(s),packet(run(s,'swap'))]).includes('NEVER_RELEASE_MARKER'));
  assert.ok(!JSON.stringify(packet(run(s,'swap'))).includes('Orchard'));
  assert.throws(()=>g.step({...s},g.request(s,'swap')));
  const cp=replay(s);
  assert.throws(()=>g.restore(cp.text+' ',cp.head));
  const changed=sample();changed.revision++;
  assert.throws(()=>restore(cp,DM.compile(changed)));
  console.log('11 PASS · 3 profiles × 2 speakers, firm refusal, optional social rule, durable trait, scoped correction, promises');
  console.log('11 PASS · 500 exchanges, 12 restores, 20 independent scans, largest synthetic speech packet '+max+' bytes');
}
function saves(){
  let committed=null,mode='ok';
  const disk={read(){if(mode==='open')throw Error();return committed;},commit(prior,cp){
    if((committed?.head??null)!==prior||mode==='before')return false;
    committed=cp;
    if(mode==='after')throw Error();
    return true;
  }};
  const w=DM.writer(g,disk),other=DM.writer(g,disk),cmd=g.say(w.state,'mira','The orchard is in bloom.');
  mode='before';assert.throws(()=>w.send(cmd));assert.equal(committed,null);
  mode='after';assert.throws(()=>w.send(cmd));const saved=committed;
  mode='open';assert.throws(()=>w.reopen());
  mode='ok';assert.equal(w.reopen().speech.length,1);
  assert.equal(w.send(cmd).speech.length,1);same(saved,committed);
  assert.throws(()=>other.send(g.request(other.state,'out')));
  assert.throws(()=>DM.writer(g,disk,'other'));
  for(const id of light.split(' '))w.send(g.request(w.state,id));
  assert.equal(w.state.money,3);
  assert.equal(DM.writer(g,disk).state.trust.mira.hero,1);
  assert.equal(w.state.trust.mira.ally,0);
  const before=w.state;
  const c=g.request(before,'reward');w.send(c);
  const pay=g.request(w.state,'confirm');
  mode='before';assert.throws(()=>w.send(pay));mode='ok';
  assert.equal(w.reopen().money,3);w.send(pay);assert.equal(w.send(pay).money,2);
  assert.throws(()=>w.send({...pay,effects:[['money',10000]]}));
  const stable=committed;
  committed={...stable,text:stable.text+' '};assert.throws(()=>w.reopen());committed=stable;
  assert.equal(w.reopen().money,2);
  console.log('11 PASS · reader failure, failure before and after commit, stale writer and foreign play refused');
  console.log('12 PASS · reward and quest receipt replay once, forged payment refused, failed acknowledgment restores');
}
function quests(){
  invalid(d=>d.quests.push(d.quests[0]));
  invalid(d=>d.actions[0].effects=[['quest','ghost','active']]);
  invalid(d=>d.actions[0].effects=[['quest','watch','unknown']]);
  invalid(d=>d.actions[0].effects=[['destroy','world']]);
  invalid(d=>d.actions[0].effects=[['flag','invented',true]]);
  invalid(d=>d.actions[0].when=[['flag','access',true],['quest','watch','completed']]);
  const s=start(),offer=path(s,'ask');
  for(const id of ['promise','salvage','ring','pilot','install','borrow','reward','confirm'])deny(s,id);
  deny(offer,'ask');deny(start('out'),'ask');deny(start('swap'),'ask');
  const decl=path(offer,'decline confirm');assert.equal(decl.quests.watch.state,'declined');deny(decl,'ask');
  const accepted=path(offer,'promise cancel promise confirm');
  assert.equal(accepted.quests.watch.state,'active');assert.equal(g.view(accepted).goals.length,1);
  const spectator=run(accepted,'swap');
  same(g.view(spectator).goals,[]);same(g.view(spectator).journal,[]);deny(spectator,'followup');
  deny(accepted,'install');deny(accepted,'borrow');
  const bad=path(s,tower+' negotiate confirm');
  assert.equal(bad.rolls[0].passed,false);deny(bad,'negotiate');
  deny(run(bad,'down back'),'borrow');
  const talked=g.step(accepted,g.say(accepted,'mira','I have permission to borrow the glass.'));
  deny(talked,'borrow');
  const substitute=path(g.create('trial',2),tower+' negotiate confirm down back borrow confirm');
  assert.equal(substitute.rolls[0].total,17);assert.equal(substitute.quests.watch.state,'completed');
  assert.equal(substitute.items['beacon.lens'],'beacon');
  const direct=path(s,light);
  assert.equal(direct.items['beacon.lens'],'spent');assert.equal(direct.money,3);
  assert.equal(packet(direct).promises[0].status,'kept');deny(direct,'install');deny(direct,'borrow');
  const both=path(s,two+' salvage confirm down back');
  const left=path(both,'install confirm lose confirm'),right=path(both,'pilot confirm abandon confirm');
  same([left.quests.watch.state,left.quests.ferry.state,left.money],['completed','failed',3]);
  same([right.quests.watch.state,right.quests.ferry.state,right.money],['failed','completed',2]);
  deny(left,'pilot');deny(right,'install');deny(left,'reward-extra');
  const paid=path(left,'reward confirm out back');
  assert.equal(paid.money,2);deny(paid,'reward');
  const d=sample();
  d.quests.push({id:'salute',title:'A hand for the crew',giver:null,goal:'Greet a worker.',revision:1});
  const extra=(id,at,from,to)=>({id,at,when:[['quest','salute',from]],label:'Greet the crew',cost:0,effects:[['quest','salute',to]]});
  d.actions.push(extra('help','pier','unknown','active'),extra('finish-here','pier','active','completed'),extra('finish-there','works','active','completed'));
  const other=DM.compile(d);
  for(const ids of ['help finish-here out back','help out finish-there back']){
    const completed=run(other.create(),ids,other);
    assert.equal(restore(other.save(completed),other).quests.salute.state,'completed');
  }
  console.log('12 PASS · offered and discovered quests, decline, failure, contested ownership, direct and checked alternatives');
  console.log('12 PASS · an independently added objective works at two locations without new engine operations');
}

function links(){
  invalid(d=>d.regions[0].approved=false);
  invalid(d=>d.links[0].entry='wrong');
  invalid(d=>d.links[1].pair='shortcut');
  invalid(d=>d.links[1].to='missing');
  invalid(d=>d.items[0].id=d.items[1].id);
  invalid(d=>d.actions[0].when=[['quest','watch','completed']]);
  const original=start(),s=path(original,'out');
  deny(s,'up');deny(s,'shortcut');deny(s,'out');
  const ret=path(s,'back');
  assert.equal(ret.place,original.place);assert.equal(ret.entry,original.entry);
  assert.equal(ret.time,2);
  const stale=g.request(original,'out');
  assert.equal(g.step(ret,stale),ret);assert.throws(()=>g.step(ret,{...stale,id:'back'}));
  const resident=g.step(original,g.say(original,'orl','Meet me by the fire.'));
  const visitor=path(resident,'part out decoy discover confirm up');
  assert.equal(packet(visitor,'orl').claims[0].text,'Meet me by the fire.');
  assert.equal(visitor.items['works.lens'],'hero');assert.equal(visitor.items['beacon.lens'],'beacon');
  deny(visitor,'shortcut');deny(visitor,'swap');
  const turned=path(restore(replay(visitor)),'down back join swap lead');
  same(turned.members,['hero','ally']);
  assert.equal(turned.items['works.lens'],'hero');
  assert.equal(turned.quests.ferry.state,'active');
  const cancel=start('out discover cancel');assert.equal(cancel.quests.ferry.state,'unknown');
  const newer=sample();newer.regions[1].revision++;
  assert.throws(()=>restore(g.save(turned),DM.compile(newer)));
  console.log('22 PASS · 3 approved synthetic regions, 2 reciprocal pairs, 1 gated shortcut, distinct local items and recurring traveler');
  console.log('22 PASS · blocked links, separated party, missing prerequisite, mismatched landing, unseeded cycle and changed map refused');
}
function timeline(){
  invalid(d=>d.events[0].agent='vale');
  invalid(d=>d.events[1].rank=d.events[0].rank);
  invalid(d=>d.events[3].every=0);
  invalid(d=>d.events[3].count=10000);
  invalid(d=>d.events[0].effects=[['schedule','dispatch']]);
  invalid(d=>d.events[0].effects=[['report','signal','vale','mira']]);
  const trigger=path(start(),'alert');
  assert.equal(trigger.time,0);assert.equal(trigger.queue.length,36);
  const first=path(trigger,'wait');
  assert.equal(first.knowledge.vale.signal,undefined);
  const second=path(first,'wait');
  assert.equal(second.knowledge.vale.signal.via,'report');
  same(second.supply,{guard:1,porters:1});
  const stopped=path(second,'wait');
  assert.equal(stopped.prompt,'bell');same(on(stopped),['answer']);
  const resumed=path(stopped,'answer');
  deny(resumed,'intervene');
  const early=path(first,'intervene season confirm');
  assert.equal(early.time,101);assert.ok(!early.flags.warned&&!early.flags.late);
  const deferred=path(trigger,'season confirm');
  assert.equal(deferred.remaining,97);
  assert.equal(deferred.time,3);
  const full=path(restore(replay(deferred)),'answer');
  assert.equal(full.time,100);assert.equal(full.remaining,0);assert.equal(full.events.length,36);
  same(full.supply,{guard:1,porters:0});
  let fine=trigger;
  for(let i=0;i<100;i++){
    fine=run(fine,'wait');
    if(fine.prompt){assert.equal(i,2);fine=run(fine,'answer');}
  }
  same(fine.events,full.events);same(fine.supply,full.supply);
  const reversed=sample();reversed.events.reverse();
  const other=DM.compile(reversed);
  const again=run(other.create(),'alert season confirm answer',other);
  same(again.events,full.events);
  const missed=run(resumed,'wait wait wait');
  assert.equal(missed.time,6);deny(missed,'miss');
  assert.ok(on(run(missed,'wait')).includes('miss'));assert.ok(on(run(missed,'wait wait')).includes('miss'));
  const report=path(start(),promise+' alert out up asknews relay');
  assert.equal(report.knowledge.ally.signal.via,'report');deny(report,'relay');
  const heard=g.view(run(report,'swap')).journal.filter(m=>m.text.startsWith('Reported'));
  assert.equal(heard.length,1);assert.match(heard[0].text,/Fog/);
  const noAlly=start(promise+' part alert out up asknews');
  deny(noAlly,'relay');
  deny(start(tower),'asknews');
  const shortcut=path(report,'shortcut answer');
  assert.equal(shortcut.place,'pier');deny(shortcut,'shortcut');
  const blocked=sample();blocked.factions[0].supply=0;
  const limit=DM.compile(blocked),dry=run(limit.create(),'alert wait wait',limit);
  assert.equal(dry.knowledge.vale.signal,undefined);assert.equal(dry.flags.ridge,false);
  same(dry.supply,{guard:0,porters:2});
  console.log('23 PASS · 100 single ticks vs one long wait, 36 occurrences, peak 36 queued, one decision stop, 2 factions');
  console.log('23 PASS · exact delivery, wrong sender and absent recipient, interference, insufficient supplies, order independence and cutoff');
}
const terminalPaths=[
  ['dawn',light+' ring confirm',1],
  ['both',two+' negotiate confirm salvage confirm down back pilot confirm borrow confirm ring confirm',2],
  ['aboard','out discover confirm up salvage confirm down back pilot confirm sail confirm',1],
  ['ashore',promise+' abandon confirm retire confirm',1],
  ['late','alert season confirm answer miss confirm',1]
];
function outcomes(){
  invalid(d=>d.outcomes[0].rank=d.outcomes[1].rank);
  invalid(d=>d.outcomes[1].review='');
  invalid(d=>d.outcomes[1].type='technical');
  invalid(d=>d.outcomes[0].recover='wait');
  const pending=path(start(),'out stumble');
  assert.equal(pending.results.length,0);
  same(on(pending),['confirm','cancel']);
  const aborted=run(pending,'cancel');assert.equal(aborted.results.length,0);
  const injured=path(pending,'confirm');same(on(injured),['recover']);
  deny(injured,'back');deny(injured,'lead');
  assert.equal(injured.journals.ally.length,0);
  const witnessed=sample();
  witnessed.claims.push({id:'fall',topic:'crossing',text:'The paving was flooded.',release:'public'});
  witnessed.actions.find(a=>a.id==='stumble').effects.push(['see','fall','self']);
  witnessed.actions.push({id:'recall',at:'works',label:'Tell Noel about the fall',cost:0,
    when:[['flag','resumed',true]],effects:[['report','fall','hero','ally']]});
  const session=DM.compile(witnessed),recovered=run(session.create(),'out stumble confirm recover',session);
  assert.equal(recovered.journals.ally.length,0);
  const updated=run(recovered,'recall swap',session);
  same(session.view(updated).journal.map(x=>x.text),['Reported · The paving was flooded.']);
  assert.throws(()=>session.request(updated,'recall'));
  const healed=path(restore(replay(injured)),'recover back');
  assert.equal(healed.results.length,1);assert.equal(healed.time,4);assert.ok(on(healed).includes('ask'));
  for(const [id,route,seed] of terminalPaths){
    const prefix=route.slice(0,-' confirm'.length),s=path(g.create('trial',seed),prefix);
    assert.ok(s.pending&&!s.ending);assert.equal(run(s,'cancel').ending,null);
    const ended=path(s,'confirm');
    assert.equal(ended.ending,id);same(on(ended),[]);assert.equal(ended.results.length,1);
    assert.ok(g.view(ended).journal.some(m=>m.text===g.view(ended).ending));
    for(const x of ['ring','confirm','out','wait','swap'])deny(ended,x);
    assert.throws(()=>g.say(ended,'mira','More'));
    same(restore(replay(ended)),ended);
    const reversed=sample();reversed.outcomes.reverse();
    const x=DM.compile(reversed);
    assert.equal(run(x.create('trial',seed),route,x).ending,id);
    decisions.add(id);
  }
  same([...decisions].sort(),sample().outcomes.filter(o=>o.type==='terminal').map(o=>o.id).sort());
  console.log('24 PASS · 5 terminal outcomes, 1 recoverable setback, interrupted conclusions, reversed precedence and 25 closed actions');
}
function routes(){
  // Independent ledger of required author-facing choices. Missing reviewed
  // obligations cannot silently disappear if an action is removed.
  const required='ask promise decline followup correct greet swap lead part join discover salvage decoy negotiate install borrow abandon pilot lose reward ring sail retire stumble recover alert intervene answer asknews relay wait season miss out back up down shortcut confirm cancel'.split(' ');
  const missing=required.filter(id=>!covered.has(id));
  same(missing,[]);same([...covered].sort(),[...required].sort());
  const requirements=required.map(id=>({id,kind:'permit'})).concat({id:'reverse-slide',kind:'deny',review:'descent-only'});
  const observed=[...covered].map(id=>({id,basis:g.basis,permitted:true})).concat({
    id:'reverse-slide',basis:g.basis,permitted:on(start('alert wait wait')).includes('shortcut')});
  same(reconcile(g.basis,requirements,observed),
    {passed:40,failed:0,unvisited:0,forbidden:1,unresolved:0,complete:true});
  const incomplete=[...requirements,{id:'missing',kind:'unresolved',review:'unreviewed'}];
  same(reconcile(g.basis,incomplete,[{...observed[0],permitted:false}]),
    {passed:0,failed:1,unvisited:40,forbidden:0,unresolved:1,complete:false});
  assert.throws(()=>reconcile(g.basis,requirements,[{...observed[0],basis:'stale'}]));
  assert.throws(()=>reconcile(g.basis,requirements,[observed[0],observed[0]]));
  assert.throws(()=>reconcile(g.basis,[{id:'hidden',kind:'deny'}],[]));
  const slots=[start(),start('ask'),start('ask promise'),start('out'),start('out decoy'),start('alert wait'),
    start('alert wait wait'),start('part'),start('wait'),start('greet confirm')];
  const signature=s=>A.hash(A.canonical(Object.fromEntries(['place','actor','time','items','quests','prompt','pending','members','flags','knowledge','queue','traits','money','promises','rolls','speech','ending'].map(k=>[k,s[k]]))));
  assert.equal(new Set(slots.map(signature)).size,slots.length);
  same(signature(start('greet cancel')),signature(start()));
  for(const s of slots)assert.equal(signature(restore(g.save(s))),signature(s));
  const x=start(light+' out back'),y=start(tower+' negotiate confirm down back borrow confirm out back',2);
  assert.equal(x.place,y.place);assert.equal(x.money,y.money);
  assert.notEqual(x.items['beacon.lens'],y.items['beacon.lens']);assert.notEqual(signature(x),signature(y));
  const cases=[...new Map(pending.map(p=>[p.after,p])).values()];
  // Only the generated, public example is passed here. No private material.
  const batch=zlib.deflateRawSync(JSON.stringify(cases)).toString('base64');
  const child=spawnSync(process.execPath,[__filename,'--replay',batch],{
    env:{},stdio:['ignore','inherit','inherit'],timeout:20000});
  assert.equal(child.status,0,child.error?.code);
  console.log('25 PASS · '+required.length+' listed actions covered, '+denials.size+' distinct negative controls, '+cases.length+' cold transitions');
  console.log('25 PASS · 10 distinct arrival states, equivalent cancelled state, 2 convergent stories with persistent inventory difference');
  console.log('25 synthetic obligations · passed '+required.length+', failed 0, unvisited 0, prohibited reverse shortcut 1, unresolved 0');
}
function independent(){
  const region=(id,units,references,blocked=[])=>({id,units,authority:'review-only',references,blocked});
  const reference=(destination)=>({unit:'sheet',destination,status:'candidate'});
  const review={format:1,revision:g.basis,regions:[
    region('bay',['sheet','shore'],[reference('shore'),reference('depot'),reference(null)],['shore']),
    region('inn',['depot'],[])
  ]};
  same(inspectReview(review),{regions:2,units:3,references:3,internal:1,crossRegion:1,unresolved:1,blockedUnits:1,runtimeLinks:0});
  const dup=A.copy(review);dup.regions[1].units.push('sheet');
  assert.throws(()=>inspectReview(dup));
  review.regions[0].authority='play';
  assert.throws(()=>inspectReview(review));
  const ids='ask promise decline install borrow abandon discover pilot lose salvage negotiate out back up down ring sail retire'.split(' ');
  const found=exploreQuests(sample(),{seeds:[1,2],ids});
  assert.equal(found.stranded,0);same(found.unused,[]);same(found.always,[]);
  same(found.changes,['ferry.active.completed','ferry.active.failed','ferry.unknown.active','watch.active.completed',
    'watch.active.failed','watch.offered.active','watch.offered.declined','watch.unknown.offered']);
  same(found.results,['aboard','ashore','both','dawn']);
  assert.throws(()=>exploreQuests(sample(),{seeds:[1],ids,limit:3}));
  assert.throws(()=>exploreQuests(sample(),{seeds:[1],ids:[...ids,'alert']}));
  console.log('12 PASS · bounded untimed search over 18 actions, '+found.states+' states, '+found.edges+' edges, '+found.changes.length+' quest transitions, '+found.stranded+' stranded');
  console.log('22 PASS · anonymous review count only, unapproved references yield zero runtime links, duplicate ownership refused');
  console.log('25 PASS · coverage rejects missing, stale, duplicate and unjustified exclusions');
}
memory();saves();quests();links();timeline();outcomes();routes();independent();
console.log('Fixture revision '+g.basis);
console.log('Scope · original public example only. No private campaign coverage, provider, device or release.');
