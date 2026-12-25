// Public examples only. No device, provider, local profile or player save.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
let requests=0;
globalThis.fetch=()=>{requests++;assert.fail('This exercise is offline.')};
const vm=require('node:vm');
const {sample}=require('../campaign/production-world.cjs');
const {compile,writer}=require('../game/dm-world.js');
const {journal}=require('../campaign/dm-voices.cjs');

function signedReader(){
  const apk='ANDND-0.34.apk',record=fs.readFileSync('evidence/production/31/signed34.log','utf8');
  const hash=data=>createHash('sha256').update(data).digest('hex');
  assert.ok(record.includes('Signed APK SHA-256 '+hash(fs.readFileSync(apk))));
  const html=execFileSync('unzip',['-p',apk,'assets/ANDND-Play.html'],{stdio:['ignore','pipe','inherit'],maxBuffer:24*1024*1024});
  assert.ok(record.includes('Game SHA-256 '+hash(html)));
  for(const name of ['area','dm-narrator','dm-rules'])
    assert.ok(html.includes(fs.readFileSync('game/'+name+'.js')),name);
  // Load only the published modules, including the original writer and
  // dual-generation vault even when the next build has changed them.
  const source=html.toString();
  const parts=source.slice(source.indexOf('// D&D 5e (2014) spell choices')).split('\n;\n');
  const scripts=['D&D 5e (2014) spell choices','Spell slots, preparation','2014 checks on a host',
    'Reviewed data, never code','The 2014 Bell Lane subset','Bell Lane combat uses the same flat',
    '2014 encounter transitions','Validated, measured square','The same five-foot cells',
    'One bounded document contract','Local dialogue gets only','Local speech, version 1',
    'The sole writer for story commands','Stage 6 candidate. The host owns','Synchronous dual-generation vault',
    'Shared phone and desktop contract'].map(prefix=>{
    const matches=parts.filter(p=>p.startsWith('// '+prefix));
    assert.equal(matches.length,1,prefix);
    return matches[0];
  });
  const {Area,AreaPlay,AreaStore}=vm.runInThisContext('(()=>{const module=undefined;'+
    scripts.join('\n;\n')+'\n;return {Area,AreaPlay,AreaStore}})()');
  const data=Area.read(JSON.stringify(require('../game/ferry.json')));
  const rows=['',''];
  const disk={read:i=>rows[i],write(i,before,text){
    if(rows.some((row,n)=>row!==before[n]))return false;
    rows[i]=text;
    return true;
  }};
  let vault=AreaStore.open(disk);
  vault.commit(AreaStore.add(vault.data,AreaStore.fresh(data)));
  const send=(verb,text)=>vault.send(AreaPlay.request(data,vault.current.play,text?{verb,text}:{verb}));
  const ask=text=>send('converse',text).line;
  const reopen=()=>{vault=AreaStore.open(disk)};
  assert.match(ask('I tell Lena my oath.'),/Which person/);
  const words='I promise Tess to bring a violet ribbon.';
  ask(words);reopen();send('cancel');
  assert.equal(vault.current.play.memory.length,0);
  assert.doesNotMatch(ask('What did I promise Tess?'),/ribbon/);
  ask(words);send('confirm');reopen();
  assert.ok(ask('What did I promise Tess?').includes(words));
  send('switch');reopen();
  assert.doesNotMatch(JSON.stringify(AreaPlay.view(data,vault.current.play)),/ribbon/);
  assert.doesNotMatch(ask('What did I promise Tess?'),/ribbon/);
  send('switch');
  ask('I would like to climb');reopen();send('cancel');
  assert.match(ask('Where am I?'),/Pier/);
  ask('I would like to climb');send('confirm');reopen();
  assert.match(ask('What happened?'),/Bell loft/);
  assert.doesNotMatch(ask('What did I promise Tess?'),/ribbon/);
  ask('I climb down');send('confirm');reopen();
  assert.match(ask('Where am I?'),/Back at Pier/);
  assert.ok(ask('What did I promise Tess?').includes(words));
  console.log('09 PASS signed 0.34 reader modules, ambiguous speaker, cancelled and remembered promise, actor switch, cancelled and completed travel after reopen.');
}

// Separate stores exercise the writer and its consumer. Recompile from the
// definition on each reopen, with no cached state or regenerated dialogue.
function store(){
  let saved=null;
  return {read:()=>saved,commit(previous,checkpoint){
    if(previous!==(saved?.head??null))return false;
    saved=structuredClone(checkpoint);
    return true;
  }};
}
function session(definition){
  const play=store(),conversation=store();
  let game,w,log;
  function reopen(){
    game=compile(definition);
    w=writer(game,play);
    log=journal(game,()=>w.state,conversation);
  }
  reopen();
  return {
    reopen,view:()=>game.view(w.state),entries:()=>log.entries(),
    request:id=>game.request(w.state,id),
    act:id=>w.send(typeof id==='string'?game.request(w.state,id):id),
    ask:(id,text,person='journal')=>log.prepare(id,person,text,person==='journal'?{journalVersion:1}:{})
  };
}

async function publicVoice(){
  const s=session(sample()),question='What about the missing lens?';
  const before=s.view();
  const local=await s.ask('local',question,'mira').finish();
  assert.match(local,/north light/);
  const stopped=s.ask('stop',question,'mira');stopped.cancel();
  await assert.rejects(stopped.finish());
  const simulated=await s.ask('sim',question,'mira').finish(p=>{
    assert.doesNotMatch(JSON.stringify(p),/mira|north light|lens|NEVER_RELEASE/i);
    return JSON.stringify({version:p.version,kind:p.kind,challenge:p.challenge,parts:p.parts,variant:1});
  });
  assert.notEqual(simulated,local);assert.match(simulated,/north light/);
  assert.equal(await s.ask('invalid',question,'mira').finish(()=>'{'),local);
  assert.deepEqual(s.view(),before);
  const late=s.ask('late',question,'mira');
  s.act('ask');s.act('promise');s.act('cancel');
  await assert.rejects(late.finish());
  assert.doesNotMatch(await s.ask('unmade','Our promise?','mira').finish(),/help Mira/);
  s.act('promise');s.act('confirm');
  const recalled=s.ask('made','Our promise?','mira');
  assert.equal(recalled.packet,null);
  assert.match(await recalled.finish(),/help Mira/);
  const entries=s.entries();
  assert.deepEqual(entries.slice(0,3).map(e=>e.line),[local,simulated,local]);
  assert.equal(entries.length,5);assert.doesNotMatch(JSON.stringify(entries),/NEVER_RELEASE/);
  s.reopen();assert.deepEqual(s.entries(),entries);
  s.act('swap');s.reopen();assert.deepEqual(s.entries(),[]);
  s.act('lead');s.reopen();
  assert.deepEqual(s.entries().map(e=>e.line),entries.map(e=>e.line));
  assert.ok(s.entries().every(e=>!e.next.length));
  console.log('09 PASS public preview, local and simulated selections, invalid fallback, cancelled and stale replies, five exact actor-scoped lines recovered, stale choices removed.');
}

// Additional v1 author binding. A saved outcome unlocks a specific return
// visit at the pier. Neither route needs a new engine operation.
function parcels(){
  const d=sample();
  d.id='harbor';d.flags.push('counter','courier','collected');
  d.quests.push({id:'parcel',revision:1,giver:null,title:'The spare gloves',
    goal:'Hand in the gloves at the pier or leave them with the glass workers.'});
  const status=value=>['quest','parcel',value];
  const add=(id,at,label,when,effects)=>d.actions.push({
    id,at,label,when:[['actor','hero'],...when],effects,cost:0,confirm:true
  });
  add('notice','pier','Read the lost property notice',[status('unknown')],[status('active')]);
  for(const [id,place,label,amount,followup] of [
    ['counter','pier','Hand in the gloves at the counter',1,'Collect the signed receipt'],
    ['courier','works','Leave the gloves with a worker',2,'Read the courier’s thank-you note']
  ]){
    add(id,place,label,[status('active')],[status('completed'),['money',amount],['flag',id,true]]);
    add(id+'-return','pier',followup,[status('completed'),['flag',id,true],['flag','collected',false]],
      [['flag','collected',true]]);
  }
  return d;
}

async function author(route,reward){
  const s=session(parcels());
  const ask=async(id,text)=>{
    const q=s.ask(id,text);
    assert.equal(q.packet,null);
    return q.finish();
  };
  s.act('notice');s.act('confirm');
  assert.match(await ask('goal','What are my goals?'),/gloves/);
  s.act('swap');s.reopen();
  assert.deepEqual(s.entries(),[]);assert.deepEqual(s.view().goals,[]);
  assert.doesNotMatch(JSON.stringify(s.view().journal),/gloves/);
  s.act('lead');
  if(route==='courier')s.act('out');
  s.act(route);s.reopen();s.act('cancel');
  assert.equal(s.view().money,0);assert.equal(s.view().goals.length,1);
  s.act(route);
  const confirmation=s.request('confirm');
  s.act(confirmation);s.reopen();s.act(confirmation);
  assert.equal(s.view().money,reward);
  if(route==='counter')s.act('out');
  s.reopen();s.act('back');
  assert.match(await ask('done','What are my goals?'),/no active quest/);
  const inventory=await ask('payment','What am I carrying?');
  assert.ok(inventory.endsWith(reward===1?'1 coin.':'2 coins.'));
  const view=s.view(),entries=s.entries();
  s.reopen();assert.deepEqual(s.view(),view);assert.deepEqual(s.entries(),entries);
  assert.equal(view.journal.filter(e=>e.text==='The spare gloves · completed').length,1);
  assert.deepEqual(view.actions.filter(a=>a.id.endsWith('-return')).map(a=>a.id),[route+'-return']);
  for(const id of ['counter','courier','notice'])assert.throws(()=>s.request(id));
  s.act(route+'-return');s.act('confirm');s.reopen();
  assert.throws(()=>s.request(route+'-return'));assert.equal(s.view().money,reward);
  console.log('12 PASS v1 '+route+' solution, cancelled review, restored confirmation retry, '+reward+' coin(s) once, owner-only journal and unique return action after recovery.');
}

(async()=>{
  signedReader();
  await publicVoice();
  await author('counter',1);
  await author('courier',2);
  assert.equal(requests,0);
  console.log('PASS zero network fetch attempts. All sessions used synthetic data and disposable memory stores.');
})().catch(error=>{console.error(error);process.exitCode=1});
