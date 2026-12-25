'use strict';
// Keep the prior counter and page constraints. No resurrected story or board writer.
const fs=require('node:fs'),assert=require('node:assert/strict'),os=require('node:os'),path=require('node:path');
const test=id=>require('../../../tests/production-'+id+'40.cjs');
const load=id=>require('../../../campaign/'+id+'.cjs');
const folder='private/architecture-audit/5.4/inventory/';
async function check(){
 test('dm-capacity').arithmetic();
 const raw=fs.readFileSync(folder+'finish.json','utf8'),cp=JSON.parse(raw).data.local;
 const {play,snapshot}=cp;
 const dm=load('dm-house43').open(),e=load('offline/sync/engine').bind(dm,load('offline/pack/read').generation);
 const before=JSON.stringify(cp);e.inspect(cp);assert.equal(before,JSON.stringify(cp));
 for(const alter of [v=>v.snapshot.state.play.clock++,v=>v.snapshot.state.play.history.pop(),v=>v.snapshot.state.play.seed++]){
  const v=structuredClone(cp);alter(v);
  const forged=e.wrap(play,v,v.prefs);
  assert.throws(()=>e.inspect(forged));
 }
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-pages-'));
 let session;
 try{
  // A paid effect binds the original revision. Submit the full pending
  // history, never relabel a completed checkpoint as revision zero.
  let value=raw;
  const generation=load('offline/pack/read').generation;
  const phone=load('offline/sync/phone').open({generation,dm,store:{read:()=>value,write(p,expected,next){assert(p===play&&expected===value);value=next}}});
  const host=load('offline/sync/desktop').open({directory:dir,generation,dm:load('dm-house43').open()});
  try{await phone.sync(play,async q=>host.handle(q),true);assert.equal(phone.status(play).state,'synced')}finally{host.close()}
  session=load('session-desktop40').openPlaytest(dir);
  const q={op:'resume',play,width:390},long=session.longResume(q);
  const {view,pages,bytes}=await test('session-capacity').receive(session,q,long);
  assert.deepEqual(session.handle(q),view);assert(!session.longResume(q));
  const r={rejected:3,history:snapshot.state.play.history.length,long,pages,bytes,counters:true};
  console.log(r);fs.writeFileSync(folder+'capacity.json',JSON.stringify(r));
 }finally{session?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
check().catch(e=>{console.error(e.name,e.stack.split('\n').filter(x=>x.includes(' at ')).slice(0,5));process.exitCode=1});
