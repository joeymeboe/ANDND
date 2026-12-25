// Only a new temporary SQLite journal and generated, public test content.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {open}=require('../campaign/session-journal40.cjs');
const {bind}=require('../campaign/spell-journal.cjs');
const {pilot,library,scene}=require('./spell-engine/pilot.cjs');
const {build}=require('./overnight-packs-compat-fixture.cjs');
const {setup}=require('./overnight-packs-play.cjs');
const {resolve}=require('../campaign/content-packs/compat.cjs');
const playReader=require('../campaign/content-packs/play.cjs');
const R=require('../campaign/content-packs/retention.cjs');
const B=require('../campaign/content-packs/retention-backup.cjs');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const token=i=>String(i).repeat(32);
const rules=hash(['play','play-map','play-session'].map(file=>
  fs.readFileSync(require.resolve('../campaign/content-packs/'+file+'.cjs'),'utf8')));
const none=()=>assert.fail('Unexpected draw');
function check(root){
  const src=path.join(root,'source'),dst=path.join(root,'restore');
  let store=open(src);
  try{
    const old=pilot(),legacyRules=hash(library.edition);
    const original=()=>bind({store,play:token(0),library,sceneFor:scene,initial:old.state,rules:legacyRules});
    const writer=original();writer.start();
    const before=writer.submit(0,token(1),old.command,none);
    const legacyHead=store.read(token(0));
    const {draft,host,fixture}=setup(1),policy=structuredClone(fixture.policy);
    const packs=new Map(),pins=[],games=[];
    for(let revision=1;revision<=7;revision++){
      const f=build(1,{revision});
      Object.assign(policy.approved,f.policy.approved);
      const set=resolve(f.bundle,policy);
      policy.pins=set.pins;
      packs.set(set.digest,f.bundle);
      pins.push(R.binding(set,rules));
      assert.throws(()=>R.binding({...set},rules));
    }
    const options={load:id=>packs.get(id),policy,readers:new Map([[rules,playReader]]),
      legacy:s=>s.origin===legacyHead.snapshot.origin?original:null};
    function game({reader,resolved}){
      return reader.open(resolved,{campaign:policy.campaign,enabled:policy.allowed,
          base:{library,handlers:[require('../campaign/spell-levels/0/fire-bolt.cjs')]}})
        .start({...draft,set:resolved.digest},host);
    }
    let defaults=null;
    for(const [i,pin] of pins.slice(0,2).entries()){
      defaults=R.defaults(defaults,pin);
      const selected=R.fresh(defaults,pin,options),play=token(i+1);
      assert(selected.ok);
      const g=game(selected),session=R.writer(store,play,selected.binding,g);
      const start=session.start(),m=g.session.menu(start,play);
      const action=m.actions.find(a=>a.label===host.gates[fixture.ids.map].label);
      const command=m.resolve(m.stamp,action.id);
      const result=session.submit(0,token(1),command,none);
      assert.equal(result.state.units.hero.place,fixture.ids.map);
      assert.deepEqual(session.submit(0,token(1),command,none),result);
      games.push(result);
    }
    assert.notEqual(pins[0].set,pins[1].set);
    assert.equal(R.fresh(defaults,pins[0],options).hold,'refresh-offer');
    assert.throws(()=>R.bound(store,token(1),pins[1]).commit(token(1),1,token(2),{}));
    assert.throws(()=>R.bound(store,token(0),pins[1]).commit(token(0),1,token(2),{}));
    assert.throws(()=>R.writer(store,token(1),pins[1],game(R.select({content:pins[0]},options))));
    const heads=()=>store.bookmarks().map(({id})=>store.read(id));
    const malformed=Object.defineProperty({},'hidden',{value:123});
    assert.throws(()=>R.bound(store,token(5),pins[1]).create(token(5),malformed));
    const unchanged=heads();
    defaults=R.defaults(defaults,pins[2]);
    defaults=R.defaults(defaults,pins[3]);
    const saved=unchanged[1].snapshot;
    for(const [overrides,hold] of [
      [{load:()=>null},'original-set-required'],[{load:()=>packs.get(pins[1].set)},'original-set-required'],
      [{readers:new Map()},'original-reader-required'],
      [{policy:{...policy,revoked:[fixture.bundle.roots[0]]}},'content-unavailable'],
      [{policy:{...policy,allowed:[]}},'content-unavailable']
    ])assert.equal(R.select(saved,{...options,...overrides}).hold,hold);
    for(const content of [null,undefined,{...pins[0],v:2},{...pins[0],campaign:'other'}])
      assert.equal(R.select({...saved,content},options).hold,'invalid-binding');
    assert.equal(R.rollback(defaults,{...options,load:()=>null}).ok,false);
    const rolled=R.rollback(defaults,options);
    assert.deepEqual(rolled.defaults,{active:pins[2],previous:pins[3]});
    assert.deepEqual(heads(),unchanged);
    const refs={defaults:rolled.defaults,drafts:[pins[4]],backups:[pins[5]]};
    const {archive,receipt}=JSON.parse(JSON.stringify(B.capture(store,refs,options)));
    assert.deepEqual(receipt.sets,pins.slice(0,6).map(p=>p.set).sort());
    for(const key of packs.keys())if(!receipt.sets.includes(key))packs.delete(key);
    assert.equal(packs.size,6);
    store.close();
    fs.mkdirSync(dst,{mode:0o700});
    fs.copyFileSync(path.join(src,'sessions.sqlite3'),path.join(dst,'sessions.sqlite3'),fs.constants.COPYFILE_EXCL);
    packs.clear();
    store=open(dst);
    const absent=structuredClone(archive);
    delete absent.bundles[pins[0].set].objects[receipt.objects[0]];
    assert.equal(B.recover(store,refs,options,absent,receipt).ok,false);
    // Missing dependencies must fail even if the file checksum is recomputed.
    assert.equal(B.recover(store,refs,options,absent,{...receipt,digest:hash(absent)}).ok,false);
    assert.throws(()=>B.capture(store,refs,{...options,load:id=>absent.bundles[id]}));
    assert.equal(B.recover(store,refs,{...options,policy:{...policy,allowed:[]}},archive,receipt).ok,false);
    assert.equal(R.select(store.read(token(1)).snapshot,options).hold,'original-set-required');
    const restored=B.recover(store,refs,options,archive,receipt);
    assert(restored.ok);
    options.load=id=>restored.bundles.get(id);
    for(const [i,expected] of games.entries()){
      const play=token(i+1),choice=R.select(store.read(play).snapshot,options);
      assert.deepEqual(choice.binding,pins[i]);
      assert.equal(choice.resolved.index.entries[0].revision,i+1);
      assert.deepEqual(R.writer(store,play,choice.binding,game(choice)).resume(),expected);
    }
    const legacy=R.select(store.read(token(0)).snapshot,options);
    assert.equal(legacy.binding,null);
    assert.deepEqual(legacy.reader().resume(),before);
    assert.deepEqual(heads(),unchanged);
    console.log(JSON.stringify({legacyHead:hash(legacyHead),legacyOutcome:hash(before),reader:rules,
      restored:games.map(hash),journal:archive.journal,retained:receipt.sets.length,
      manifests:receipt.manifests.length,objects:receipt.objects.length,evicted:1}));
  }finally{store.close()}
}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'pack-retention-'));
try{check(root)}finally{fs.rmSync(root,{recursive:true,force:true})}
