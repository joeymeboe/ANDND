'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {create}=require('../game/pack-adventure66.js'),Area=require('../game/area.js');
const pk=require('../campaign/adventures/pool-road-preview/pack.json');
const base=path.join(__dirname,'../private/world74/play');
const storage='andnd.adventure.1.'+pk.id,prefix=storage+'.run.1.';
const file=id=>path.join(base,id+'.json');
const write=(id,s)=>fs.writeFileSync(file(id),JSON.stringify(s),{mode:0o600});
const data=id=>JSON.parse(fs.readFileSync(file(id),'utf8'));
const key=Object.keys(data('old')).find(k=>k.startsWith(prefix)&&!k.endsWith('previous'));
const raw=id=>data(id)[key];
const envelope=(world,looks=null)=>JSON.stringify({world,looks,digest:Area.hash(JSON.stringify({world,looks}))});
function backup(...versions){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'world74-fixture-'));
 try{
  const store=require('../campaign/party73-sync.cjs').open(dir);
  for(const raw of versions){
   const bytes=Buffer.from(raw),total=bytes.length,size=21*1024;
   const sha=createHash('sha256').update(bytes).digest('hex');
   for(let offset=0;offset<total;offset+=size){
    const chunk=bytes.subarray(offset,offset+size).toString('base64');
    const receipt=store.handle('fixture',{op:'expedition-backup',v:1,storage,run:key.slice(prefix.length),sha,total,offset,chunk});
    assert.equal(receipt.state,offset+size>=total?'stored':'continue');
   }
  }
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
function check(p){
 const r=create(p);
 const old=JSON.parse(raw('old')).world,prior=r.restore(old);
 assert.equal(envelope(r.save(prior)),raw('old'));
 const met=r.act(prior,'e2');
 assert.equal(envelope(r.save(met)),raw('old-ismark'));
 assert.throws(()=>r.restore({...old,expected:'{}'}),/diverged/);
 if(!p.annex)return;
 const rooms=p.areas.filter(a=>a.interior),inn=rooms.find(a=>a.id==='interior-e2');
 const inside=r.act(prior,'enter-e2'),snapshot=r.save(inside);
 assert.equal(inside.areaId,inn.id);
 assert.deepEqual(Object.keys(inside.layouts),[inn.id]);
 assert.deepEqual(r.restore(snapshot),inside);
 const updated=structuredClone(p);
 updated.annex.digest='0'.repeat(64);
 updated.areas.find(a=>a.id===inn.id).interior.objects=[];
 assert.deepEqual(create(updated).restore(snapshot),inside);
 const stale=structuredClone(snapshot),state=JSON.parse(stale.expected);
 state.layouts[inn.id]='f'.repeat(64);stale.expected=JSON.stringify(state);
 assert.throws(()=>r.restore(stale),{code:'LAYOUT_MISMATCH'});
 write('mismatch',{[key]:envelope(stale),[key+'.previous']:raw('old')});
 backup(raw('old'),envelope(snapshot),envelope(r.save(r.act(inside,'e2'))));
 const actions=s=>r.view(s).actions;
 const has=(s,id)=>actions(s).some(c=>c.id===id);
 assert(!has(inside,'accept'));
 const story=r.act(inside,'e2');
 assert(has(story,'accept'));assert(!has(story,'e2'));
 assert.deepEqual(story.done,met.done);
 assert.equal(story.log.at(-1),met.log.at(-1));
 const out=r.act(story,'leave-e2');
 assert(!has(out,'e2'));assert(has(out,'accept'));
 assert.deepEqual(out.actors[0].at,p.links.find(a=>a.id==='enter-e2').at);
 const switched=r.act(prior,'switch:ally'),entered=r.act(switched,'enter-e2');
 assert.equal(entered.active,'ally');
 assert.deepEqual(entered.actors[1].at,p.links.find(a=>a.id==='enter-e2').arrival);
 const again=r.act(r.act(entered,'leave-e2'),'enter-e2');
 assert.deepEqual(r.restore(r.save(again)),again);
 if(rooms.some(a=>a.id==='interior-e3')){
   for(const id of ['enter-e3','force-e3','enter-e4','ascend-e3','comfort-e3','descend-e3'])
     assert.throws(()=>r.act(prior,id),/Unavailable/);
   let street=r.act(prior,'e3');
   for(let i=0;i<2;i++){
     const failed=r.act(street,'force-e3');
     assert(!has(failed,'enter-e3'));assert(has(failed,'force-e3'));
     assert.equal(failed.clock,street.clock+1);
     assert.notEqual(failed.rng,street.rng);
     street=r.restore(r.save(failed));
   }
   street=r.act(street,'force-e3');
   assert(has(street,'enter-e3'));assert(!has(street,'force-e3'));
   const lower=r.act(street,'enter-e3'),upper=r.act(lower,'ascend-e3');
   assert(has(upper,'comfort-e3'));assert(!has(upper,'leave-e3'));assert(!has(lower,'comfort-e3'));
   const returned=r.act(r.act(r.restore(r.save(upper)),'descend-e3'),'leave-e3');
   assert(!has(returned,'force-e3'));assert(has(returned,'enter-e3'));
   const changed=structuredClone(p);
   const home=changed.areas.find(a=>a.id==='upper-e3');
   home.grid[0]+='#';
   assert.deepEqual(create(changed).restore(snapshot),inside);
   assert.throws(()=>create(changed).restore(r.save(returned)),{code:'LAYOUT_MISMATCH'});
 }
 if(rooms.some(a=>a.id==='interior-e4')){
   const visited=r.act(prior,'e4');
   const rejected=r.act(visited,'persuade');
   assert(!has(rejected,'enter-e4'));assert(!has(rejected,'request-help'));
   for(const [s,id] of [[visited,'assure'],[r.act(r.act(met,'accept'),'e4'),'knock']]){
     assert(!has(s,'enter-e4'));
     const permitted=r.act(s,id);
     assert(has(permitted,'enter-e4'));
     const inside=r.act(permitted,'enter-e4');
     assert(has(inside,'request-help'));
     const asked=r.act(inside,'request-help');
     assert.deepEqual(asked.world.facts,r.act(permitted,'request-help').world.facts);
     assert(!has(r.act(asked,'leave-e4'),'request-help'));
   }
 }
 console.log('Layout, alias, control, backup and replay checks passed for',rooms.map(a=>a.id));
}
if(require.main===module){
 const pack=process.argv.includes('--baseline')?pk:require('../campaign/catalog66/index.cjs').catalog().find(c=>c.id===pk.id).pack;
 if(pack!==pk)assert(pack.annex);
 check(pack);
}
module.exports={check,backup};
