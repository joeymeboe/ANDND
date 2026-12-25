'use strict';
// Shared interruption at an inactive walk with a long synthetic play history.
// No connection to a device here. The Android owner may bind this fixture to
// the already guarded disposable profile after their normal recovery assertions.
const assert=require('node:assert/strict');
const {journey,floodgate,memory}=require('../campaign/autoplay-linked.cjs');
const engine=require('../campaign/game-runtime.cjs');
function sample(){
  const area=floodgate(),found=Symbol('snapshot');
  let slot;
  try{
    journey(7,{area,ending:'spillway',retreat:true,detour:true,companion:true,observe(b){
      if(b.board?.walk){slot=structuredClone(b);throw found;}
    }});
  }catch(e){if(e!==found)throw e;}
  assert(slot.board.walk&&!slot.play.pending&&!slot.board.battle);
  return slot;
}
function run(Area,AreaPlay,V,Square,vault,mode,slot){
  const hash=b=>Area.hash(Area.canonical(b));
  const neighbors=()=>vault.data.slots.filter(s=>s.play.play!=='0'.repeat(24)).map(hash);
  const start=neighbors();
  if(mode==='write'){
    if(start.length!==vault.data.slots.length||slot.play.play!=='0'.repeat(24)||!slot.board.walk)throw Error('Wrong input');
    for(let j=0;j<512;j++){
      const cmd=AreaPlay.request(slot.area,slot.play,{verb:'consult',text:'We pause here.'});
      slot.play=AreaPlay.step(slot.area,slot.play,cmd);
      if(slot.play.pending)throw Error('Unexpected choice');
    }
    V.inspect(slot,true);
    // Keep the old play selected. No scene can auto-finish a background path.
    const old=vault.data;
    vault.commit({...old,slots:[...old.slots,slot]});
  }
  const b=vault.data.slots.at(-1);
  if(b.play.play!=='0'.repeat(24)||!b.board?.walk||b.play.revision<512)throw Error('Missing fixture');
  V.inspect(b,true);
  const next=Square.step(b.area.encounter.map,b.board,{kind:'finish',revision:b.board.revision});
  const after=V.advanceBoard(b,next);
  V.inspect(after,true);
  const base={neighbors:start,selected:vault.data.active,history:b.play.revision,walk:hash(b),finish:hash(after)};
  if(mode==='finish'){
    vault.commit({...vault.data,slots:[...vault.data.slots.slice(0,-1),after]});
    if(hash(neighbors())!==hash(start))throw Error('Unrelated save changed');
  }
  return base;
}
async function recover(Area,V,vault){
  const b=vault.data.slots.at(-1),key='synthetic test example';
  const encrypted=await V.backup(b,key);
  const restored=await V.restore(encrypted,key,[b.area]);
  if(Area.canonical(restored)!==Area.canonical(b))throw Error('Restore differs');
  let refused=0;
  const bad=JSON.parse(encrypted);
  bad.data=(bad.data[0]==='a'?'b':'a')+bad.data.slice(1);
  for(const args of [[encrypted,key,[]],[encrypted,'different fixture',[b.area]],
      [JSON.stringify(bad),key,[b.area]]]){
    try{await V.restore(...args)}catch{refused++}
  }
  if(refused!==3)throw Error('Invalid restore accepted');
  return {restored:Area.hash(Area.canonical(restored)),refused};
}
// The controller's per-RPC timeout is shorter than a slow WebView can take
// for multiple password derivations. Start exactly once. Poll only the
// ephemeral result object and release it even on timeout or disconnection.
async function once(rpc,expression){
  const ref=await rpc('Runtime.evaluate',{expression:
    '(()=>{const q={done:false};('+expression+').then(value=>Object.assign(q,{done:true,value}),()=>Object.assign(q,{done:true,failed:true}));return q})()',
    returnByValue:false,awaitPromise:false});
  assert(!ref.exceptionDetails&&ref.result.objectId);
  const objectId=ref.result.objectId;
  try{
    const until=Date.now()+45000;
    do{
      await new Promise(r=>setTimeout(r,300));
      const response=await rpc('Runtime.callFunctionOn',{objectId,returnByValue:true,
        functionDeclaration:'function(){return this.done?this:null}'});
      assert(!response.exceptionDetails);
      if(response.result.value?.done){
        assert(!response.result.value.failed);
        return response.result.value.value;
      }
    }while(Date.now()<until);
    throw Error('Detached recovery timed out.');
  }finally{await rpc('Runtime.releaseObject',{objectId})}
}
async function onFixture({read,rpc,stop,wait}){
  // Called by the guarded game fixture only. Fail on a new profile, a
  // different slot set, or an incomplete post-upgrade confirmation.
  const screen=await read('AreaUI.screen');
  assert(['read','board'].includes(screen));
  assert.equal(await read('!!window.AreaDisk && AreaUI.vault.data.slots.length===4 && AreaUI.vault.data.slots[0].play.pending===null && AreaUI.vault.data.slots[0].play.memory.some(m=>m.text==="I promise Tess to mend the orange sail.")'),true);
  const evaluate=(mode,b=null)=>read('('+run.toString()+')(Area,AreaPlay,AreaStore,Square,AreaUI.vault,'+JSON.stringify(mode)+','+JSON.stringify(b)+')');
  const before=await evaluate('write',sample());
  await stop();await wait('AreaUI.screen==='+JSON.stringify(screen));
  assert.deepEqual(await evaluate('read'),before);
  const result=await once(rpc,'('+recover.toString()+')(Area,AreaStore,AreaUI.vault)');
  assert.deepEqual(result,{restored:before.walk,refused:3});
  assert.deepEqual(await evaluate('finish'),before);
  await stop();await wait('AreaUI.screen==='+JSON.stringify(screen));
  const final=await read('AreaUI.vault.data.slots.map(s=>Area.hash(Area.canonical(s)))');
  assert.deepEqual(final,[...before.neighbors,before.finish]);
  console.log('PASS Android synthetic pending movement',before.history,'receipts, four unaffected slots, restored encrypted copy, three refused imports, two process stops, finish exactly once',before.walk,before.finish);
}
// The later owner profile has no vacant disk slot. A detached two-generation
// store lets that WebView run its own encryption and validation without a
// thirteenth save, fixture replacement or access to the device filesystem.
function detached(){
  const {Area,AreaPlay,AreaStore:V,Square}=engine;
  const db=memory(),vault=V.open(db);
  const expected=run(Area,AreaPlay,V,Square,vault,'write',sample());
  const generations=[db.read(0),db.read(1)];
  const expression='('+async function isolated(Area,AreaPlay,V,Square,run,recover,rows){
    const db={read:i=>rows[i],write(i,stamp,data){
      if(rows.some((s,j)=>s!==stamp[j]))return false;
      rows[i]=data;return true;
    }};
    const vault=V.open(db);
    const first=run(Area,AreaPlay,V,Square,vault,'read');
    const recovery=await recover(Area,V,vault);
    const again=run(Area,AreaPlay,V,Square,V.open(db),'finish');
    const saved=V.open(db).data.slots.at(-1);
    if(Area.canonical(first)!==Area.canonical(again)||Area.hash(Area.canonical(saved))!==first.finish)
      throw Error('Unexpected detached arrival');
    return {first,recovery};
  }.toString()+')(Area,AreaPlay,AreaStore,Square,'+run.toString()+','+recover.toString()+','+JSON.stringify(generations)+')';
  return {expression,expected:{first:expected,recovery:{restored:expected.walk,refused:3}}};
}
async function fullFixture({read,rpc}){
  // Called only after the owner's normal disposable-signer and AVD guards.
  const stamp='window.AreaDisk&&AreaUI.vault.data.slots.length===12&&Area.hash(Area.canonical(AreaUI.vault.data))';
  const before=await read(stamp);
  assert(typeof before==='string'&&/^[0-9a-f]{64}$/.test(before));
  const {expression,expected}=detached();
  assert.deepEqual(await once(rpc,expression),expected);
  assert.equal(await read(stamp),before);
  console.log('PASS Android WebView detached 515-receipt walk, encrypted restore, three denied imports, twelve installed slots unchanged',expected.first.walk,expected.first.finish);
}
module.exports={onFixture,run,recover,sample,fullFixture,detached};
if(require.main===module)(async()=>{
  const {Area,AreaPlay,AreaStore:V,Square}=engine,disk=memory();
  const vault=V.open(disk);
  vault.commit(V.add(vault.data,V.fresh(require('./area-lib.cjs').area)));
  const evaluate=(mode,v,b)=>run(Area,AreaPlay,V,Square,v,mode,b);
  const before=evaluate('write',vault,sample());
  const cold=V.open(disk);
  assert.deepEqual(evaluate('read',cold),before);
  assert.deepEqual(await recover(Area,V,cold),{restored:before.walk,refused:3});
  assert.deepEqual(evaluate('finish',cold),before);
  assert.deepEqual(V.open(disk).data.slots.map(s=>Area.hash(Area.canonical(s))),[...before.neighbors,before.finish]);
  console.log('PASS desktop synthetic walk at',before.history,'receipts. Pending and predicted finish',before.walk,before.finish);
  console.log('One neighboring slot, three refused imports and two cold reopens. Android verification separate.');
})().catch(e=>{console.error(e.stack);process.exitCode=1});
