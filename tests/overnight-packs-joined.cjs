// Disposable host and file-backed phone cache. No deployment or player files.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash,randomBytes}=require('node:crypto');
const {Area:A}=require('../campaign/game-runtime.cjs');
const install=require('../game/content-packs/install.js');
const transfer=require('../campaign/content-packs/transfer.cjs');
const reader=require('../campaign/content-packs/play.cjs');
const R=require('../campaign/content-packs/retention.cjs'),B=require('../campaign/content-packs/retention-backup.cjs');
const {open}=require('../campaign/session-journal40.cjs'),{bind}=require('../campaign/spell-journal.cjs');
const {pilot,library,scene}=require('./spell-engine/pilot.cjs');
const {build}=require('./overnight-packs-compat-fixture.cjs'),{setup}=require('./overnight-packs-play.cjs');
const base={library,handlers:[require('../campaign/spell-levels/0/fire-bolt.cjs')]};
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const token=i=>String(i).padStart(32,'0');
const code=[
 ...['compat','play','play-map','play-session','retention','retention-backup','transfer'].map(n=>'campaign/content-packs/'+n+'.cjs'),
 'game/content-packs/compat.js','game/content-packs/install.js','game/area.js',
 'campaign/spell-journal.cjs','campaign/session-journal40.cjs'
];
const freeze=()=>Object.fromEntries(code.map(n=>[n,createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',n))).digest('hex')]));
// Constants independent of the fixture's expected data and generated names.
const oracle={slot:1,damage:8,entry:[0,0],exit:[2,1],feet:15,level:2,hp:13,heal:4,skills:['Arcana','Stealth']};
async function run(root){
 const before=freeze(),rules=hash(before),peer='b'.repeat(64);
 const dir=name=>path.join(root,name),src=dir('play'),dst=dir('restored');
 const desk=transfer.open(dir('desktop'));
 let store=open(src),cut=false,defaults=null;
 try{
  const old=pilot(),legacy=()=>bind({store,play:token(0),library,sceneFor:scene,initial:old.state,rules:hash(library.edition)});
  const original=legacy();original.start();
  const baseline=original.submit(0,token(1),old.command,()=>assert.fail('unexpected draw'));
  const saved=store.read(token(0));
  const seed=randomBytes(12).toString('hex'),stages=[],games=[];
  const storage={
    getItem:k=>fs.existsSync(dir(k))?fs.readFileSync(dir(k),'utf8'):null,
    setItem:(k,v)=>fs.writeFileSync(dir(k),v),removeItem:k=>fs.rmSync(dir(k),{force:true})
  };
  let reads=0,receipts=0;
  function exchange(q){
    const r=desk.handle(peer,q);
    if(q.op==='content-read'){
      reads++;
      if(cut)throw Error('discarded response');
      const raw=Buffer.from(r.data,'base64').toString();
      assert.doesNotMatch(raw,/"(?:cells|entry|exit|anchor|draft|units|journal)":/);
    }
    if(q.op==='content-receipt')receipts++;
    return r;
  }
  const app=()=>install(A,{storage,exchange}),offline=()=>install(A,{storage}).read();
  assert.equal(offline(),null);
  const options={load:id=>desk.load(id)?.bundle,readers:new Map([[rules,reader]]),
    legacy:s=>s.origin===saved.snapshot.origin?legacy:null};
  function create(choice,draft,host){
    assert(choice.ok);
    return choice.reader.open(choice.resolved,{base,campaign:'pilot',enabled:options.policy.allowed}).start(draft,host);
  }
  function play(stage,actor,cache,pin){
    // Reuse only the public test host geometry and eligibility hooks.
    const {host}=setup(seed,actor,stage);
    const lookup=kind=>cache.index.entries.find(e=>e.kind===kind);
    const draft={set:cache.digest,actor,spell:lookup('spell').id,...(stage===4?
      {cls:lookup('class').id,skills:['Insight','Medicine'],background:lookup('background').id}:{})};
    const choice=R.fresh(defaults,pin,options),game=create(choice,draft,host);
    const id=token(games.length+1),writer=R.writer(store,id,choice.binding,game);
    let snap=writer.start();
    const view=()=>game.view(snap,id);
    function pick(label,dice=[]){
      const menu=game.session.menu(snap,id),a=menu.actions.filter(x=>x.label.startsWith(label));
      assert.equal(a.length,1,label);
      const cmd=menu.resolve(menu.stamp,a[0].id);
      snap=writer.submit(snap.revision,token(snap.revision+1),cmd,sides=>{
        const [n,value]=dice.shift();assert.equal(n,sides);return value;
      });
      assert.equal(dice.length,0);
    }
    if(stage===1){
      assert(!view().actions.some(a=>a.label==='Harbor gate'));
      pick('Switch character');
      const slots=view().sheet.slots[0],hp=snap.state.units.guard.hp;
      pick('Ember Spiral');pick('Confirm · Ember Spiral',[[20,16],[6,6],[6,2]]);
      assert.equal(slots-view().sheet.slots[0],oracle.slot);
      assert.equal(hp-snap.state.units.guard.hp,oracle.damage);
      assert.equal(snap.state.turn.actions,0);
    }else if(stage===2){
      assert.equal(view().sheet.cls,'fighter');
      pick('Harbor gate');
      assert.equal(view().map.asset,lookup('map').sha256);
      assert.deepEqual(view().map.at,oracle.entry);
      for(const dir of ['east','east','south'])pick('Step '+dir);
      assert.deepEqual(view().map.at,oracle.exit);
      pick('Return · Harbor gate');
      assert.equal(snap.state.units.hero.place,'pier');
      const t=snap.state.travel.hero;
      assert.deepEqual([t.enter,t.return,t.feet],[1,1,oracle.feet]);
    }else{
      if(actor==='ally')pick('Switch character');
      assert.equal(view().sheet.cls,draft.cls);
      assert.deepEqual(view().sheet.skills.slice(2),oracle.skills);
      const hp=view().sheet.hp;
      pick('New Dawn',[[8,3]]);
      assert.equal(view().sheet.hp-hp,oracle.heal);
      pick('Advance');
      assert.deepEqual([view().sheet.level,view().sheet.max,view().sheet.remaining],[oracle.level,oracle.hp,1]);
    }
    games.push({id,host,draft,snap,pin});
  }
  for(const stage of [1,2,4]){
    const f=build(seed,{stage}),prior=offline();
    const added=Object.values(f.ids).slice(prior?.index.entries.length||0,stage);
    for(const id of added){
      assert(!prior?.definitions[id]);
      assert(!code.some(n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8').includes(id)));
    }
    const set=desk.approve(f.bundle,f.policy);
    options.policy=desk.load(set.digest).policy;
    const phone=app(),offer=await phone.check();
    assert.equal((await phone.install(offer)).digest,set.digest);
    const cache=offline();
    assert.deepEqual(cache.index,set.index);
    assert.deepEqual(Object.keys(cache.definitions).sort(),Object.values(f.ids).slice(0,stage).sort());
    const pin=R.binding(set,rules);
    defaults=R.defaults(defaults,pin);
    play(stage,'hero',cache,pin);
    if(stage===4)play(stage,'ally',cache,pin);
    assert.deepEqual(store.read(token(0)),saved);
    stages.push({set:cache.digest,kinds:cache.index.entries.map(e=>e.kind),reads,receipts});
  }
  const next=build(seed,{revision:2});
  desk.approve(next.bundle,next.policy);
  const client=app(),offer=await client.check();
  cut=true;
  await assert.rejects(client.install(offer),e=>e.code==='offline');
  assert.equal(reads,stages.at(-1).reads+1);
  assert.equal(receipts,3);
  assert.equal(offline().digest,defaults.active.set);
  cut=false;
  const back=R.rollback(defaults,options);
  assert(back.ok);defaults=back.defaults;
  desk.activate(defaults.active.set);
  assert.equal((await app().rollback()).digest,defaults.active.set);
  assert.equal(offline().digest,stages[1].set);
  const refs={defaults,drafts:[],backups:[]};
  const {archive,receipt}=JSON.parse(JSON.stringify(B.capture(store,refs,options)));
  assert.deepEqual(receipt.sets,stages.map(x=>x.set).sort());
  store.close();fs.mkdirSync(dst,{mode:0o700});
  fs.copyFileSync(path.join(src,'sessions.sqlite3'),path.join(dst,'sessions.sqlite3'));
  store=open(dst);
  options.load=()=>null;
  const recovered=B.recover(store,refs,options,archive,receipt);
  assert(recovered.ok);
  options.load=id=>recovered.bundles.get(id);
  assert.deepEqual(store.read(token(0)),saved);
  assert.deepEqual(R.select(saved.snapshot,options).reader().resume(),baseline);
  for(const {id,host,draft,snap,pin} of games){
    const choice=R.select(store.read(id).snapshot,options);
    assert.deepEqual(choice.binding,pin);
    const game=create(choice,draft,host);
    assert.deepEqual(R.writer(store,id,choice.binding,game).resume(),snap);
  }
  assert.deepEqual(freeze(),before);
  console.log(JSON.stringify({seed,files:before,rules,oracle,stages,interrupted:true,rollback:defaults.active.set,
    journal:archive.journal,restored:games.map(g=>hash(g.snap)),legacy:hash(baseline)},null,2));
 }finally{store.close();desk.close()}
}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'pack-joined-'));
run(root).catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
