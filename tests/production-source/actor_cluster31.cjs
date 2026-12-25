'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {Area:A,AreaPlay:P,Square:B}=require('../../campaign/game-runtime.cjs');
const {bind}=require('../../campaign/production-source/actor_cluster31.cjs');
const {digest,wire}=require('../../campaign/rules-expansion/record.cjs');
const ROOT=path.resolve(__dirname,'../../private/campaigns');
const counters={actors:0,roles:0,templates:0,cases:0,commands:0,credits:0,retreats:0,defeats:0,
  contacts:0,repeats:0,moves:0,removals:0,reports:0,dupes:0,denied:0,stale:0,cold:0,views:0,
  physicalGrants:0,unsupportedIdentities:0,crossDisclosures:0,mismatches:0,refusedTargets:0,
  independentInstances:0,initiatives:0,exhaustion:0,activeTurns:0};
const source='production-source/';
const files={cast:source+'actor-cast-v1.json',review:source+'intro.json',raw:source+'introductory-review.json',
  extra:source+'introductory-boundaries.json',source:'stage7/interior/outcome.json',trials:'stage7/interior/consequence.json',
  staged:'production-maps/intro.andnd',manifest:'production-maps/intro.json',marks:'production-maps/landmarks.json',
  scene:'production-maps/31/scene.json',exceptions:'production-maps/31/exceptions.json'};
const hash=v=>digest(A.canonical(v));
function read(name){
  const file=path.join(ROOT,name);
  for(let p=file;p!==path.dirname(path.dirname(ROOT));p=path.dirname(p)){
    const s=fs.lstatSync(p);
    assert(s.uid===process.getuid()&&!(s.mode&0o077));
    assert(p===file?s.isFile()&&s.nlink===1:s.isDirectory());
  }
  return fs.readFileSync(file,'utf8');
}
function denied(fn){assert.throws(fn);counters.denied++;}
function runner(){
  const raw=Object.fromEntries(Object.entries(files).map(([name,file])=>[name,read(file)]));
  const archive=read('production-source/actor-cluster31.json');
  const packet=JSON.parse(archive),area=A.read(raw.staged);
  const factory=bind('editor',archive,raw);
  if(process.argv[2]==='--restore'){
    const {samples,counts}=JSON.parse(fs.readFileSync(0,'utf8'));
    for(const {config,cp,view,expected} of samples){
      const s=factory.session(config),data=s.api.restore(cp);
      assert.deepEqual(s.verify(cp,cp.head,view),view);
      assert.equal(hash([data,s.api.controls(data),s.api.view(data)]),expected);
      counts.cold++;
    }
    console.log(wire(counts));return;
  }
  const d=JSON.parse(raw.raw),pair=d.actors,people=area.people,trials=JSON.parse(raw.trials);
  const reg=JSON.parse(raw.review),cast=JSON.parse(raw.cast);
  const samples=[];
  denied(()=>bind('player',archive,raw));denied(()=>bind('editor',archive+' ',raw));
  for(const k of Object.keys(files))denied(()=>bind('editor',archive,{...raw,[k]:raw[k]+' '}));
  counters.actors=people.length;
  counters.roles=reg.places.flatMap(p=>p.roles).length;
  counters.templates=reg.places.flatMap(p=>p.encounters).length;
  assert.equal(packet.policies.length,10);assert.equal(packet.tactical.guideEncounter,null);
  for(const i of packet.actors){
    const actor=cast.actors.find(q=>q.id===i.id);
    assert.equal(actor.links.represents,i.aliasExcluded);
    assert(!packet.actors.some(q=>q.id===i.aliasExcluded));
  }
  let config,session,h,s;
  function reset(i,seed){
    const attributes=()=>({small:false,trained:false,tools:false});
    config={play:(100+i).toString(16).padStart(24,'a'),seed,party:{hero:attributes(),ally:attributes()}};
    session=factory.session(config);h=session.api;s=h.begin();
  }
  function view(sample=false){
    const cp=h.checkpoint(s),z=session.state(cp,cp.head);
    assert.equal(z.revision,s.entries.length);
    assert.deepEqual(z.permissions,[]);
    assert.equal(new Set(z.identities.map(v=>v.id)).size,2);
    const located=!!s.pair&&s.reader.at[s.reader.actor]===s.pair;
    assert(z.identities.every(v=>v.seen===located));
    const actual=h.view(s);
    const messages=s.contacts.filter(c=>c.actor===s.reader.actor).map(c=>people.find(p=>p.id===c.speaker).text);
    assert.deepEqual(actual.messages,messages);
    assert.deepEqual(actual.speakers,located?people.map(q=>q.name):[]);
    assert.equal(z.reader,hash(actual));
    if(sample){
      const fake=structuredClone(z);
      fake.identities.push({...fake.identities[0],role:'forged'});
      denied(()=>session.verify(cp,cp.head,fake));
      denied(()=>session.verify(cp,'b'.repeat(64),z));
      denied(()=>factory.session({...config,play:'f'.repeat(24)}).state(cp,cp.head));
      samples.push({config,cp,view:z,expected:hash([s,h.controls(s),actual])});
    }
    counters.views++;return z;
  }
  function act(action,proof={}){
    const cmd=h.issue(s,action,proof),next=h.send(s,cmd);
    assert.deepEqual(h.send(next,cmd),next);counters.dupes++;
    denied(()=>h.send(next,{...cmd,id:'changed'+next.entries.length}));counters.stale++;
    s=next;
  }
  const refuse=(action,proof={})=>denied(()=>h.send(s,h.issue(s,action,proof)));
  const reader=(verb,id)=>({type:'reader',command:{verb,...(id?{id}:{})}});
  const contact=speaker=>({type:'contact',speaker});
  const procedure=id=>({type:'procedure',case:id});
  const go=id=>act(reader('go',id));
  const wait=procedure(pair.wait),leave=procedure(pair.leave);
  const approve={persuaded:true},removed={forcedOrAttacked:true};
  function records(){
    const z=view();return z.identities.map(v=>[v.id,v.history]);
  }
  const voices=new Set();
  for(const variant of [0,1]){
    reset(variant,7);if(variant)act(reader('switch'));
    const hero=s.reader.actor,other=hero==='hero'?'ally':'hero',order=variant?[...people].reverse():people;
    const initial=view(true),ids=initial.identities.map(x=>x.id);
    ids.forEach(id=>voices.add(id));
    assert.equal(s.pair,pair.initial);
    refuse(contact(order[0].id));refuse(leave);refuse(wait);refuse(wait,{persuaded:false});
    refuse(wait,{forcedOrAttacked:true});refuse(leave,{forcedOrAttacked:false});
    for(const person of order){
      const event=area.events.find(q=>q.person===person.id&&q.on==='talk');
      const talk=reader('talk',person.id);
      const options=h.controls(s).filter(q=>q.label===person.name);
      assert.equal(options.length,1);
      const key=options[0].key;
      const offered=h.choose(s,key,'object');
      assert.deepEqual(offered,h.choose(s,key,'label'));
      assert.deepEqual(offered.action,talk);
      assert(!s.reader.known[hero].includes(event.fact));assert(!s.reader.known[other].includes(event.fact));
      act(talk);view(true);counters.contacts++;
      denied(()=>h.choose(s,key,'label'));
      assert(s.reader.known[hero].includes(event.fact));assert(!s.reader.known[other].includes(event.fact));
      assert(!s.reader.known[hero].includes(pair.origin));
      const known=hash(s.reader.known);
      act(talk);assert.equal(hash(s.reader.known),known);counters.repeats++;
      // Exercise the ordinary reader report on a detached copy. The report
      // cannot invent a second private audience or a new first-hand meeting.
      const cmd={verb:'report',fact:event.fact};
      const relayed=P.step(area,s.reader,P.request(area,s.reader,cmd));
      assert(relayed.known[other].includes(event.fact));assert(!s.reader.known[other].includes(event.fact));
      denied(()=>P.step(area,relayed,P.request(area,relayed,cmd)));counters.reports++;
      act(reader('switch'));assert.equal(h.view(s).messages.length,0);act(reader('switch'));
    }
    assert.deepEqual(view().identities.map(x=>x.contacts),[2,2]);
    const before=records(),old=h.checkpoint(s),first=view();
    const original=s;
    act(leave,removed);assert.equal(s.pair,null);counters.removals++;
    refuse(leave,removed);refuse(wait,approve);refuse(reader('talk',order[0].id));
    assert(view(true).identities.every(q=>q.status==='removed'));
    s=original;
    act(wait,approve);assert.equal(s.pair,pair.waiting);counters.moves++;
    denied(()=>session.state(old,h.checkpoint(s).head));
    denied(()=>session.verify(h.checkpoint(s),h.checkpoint(s).head,first));
    assert.deepEqual(records(),before);view(true);
    refuse(wait,approve);refuse(reader('talk',order[0].id));refuse(contact(order[0].id));
    go(d.rules.houseExit);
    assert.deepEqual(records(),before);assert.deepEqual(view(true).identities.map(x=>x.id),ids);
    for(const person of order){
      refuse(reader('talk',person.id));act(contact(person.id));counters.contacts++;
      const held=hash(s.observed);
      act(contact(person.id));assert.equal(hash(s.observed),held);counters.repeats++;
      assert.deepEqual(s.observed[other],[]);
    }
    const again=records();
    go(d.rules.houseExit);refuse(reader('talk',order[0].id));
    go(d.rules.houseExit);assert.deepEqual(records(),again);
    assert.deepEqual(view(true).identities.map(v=>v.contacts),[4,4]);
    act(leave,removed);counters.removals++;refuse(contact(order[0].id));
    go(d.rules.houseExit);refuse(reader('talk',order[0].id));
    go(d.rules.houseExit);refuse(contact(order[1].id));refuse(leave,removed);
    assert.deepEqual(records(),again);assert(view(true).identities.every(v=>v.role===null));
  }
  assert.equal(voices.size,4);
  const board=operation=>({type:'board',operation});
  const scene=area.encounter,loc=scene.at,m=scene.map;
  const pathTo=[[area.entry,[]]],seen=new Set();
  let journey=null;
  while(pathTo.length){
    const [k,steps]=pathTo.shift();
    if(k===loc){journey=steps;break;}
    if(seen.has(k))continue;seen.add(k);
    for(const x of area.routes.filter(z=>!z.needs?.length)){
      if(x.from===k)pathTo.push([x.to,[...steps,x.id]]);
      if(x.to===k)pathTo.push([x.from,[...steps,x.id]]);
    }
  }
  assert(journey?.length);
  const controls=[];
  for(const [i,{snapshot:expected}] of trials.entries()){
    reset(i+2,expected.board.startSeed);
    const witness=people[i%2];
    act(reader('talk',witness.id));const heard=records();
    refuse(board('enter'));act(reader('group'));journey.forEach(go);
    act(board('enter'));refuse(board('enter'));
    const before=view(true);assert.equal(before.combat.status,'approach');
    assert.equal(before.combat.instances,1);
    controls.push([config,h.checkpoint(s),before]);
    const independent=B.map(m).profile;
    assert.equal(s.board.foe.hp,independent.maxHp);assert.equal(s.board.encounters,0);
    for(const intent of expected.board.history){
      const prev=s.board;
      const proof={revision:prev.revision,intent};
      if(intent.intent?.kind==='act'&&intent.intent.aim?.target){
        const bad=structuredClone(proof);
        bad.intent.intent.aim.target='absent';
        refuse(board('play'),bad);counters.refusedTargets++;
      }
      act(board('play'),proof);counters.commands++;
      const b=s.board;
      if(b.battle){
        const enemy=b.battle.units.guardian;
        assert.deepEqual(enemy.profile,independent);
        assert.equal(b.battle.order.filter(k=>k==='guardian').length,1);
        if(!prev.battle){
          const roll=b.battle.rolls.find(z=>z.kind==='initiative'&&z.actorId==='guardian');
          assert.equal(enemy.initiative,roll.value+independent.dexSave);
          assert.equal(enemy.hp,enemy.maxHp);
          counters.initiatives++;
          assert.equal(view(true).combat.triggerCount,1);refuse(board('leave'));
        }
        if(intent.intent?.kind==='auto')counters.activeTurns++;
        if(intent.intent?.kind==='act'&&intent.intent.aim?.action==='magic-missile'&&prev.battle?.active===b.battle.active){
          const actor=b.battle.units[b.battle.active];
          if(actor.slots[0]===0){
            refuse(board('play'),{revision:b.revision,intent});counters.exhaustion++;
            view(true);
          }
        }
      }
      if(prev.battle&&!b.battle){refuse(board('play'),proof);view(true);}
    }
    assert.deepEqual(s.board,expected.board);
    const state=view(true);
    assert.equal(state.combat.status,expected.board.outcome);
    assert.equal(state.combat.triggerCount,1);assert.equal(state.combat.instances,1);
    assert.deepEqual(records(),heard);
    assert.equal(s.uses.filter(q=>q.action===d.rules.encounter).length,1);
    assert.equal(s.board.effects.length,1);assert.equal(s.board.effects[0].id,m.encounter.effects[s.board.outcome]);
    const won=expected.board.outcome==='victory';
    if(won)counters.credits++;
    else if(expected.board.outcome==='defeat')counters.defeats++;
    else counters.retreats++;
    assert.equal(state.combat.credit,Number(won));
    for(const who of ['hero','ally'])assert.equal(s.reader.known[who].includes(scene.victoryFact),expected.play.known[who].includes(scene.victoryFact));
    if(expected.board.outcome!=='defeat'){
      act(board('leave'));go(journey.at(-1));go(journey.at(-1));act(board('enter'));
      assert.deepEqual(view(true).combat,state.combat);assert.deepEqual(s.board,expected.board);
    }else{refuse(board('leave'));refuse(reader('switch'));}
    counters.cases++;
  }
  assert.equal(new Set(controls.map(z=>z[2].combat.id)).size,5);
  for(const [config,cp,expected] of controls){
    assert.deepEqual(factory.session(config).verify(cp,cp.head,expected),expected);
    counters.independentInstances++;
  }
  assert(counters.exhaustion>0&&counters.refusedTargets>0);
  assert.equal(counters.commands,131);assert.equal(counters.credits,3);
  const fd=Number(process.argv[3]);assert(process.argv[2]==='--produce'&&fd>=3&&fs.fstatSync(fd).isFIFO());
  fs.writeFileSync(fd,wire({samples,counts:counters}));
}
try{runner()}catch(err){
  const lines=String(err.stack).match(/(?:actor_cluster31|introductory|record|placement|game-runtime)\.cjs:\d+|evalmachine\.<anonymous>:\d+/g)||[];
  console.error('Review failed.',lines.slice(0,6).join(' '));process.exitCode=1;
}
