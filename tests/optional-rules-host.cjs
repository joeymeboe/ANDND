'use strict';
// Disposable campaigns and known synthetic parties only.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const api=require('../campaign/session-desktop40.cjs');
const journal=require('../campaign/session-journal40.cjs');
const {adapter,start}=require('./production-award-session43.cjs');
const R=require('../game/optional-rules.js');
const {Area:A,DMLink:L}=require('../campaign/game-runtime.cjs');
const id=n=>n.toString(16).padStart(32,'0');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-preference-'));
let hosts=[];
function open(dir){const host=api.open(dir,adapter());hosts.push(host);return host}
function close(host){host.close();hosts=hosts.filter(x=>x!==host)}
function resume(host,play){return host.handle({op:'resume',play,width:390})}
function read(dir,play){
  const db=journal.open(dir);
  try{return db.read(play)}finally{db.close()}
}
function apply(host,play,view,operation,values,changes={}){
  return host.handle({op:'rules',play,width:390,stamp:view.stamp,
    revision:view.rulePreferences.revision,operation,values,...changes});
}
function strip(view){const {rulePreferences,...rest}=view;return rest}
function deny(fn){assert.throws(fn)}
async function run(){
try{
  const dir=path.join(root,'host'),play=id(1),other=id(2);
  let host=open(dir);
  assert.deepEqual(host.handle({op:'rules-capability'}),{rules:1});
  deny(()=>host.handle({op:'rules-capability',play}));
  const initial={v:1,values:{carry:'unlimited',quickRitual:true}};
  const first=host.handle({...start,play,optionalRules:initial});
  assert.deepEqual(first.rulePreferences,{v:1,revision:0,values:initial.values});
  assert.deepEqual(read(dir,play).snapshot.initialRules,initial);
  const legacy=host.handle({...start,play:other});
  assert.deepEqual(legacy.rulePreferences,{v:1,revision:0,values:{}});
  assert(!Object.hasOwn(read(dir,other).snapshot,'initialRules'));
  const orphanDir=path.join(root,'orphan');
  const orphan=require('../campaign/session-rule-preferences.cjs').open(orphanDir);
  orphan.prepare(id(7),initial);orphan.close();
  const orphanHost=open(orphanDir);
  deny(()=>orphanHost.handle({...start,play:id(7),optionalRules:{v:1,values:{fastRun:true}}}));
  assert.equal(orphanHost.bookmarks().length,0);
  assert.deepEqual(orphanHost.handle({...start,play:id(7),optionalRules:initial}).rulePreferences,
    {v:1,revision:0,values:initial.values});
  close(orphanHost);
  assert.equal(fs.statSync(path.join(dir,'rule-preferences.sqlite3')).mode&0o777,0o600);
  assert.equal(fs.readFileSync(path.join(dir,'rule-preferences.expected'),'utf8'),'andnd.optional-rules.1\n');
  deny(()=>host.handle({...start,play,optionalRules:{v:1,values:{fastRun:true}}}));
  deny(()=>host.handle({...start,play:id(3),optionalRules:{v:2,values:{}}}));
  assert.equal(host.bookmarks().length,2);
  const before=read(dir,play),beforeOther=read(dir,other);
  // A duplicate new request must never seed preferences for an old play.
  const legacyDuplicate=path.join(root,'legacy-duplicate'),legacyJournal=journal.open(legacyDuplicate);
  legacyJournal.create(other,beforeOther.snapshot);legacyJournal.close();
  const legacyHost=open(legacyDuplicate);
  deny(()=>legacyHost.handle({...start,play:other,optionalRules:initial}));
  const legacyPrefs=new DatabaseSync(path.join(legacyDuplicate,'rule-preferences.sqlite3'),{readOnly:true});
  assert.equal(legacyPrefs.prepare('SELECT count(*) AS count FROM prefs').get().count,0);
  legacyPrefs.close();
  assert.deepEqual(resume(legacyHost,other).rulePreferences,{v:1,revision:0,values:{}});
  close(legacyHost);
  const selected={carry:'increased',fastRun:true};
  const changed=apply(host,play,first,id(10),selected);
  assert.deepEqual(changed.rulePreferences,{v:1,revision:1,values:selected});
  assert.deepEqual(strip(changed),strip(first));
  assert.deepEqual(read(dir,play),before);
  assert.deepEqual(read(dir,other),beforeOther);
  assert.deepEqual(apply(host,play,first,id(10),selected),changed);
  deny(()=>apply(host,play,first,id(10),{fastRun:true}));
  deny(()=>apply(host,play,first,id(11),selected));
  deny(()=>apply(host,play,changed,id(10),{fastRun:true}));
  deny(()=>apply(host,play,changed,id(12),{unknown:true}));
  deny(()=>apply(host,play,changed,id(12),{carry:'heavy'}));
  deny(()=>apply(host,play,changed,id(12),{fastRun:'yes'}));
  deny(()=>apply(host,play,changed,id(12),selected));
  deny(()=>apply(host,play,changed,id(12),{fastRun:true},{stamp:'0'.repeat(64)}));
  deny(()=>apply(host,id(88),changed,id(12),{fastRun:true}));
  assert.deepEqual(read(dir,play),before);
  const resumed=resume(host,play);
  assert.deepEqual(resumed.rulePreferences,changed.rulePreferences);
  assert.deepEqual(resume(host,other).rulePreferences,legacy.rulePreferences);
  // Gameplay advances only through a normal offered command.
  const action=resumed.actions.find(x=>x.verb==='switch');
  assert(action);
  const moved=host.handle({op:'choose',play,width:390,stamp:resumed.stamp,choice:action.id,operation:id(20)});
  assert.equal(moved.revision,1);
  assert.deepEqual(moved.rulePreferences,changed.rulePreferences);
  assert.deepEqual(read(dir,play).snapshot.initialRules,initial);
  deny(()=>apply(host,play,resumed,id(21),{fastRun:true}));
  const settingsOnly=read(dir,play);
  const edited=apply(host,play,moved,id(22),{quickAttune:true});
  assert.deepEqual(edited.rulePreferences,{v:1,revision:2,values:{quickAttune:true}});
  assert.deepEqual(read(dir,play),settingsOnly);
  // Rules may be read while busy, but cannot be edited.
  const fault={},inner=adapter(fault);
  const busy=api.open(path.join(root,'busy'),{...inner,view(state){
    const value=inner.view(state);
    return fault.paused?{...value,actions:[]}:value;
  }});
  hosts.push(busy);
  let busyView=busy.handle({...start,play:id(5)});
  for(const flag of ['pending','paused']){
    fault[flag]=true;
    busyView=resume(busy,id(5));
    assert.equal(busyView[flag],true);
    deny(()=>apply(busy,id(5),busyView,id(30),{fastRun:true}));
    assert.deepEqual(read(path.join(root,'busy'),id(5)).snapshot.state.play.history,[]);
    fault[flag]=false;
  }
  close(busy);
  const base=adapter();
  function withBattle(state){
    return {...state,battle:{active:true,commands:[],board:{history:[],actors:{}}}};
  }
  const combatHost=api.open(path.join(root,'combat'),{...base,
    start(input){return withBattle(base.start(input))},
    restore(saved){const naked={play:saved.play};return withBattle(base.restore(naked,base.head(naked)))},
    head(state){return L.digest(state)},
    view(state){const view=base.view({play:state.play});return {...view,head:L.digest(state)}}
  });
  hosts.push(combatHost);
  const combatView=combatHost.handle({...start,play:id(6)});
  assert.equal(combatView.encounter,true);
  deny(()=>apply(combatHost,id(6),combatView,id(31),{fastRun:true}));
  assert.deepEqual(resume(combatHost,id(6)).rulePreferences,{v:1,revision:0,values:{}});
  close(combatHost);
  close(host);
  // Simulate an older host writing its ordinary checkpoint without the new
  // optional snapshot property. The independent selection must still exist.
  const rollback=path.join(root,'rollback'),oldJournal=journal.open(rollback);
  oldJournal.create(play,before.snapshot);
  const oldCheckpoint=structuredClone(settingsOnly.snapshot);
  delete oldCheckpoint.initialRules;
  oldJournal.commit(play,0,id(20),oldCheckpoint);
  oldJournal.close();
  fs.copyFileSync(path.join(dir,'rule-preferences.sqlite3'),path.join(rollback,'rule-preferences.sqlite3'));
  fs.copyFileSync(path.join(dir,'rule-preferences.expected'),path.join(rollback,'rule-preferences.expected'));
  const oldHost=open(rollback);
  assert.deepEqual(resume(oldHost,play).rulePreferences,edited.rulePreferences);
  close(oldHost);
  host=open(dir);
  assert.deepEqual(resume(host,play),edited);
  assert.deepEqual(resume(host,other).rulePreferences,legacy.rulePreferences);
  close(host);
  // A pre-existing v1 gameplay database lacks the optional preferences DB.
  const old=path.join(root,'old');fs.mkdirSync(old,{mode:0o700});
  fs.copyFileSync(path.join(dir,'sessions.sqlite3'),path.join(old,'sessions.sqlite3'));
  host=open(old);
  const fromOld=resume(host,other);
  assert.deepEqual(fromOld.rulePreferences,{v:1,revision:0,values:{}});
  assert.deepEqual(read(old,other),beforeOther);
  // Reconstruct a start interrupted after its journal commit.
  const recovered=resume(host,play);
  assert.deepEqual(recovered.rulePreferences,{v:1,revision:0,values:initial.values});
  assert.deepEqual(read(old,play),settingsOnly);
  close(host);
  // Damaged preferences cannot prevent ordinary gameplay from being opened.
  const damaged=path.join(root,'damaged');fs.mkdirSync(damaged,{mode:0o700});
  fs.copyFileSync(path.join(dir,'sessions.sqlite3'),path.join(damaged,'sessions.sqlite3'));
  fs.copyFileSync(path.join(dir,'rule-preferences.sqlite3'),path.join(damaged,'rule-preferences.sqlite3'));
  const editor=new DatabaseSync(path.join(damaged,'rule-preferences.sqlite3'));
  editor.exec("UPDATE prefs SET body='{}'");editor.close();
  host=open(damaged);
  assert.equal(host.rules,false);
  assert.deepEqual(host.handle({op:'rules-capability'}),{rules:0});
  assert(!Object.hasOwn(resume(host,play),'rulePreferences'));
  deny(()=>apply(host,play,edited,id(33),{fastRun:true}));
  deny(()=>host.handle({...start,play:id(4),optionalRules:initial}));
  close(host);
  // A missing database that was previously promised is not reset silently.
  const missing=path.join(root,'missing');fs.mkdirSync(missing,{mode:0o700});
  fs.copyFileSync(path.join(dir,'sessions.sqlite3'),path.join(missing,'sessions.sqlite3'));
  fs.copyFileSync(path.join(dir,'rule-preferences.expected'),path.join(missing,'rule-preferences.expected'));
  host=open(missing);
  assert.equal(host.rules,false);
  assert(!Object.hasOwn(resume(host,play),'rulePreferences'));
  close(host);
  // Pairing remains byte-for-byte compatible with older file clients.
  const wireDir=path.join(root,'wire'),host2=open(wireDir);
  const key=await crypto.subtle.generateKey({name:'AES-GCM',length:128},false,['encrypt','decrypt']);
  let ask='',reply='';
  let service=api.serve({key,session:host2,box:{read:()=>ask,write:wire=>{reply=wire}}});
  async function exchange(message){
    const requestId=L.token();
    ask=await L.seal(key,'ask',{...message,id:requestId});reply='';
    await service.poll();
    assert(reply);
    const packet=await L.open(key,'reply',reply);
    assert.equal(packet.id,requestId);
    return packet;
  }
  const paired=await exchange({kind:'campaign-pair',version:1});
  assert.deepEqual(Object.keys(paired).sort(),['id','kind','pair','version']);
  const capability=await exchange({kind:'campaign',pair:paired.pair,request:{op:'rules-capability'},gzip:false});
  assert.equal(capability.kind,'page');
  assert.deepEqual(JSON.parse(Buffer.from(capability.data,'base64')),{rules:1});
  const unsupported=await exchange({kind:'campaign',pair:paired.pair,request:{op:'bogus-capability'},gzip:false});
  assert.equal(unsupported.kind,'unavailable');
  service.close();hosts=hosts.filter(x=>x!==host2);
  const badFileHost=open(damaged);
  service=api.serve({key,session:badFileHost,box:{read:()=>ask,write:wire=>{reply=wire}}});
  const badPair=await exchange({kind:'campaign-pair',version:1});
  const badCapability=await exchange({kind:'campaign',pair:badPair.pair,request:{op:'rules-capability'},gzip:false});
  assert.deepEqual(JSON.parse(Buffer.from(badCapability.data,'base64')),{rules:0});
  service.close();hosts=hosts.filter(x=>x!==badFileHost);
  // Exercise the actual compact file envelope with the shared large-party fixture.
  const {createRequire}=require('node:module');
  const fixture=path.join(__dirname,'production-start-wire43.cjs');
  const source=fs.readFileSync(fixture,'utf8').split('async function run(){')[0];
  const {large,envelope}=new Function('require',source+'\nreturn {large,envelope}')(createRequire(fixture));
  const {Characters:C}=require('../campaign/game-runtime.cjs');
  const largeMessage=envelope(C.creator2.party(large(0),large(1)));
  largeMessage.request.optionalRules=initial;
  assert(A.size(A.canonical(largeMessage))>6000);
  assert.deepEqual(await L.open(key,'ask',await L.seal(key,'ask',largeMessage)),largeMessage);
  // Exercise the ZeroTier request dispatcher with in-memory sockets.
  const tls=require('node:tls'),{EventEmitter}=require('node:events');
  const original=tls.createServer;
  let connect;
  tls.createServer=(options,fn)=>{connect=fn;return new EventEmitter()};
  try{
    const zeroDir=path.join(root,'zero');fs.mkdirSync(zeroDir,{mode:0o700});
    const zeroHost=open(path.join(root,'zero-saves'));
    const zeroStart=zeroHost.handle({...start,play:id(14),optionalRules:initial});
    const zero=require('../campaign/session-zero44.cjs');
    zero.serve({dir:zeroDir,address:'127.0.0.1',peer:'127.0.0.2'},zeroHost,()=>true);
    function request(request){
      const socket=new EventEmitter();
      socket.localAddress='127.0.0.1';socket.remoteAddress='127.0.0.2';
      socket.setTimeout=()=>{};socket.destroy=()=>{throw Error('Unexpected socket denial')};
      let data;
      socket.end=reply=>{data=JSON.parse(reply)};
      connect(socket);
      socket.emit('data',Buffer.from(JSON.stringify({id:id(90),token:'a'.repeat(64),request})+'\n'));
      assert(data);return data;
    }
    const hello=request({op:'hello',version:44,magic:1});
    assert.equal(hello.status,'ready');assert.equal(hello.rules,1);
    const decision=request({op:'rules',play:id(14),width:390,stamp:zeroStart.stamp,
      revision:0,operation:id(91),values:{fastRun:true}});
    assert.equal(decision.status,'ok');
    assert.deepEqual(decision.view.rulePreferences,{v:1,revision:1,values:{fastRun:true}});
    assert.equal(decision.view.revision,0);
    close(zeroHost);
    const damagedHost=open(damaged);
    zero.serve({dir:zeroDir,address:'127.0.0.1',peer:'127.0.0.2'},damagedHost,()=>true);
    assert.equal(request({op:'hello',version:44}).rules,0);
    close(damagedHost);
    zero.serve({dir:zeroDir,address:'127.0.0.1',peer:'127.0.0.2'},{},()=>true);
    assert(!Object.hasOwn(request({op:'hello',version:44}),'rules'));
  }finally{tls.createServer=original}
  // Check all three capability states through the shipped phone connector.
  const vm=require('node:vm'),connector=fs.readFileSync(path.join(__dirname,'../game/zero-link44.js'),'utf8');
  for(const [answer,available,unavailable] of [[1,true,false],[0,false,true],[undefined,false,false]]){
    const win={addEventListener(){}},document={hidden:false,addEventListener(){}};
    const create=vm.runInNewContext(connector+'\nZeroConnect44',{window:win,document,setTimeout,clearTimeout,
      DMLink:{token:()=>id(99)+'0'.repeat(8)}});
    const bridge={ready:()=>true,send(requestId){
      queueMicrotask(()=>win.andndZeroReply(requestId,JSON.stringify({id:requestId,status:'ready',
        ...(answer===undefined?{}:{rules:answer})})));
      return true;
    }};
    const link=create(bridge);
    await new Promise(resolve=>link.show({review:resolve}));
    assert.equal(link.rules,available);assert.equal(link.rulesUnavailable,unavailable);
    link.disconnect();
  }
  console.log('PASS legacy and initial settings, two campaigns, exact retry, stale/forged requests, independent revision, unchanged gameplay, cold reopen and interrupted start.');
  console.log('PASS damaged or missing promised settings fail closed while gameplay remains readable.');
  console.log('PASS legacy file pairing, capability negotiation, packed start and ZeroTier dispatcher with in-memory sockets.');
}finally{
  for(const host of hosts)host.close();
  fs.rmSync(root,{recursive:true,force:true});
}
}
run().catch(error=>{console.error(error);process.exitCode=1});
