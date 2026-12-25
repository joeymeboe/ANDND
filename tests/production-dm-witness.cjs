'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const W=require('../campaign/dm-witness.js'),A=require('../game/area.js');
const mode=process.argv[2];
if(mode==='--consumer'){
  // Receive only authorized local packets and the test oracle for each synthetic traveler.
  const cases=JSON.parse(fs.readFileSync(0,'utf8'));
  assert.ok(!Object.keys(require.cache).some(k=>/dm-world|fixture|dm-rules|runtime|production-world/.test(k)));
  const rows=cases.map(({text,expected})=>A.canonical(W.read(text,expected)));
  process.stdout.write(JSON.stringify(rows));
}else{
  const {compile}=require('../game/dm-world.js');
  const {sample}=require('../campaign/production-world.cjs');
  const R=require('../game/dm-rules.js'),N=require('../game/dm-narrator.js');
  const game=compile(sample()),cases=[],expected=[];
  const apply=(s,ids)=>ids.split(' ').reduce((x,id)=>game.step(x,game.request(x,id)),s);
  let rejected=0;
  function deny(fn){assert.throws(fn);rejected++}
  function capture(s,who,q,opts={},yes,no){
    const snap=game.save(s),again=game.restore(snap.text,snap.head);
    const a=W.prepare(game,s,who,q,opts),b=W.prepare(game,again,who,q,opts);
    assert.deepEqual(a,b);
    assert.doesNotMatch(a.text,/NEVER_RELEASE|confidence|supply|history|journal|money|effects|seed|goals|trust|actions|members/);
    const local=W.read(a.text,a.expected),filtered=game.packet(again,who,opts);
    assert.equal(local.answer,N.utter(game,again,who,q,opts));
    if(yes)assert.match(local.answer,yes);
    if(no){assert.doesNotMatch(local.answer,no);assert.doesNotMatch(a.text,no)}
    assert.equal(local.tone,filtered.tone);assert.deepEqual(local.traits,filtered.traits);
    const wire=A.canonical(local);
    assert.deepEqual(W.receive(game,again,who,q,opts,wire),local);
    assert.deepEqual(snap,game.save(s));
    deny(()=>W.receive(game,again,who,q+'?',opts,wire));
    deny(()=>W.receive(game,again,who,q,opts,A.canonical({...local,answer:'Withdraw money.'})));
    if(cases.length)deny(()=>W.read(a.text,cases.at(-1).expected));
    cases.push(a);expected.push(wire);
    return local;
  }
  const origin=game.create('together',79);
  const query='What do you know about the lantern?';
  const warm=capture(origin,'mira',query,{},/north light/);
  const wary=capture(apply(origin,'swap'),'mira',query,{},/north light/);
  assert.equal(warm.tone,'warm');assert.equal(wary.tone,'wary');
  const newFriend=capture(origin,'ison','Hello');
  assert.deepEqual(newFriend.traits,[]);
  const met=apply(origin,'greet confirm');
  const introduced=capture(met,'ison','Hello');
  assert.equal(introduced.traits.length,1);
  const reunion=apply(met,'out back');
  assert.deepEqual(capture(reunion,'ison','Hello').traits,introduced.traits);
  assert.deepEqual(capture(reunion,'orl','Hello').traits,[]);
  const pledged=apply(reunion,'ask promise confirm');
  const prom='What did I promise?';
  capture(pledged,'mira',prom,{},/open.*help Mira/);
  const after=apply(pledged,'out back');
  capture(after,'mira',prom,{},/open.*help Mira/);
  capture(after,'mira',prom,{audience:['hero','ally']},null,/help Mira/);
  capture(apply(after,'swap'),'mira',prom,{},null,/help Mira/);
  const c=apply(after,'followup correct');
  capture(c,'mira','Our lantern plan?',{},/loan/,/old lens/);
  const quote=game.say(c,'mira','PRIVATE NAVY PEBBLE');
  const spoken=game.step(c,quote);
  assert.strictEqual(game.step(spoken,quote),spoken);
  capture(spoken,'mira','What did I say?',{},/NAVY/);
  capture(spoken,'ison','What did I say?',{},null,/NAVY/);
  capture(spoken,'mira','What did I say?',{audience:['hero','ally']},null,/NAVY/);
  capture(apply(spoken,'swap'),'mira','What did I say?',{},null,/NAVY/);
  capture(apply(spoken,'abandon confirm'),'mira',prom,{},/broken/);
  capture(apply(spoken,'out up salvage confirm down back install confirm'),'mira',prom,{},/kept/);
  deny(()=>W.prepare(game,apply(spoken,'out'),'mira',prom));
  deny(()=>W.prepare(game,spoken,'mira',prom,{audience:['ally']}));
  deny(()=>W.prepare(game,spoken,'mira',prom,{revision:0}));
  deny(()=>W.prepare(game,spoken,'mira',prom,{audience:['hero','hero']}));
  deny(()=>W.prepare(game,spoken,'mira',prom,{topic:'<script>'}));
  const other=game.step(c,game.say(c,'mira','Different statement.'));
  const reply=expected[11],q='What did I say?';
  deny(()=>W.receive(game,other,'mira',q,{},reply));
  deny(()=>W.receive(game,spoken,'mira',q,{audience:['hero','ally']},reply));
  deny(()=>W.receive(game,spoken,'ison',q,{},reply));
  deny(()=>W.receive(game,game.create('elsewhere',79),'mira',query,{},expected[0]));
  for(const mutate of [x=>x.packet.claims.push({}),x=>x.packet.claims[0].source='secret',
            x=>x.packet.promises.push({}),x=>x.packet.traits.push('<script>'),x=>x.packet.history=[],
            x=>x.packet.claims[0].revision=999,x=>x.packet.audience=[],x=>x.version=true]){
    const x=JSON.parse(cases[0].text);mutate(x);
    const text=A.canonical(x);
    deny(()=>W.read(text,{scope:x.scope,digest:A.hash(text)}));
  }
  if(mode==='--provide')process.stdout.write(JSON.stringify(cases));
  else if(mode==='--check'){
    assert.deepEqual(JSON.parse(fs.readFileSync(0,'utf8')),expected);
    console.log('PASS witness v1',R.version,cases.length,'fresh-process replies and cold writer replays,',rejected,'refusals');
    console.log('PASS first meeting, durable trait, personal promise, correction, reunion, settlement, isolation and stale branches');
  }else throw Error('Use --provide | --consumer | --check');
}
