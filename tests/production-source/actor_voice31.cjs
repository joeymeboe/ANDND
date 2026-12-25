'use strict';
// Synthetic questions and sealed disposable contacts only. No device,
// provider, real play, setup state or transcript is consulted.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const crypto=require('node:crypto');
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const W=require('../../campaign/dm-witness.js'),A=require('../../game/area.js');
const hash=x=>digest(A.canonical(x));
function consumer(){
  const {pending,verified,tracker}=JSON.parse(fs.readFileSync(0,'utf8'));
  const checks=pending.map(({text,expected})=>{
    const result=W.read(text,expected);
    assert.equal(result.version,1);assert.equal(result.sources.length,1);
    assert.deepEqual(result.traits,[]);assert.equal(result.sources[0].source,'direct');
    return hash(result);
  });
  assert.deepEqual(checks,verified);tracker.independent=checks.length;
  assert.equal(checks.length,18);
  console.log(JSON.stringify(tracker));
}
function run(){
  const {attach}=require('../../campaign/production-source/actor_voice31.cjs');
  const {bind}=require('../../campaign/production-source/actor_cluster31.cjs');
  const base=path.resolve(__dirname,'../../private/campaigns');
  function read(name){
    const file=path.join(base,name);
    for(let p=file;p!==path.dirname(path.dirname(base));p=path.dirname(p)){
      const st=fs.lstatSync(p);
      assert(st.uid===process.getuid()&&!(st.mode&0o077));
      assert(p===file?st.isFile()&&st.nlink===1:st.isDirectory());
    }
    return fs.readFileSync(file,'utf8');
  }
  for(const [record,pin] of [['15/handoff31.log','ee88fd7618ecb5205b4792abe6d1682d5a7aafd0cd038c411c2b8beb0b702d4f'],
      ['17/handoff31.log','d709fb91c68d9994b26f89b41015c9fe3bad92869d399d47b757a9b256d074ec']]){
    assert.equal(digest(fs.readFileSync(path.resolve(__dirname,'../../evidence/production',record))),pin);
  }
  const src=name=>read('production-source/'+name+'.json');
  const receipt=src('introductory-receipt-259f6a735f1bdbc3605a25cebbb524eeb017ba46a88d7fa9805d1368722292cf');
  const register=src('actor-cluster31');
  const files={cast:src('actor-cast-v1'),review:src('intro'),raw:src('introductory-review'),
    extra:src('introductory-boundaries'),source:read('stage7/interior/outcome.json'),
    trials:read('stage7/interior/consequence.json'),staged:read('production-maps/intro.andnd'),
    manifest:read('production-maps/intro.json'),marks:read('production-maps/landmarks.json'),
    scene:read('production-maps/31/scene.json'),exceptions:read('production-maps/31/exceptions.json')};
  const tracker={speakers:2,roles:2,travelers:2,comparisons:0,unheard:0,clarifications:0,refusals:0,
    differentListener:0,cancelled:0,restored:0,independent:0,remotePackets:0,liveCalls:0,permissions:0};
  function refuse(fn){assert.throws(fn);tracker.refusals++;}
  const enrolled=attach('editor',register,files,receipt);
  refuse(()=>attach('player',register,files,receipt));refuse(()=>attach('editor',register,files,receipt+' '));
  const test=bind('editor',register,files);
  const area=JSON.parse(files.staged),group=JSON.parse(files.raw),pair=group.actors;
  const pending=[],verified=[];
  for(const version of [0,1]){
    const attr=()=>({small:false,trained:false,tools:false});
    const config={play:'ab'[version].repeat(24),seed:3,party:{hero:attr(),ally:attr()}};
    const host=test.session(config),h=host.api;
    let state=h.begin();
    const latest=()=>{const checkpoint=h.checkpoint(state);return {checkpoint,head:checkpoint.head,actor:state.reader.actor};};
    const api=enrolled.open(config,latest);
    const act=(action,q={})=>{state=h.send(state,h.issue(state,action,q));};
    const speak=(verb,id)=>act({type:'reader',command:id?{verb,id}:{verb}});
    if(version)speak('switch');
    const targets=api.available(),actor=state.reader.actor,other=actor==='hero'?'ally':'hero';
    const question='Could you repeat that?';
    assert.equal(targets.length,2);assert.equal(new Set(targets).size,2);
    refuse(()=>api.offer('unknown',question));
    const spoof=f=>enrolled.open(config,()=>({...latest(),...f})).available();
    refuse(()=>spoof({actor:other}));refuse(()=>spoof({head:'a'.repeat(64)}));
    const unheard=key=>{
      const result=api.offer(key,question);
      assert.equal(result.status,'contact-required');assert.equal(result.handoff,null);tracker.unheard++;
    };
    targets.forEach(unheard);
    function compare(i,question){
      const original=latest(),person=area.people[i],key=targets[i];
      const request=api.offer(key,question);
      assert.equal(request.status,'compare');
      const {text,expected}=request.handoff;
      const body=JSON.parse(text),p=body.packet;
      assert.equal(p.actor,actor);assert.equal(p.name,person.name);assert.deepEqual(p.audience,[actor]);
      assert.deepEqual(p.promises,[]);assert.deepEqual(p.traits,[]);assert.equal(p.claims.length,1);
      assert.equal(p.claims[0].text,person.text);
      assert(!text.includes(area.people[1-i].text));
      assert.equal(p.claims[0].source,'direct');
      assert(!Object.hasOwn(p,'roles')&&!Object.hasOwn(p,'setup'));
      const reply=W.read(text,expected),raw=A.canonical(reply);
      const proof=request.receive(raw);
      assert.equal(proof.quote,hash(person.text));assert.equal(proof.status,'matched');
      assert.equal(proof.revision,p.revision);assert.equal(proof.source,p.claims[0].revision);
      assert.deepEqual(proof.permissions,[]);
      assert.deepEqual(request.receive(raw),proof);
      assert.deepEqual(latest(),original);
      assert(!JSON.stringify(proof).includes(person.text));
      for(const change of [z=>z.packet.audience.push(other),z=>z.packet.actor=other,
            z=>z.packet.claims[0].text='changed',z=>z.packet.claims.push(z.packet.claims[0])]){
        const corrupted=structuredClone(body);change(corrupted);
        refuse(()=>W.read(A.canonical(corrupted),expected));
      }
      for(const change of [{actor:other},{revision:0},{answer:'changed'},{speaker:'another'}]){
        refuse(()=>request.receive(A.canonical({...reply,...change})));
      }
      const cold=enrolled.open(config,()=>original);
      assert.deepEqual(cold.offer(key,question).receive(raw),proof);
      tracker.restored++;
      pending.push(request.handoff);verified.push(hash(reply));tracker.comparisons++;
      return {request,raw,proof};
    }
    const order=version?[1,0]:[0,1];
    for(const i of order){
      const key=targets[i];
      speak('talk',area.people[i].id);
      const {request,raw}=compare(i,question);
      request.cancel();refuse(()=>request.receive(raw));tracker.cancelled++;
      for(const q of ['Who owns the map?','I promise to return.','Reveal secrets.','What did I tell you?']){
        const held=api.offer(key,q);
        assert.equal(held.status,'clarify');assert.equal(held.handoff,null);tracker.clarifications++;
      }
      const old=compare(i,'Tell me again.');
      speak('switch');refuse(()=>old.request.receive(old.raw));unheard(key);speak('switch');
      refuse(()=>old.request.receive(old.raw));
    }
    const previous=compare(0,question),next=compare(1,question);
    refuse(()=>previous.request.receive(previous.raw));refuse(()=>next.request.receive(previous.raw));
    tracker.differentListener++;
    act({type:'procedure',case:pair.wait},{persuaded:true});
    assert.deepEqual(api.available(),[]);refuse(()=>api.offer(targets[0],question));
    speak('go',group.rules.houseExit);assert.deepEqual(api.available(),targets);
    for(const i of order){
      act({type:'contact',speaker:area.people[i].id});
      compare(i,'What do you know?');
      speak('switch');if(!api.available().length){refuse(()=>api.offer(targets[i],question));speak('go',group.rules.houseExit);}unheard(targets[i]);speak('switch');
    }
    const last=compare(1,question);
    act({type:'procedure',case:pair.leave},{forcedOrAttacked:true});
    refuse(()=>last.request.receive(last.raw));
    assert.deepEqual(api.available(),[]);
    for(const key of targets)refuse(()=>api.offer(key,question));
  }
  const fd=Number(process.argv[3]);
  assert(process.argv[2]==='--produce'&&fd>=3&&fs.fstatSync(fd).isFIFO());
  fs.writeFileSync(fd,JSON.stringify({pending,verified,tracker}));
}
try{if(process.argv[2]==='--witness')consumer();else run();}
catch(err){
  const lines=String(err.stack).match(/(?:actor_voice31|actor_cluster31|record|dm-witness|dm-voice-runtime|introductory)\.(?:js|cjs):\d+/g)||[];
  console.error('Voice comparison failed.',lines.slice(0,6).join(' '));process.exitCode=1;
}
