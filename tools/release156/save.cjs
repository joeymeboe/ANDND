// Synthetic offline journals only. Run from checkout root in diagnostic mode.
'use strict';
process.umask(0o077);
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const load=p=>require(path.resolve(p)),sync=p=>load('campaign/offline/sync/'+p+'.cjs');
const {hash,encode,slice}=sync('common'),{fixture,play}=load('tools/architecture_audit/code/journey53.cjs');
const {generation,journalGeneration}=load('campaign/offline/pack/read.cjs');
const h=load('game/build.cjs').assemble(),w=load('campaign/offline/build-worker.cjs').build();
const pinned=load('private/architecture-audit/5.4/inventory/pending/candidate.json').artifacts;
A.equal(hash(h.replace('ANDND · 0.156','ANDND · 0.155')),pinned['ANDND-Play.html']);
A.equal(hash(w),pinned['house-worker.js']);
const result={html:hash(h),worker:hash(w),generation,journalGeneration};
const dm=load('campaign/dm-house43.cjs').open();
const dir='private/release156/save/',directory=fs.mkdtempSync(path.resolve(dir,'synthetic-'));
async function run(){
 let raw;
 dm.withPriorContent(old=>{
   const f=fixture(old,true);
   for(const k of ['follow','go','street','withdraw'])f.choose(a=>a.op===k||a.destination===k);
   raw=f.raw;
 });
 const store={read:()=>raw,write:(p,x,y)=>{A(x===raw);raw=y}};
 const desk=sync('desktop').open({directory,dm,generation});
 try{
 const phone=sync('phone').open({store,dm,generation});
 A.equal((await phone.sync(play,q=>desk.handle(q))).state,'synced');
 const prior=raw,base=JSON.parse(raw).data;
 A.equal(base.queue.length,0);A.equal(base.local.generation,journalGeneration);
 const text=encode({v:1,play,records:[raw,raw,null,null]});
 let response;
 for(let offset=0;offset<text.length;offset+=40960)response=desk.handle({op:'sync',v:2,generation:journalGeneration,reader:dm.revision,rules:dm.rules,kind:'rescue',play,page:40960,codec:'json',...slice(text,offset)});
 A.equal(response.state,'rescued');
 const f=fixture(dm,prior),s=f.state.play;
 A(s.withdrawn&&s.grouped&&s.following);
 const log=dm.gameLog(f.state),gear=()=>['hero','ally'].map(k=>dm.carried(f.state,k)),beforeGear=gear();A(log.length);result.labels=[];
 for(const k of ['resume','porch','street','porch','street']){
   const a=f.offers().find(a=>a.op===k||a.destination===k);
   result.labels.push(a.label);
   f.choose(x=>x.id===a.id);f.resume();
   const n=f.state.play;
   A(n.grouped&&n.following);
   A.deepEqual(s.sheets,n.sheets);A.deepEqual(s.owners,n.owners);A.deepEqual(s.counts,n.counts);
   A.deepEqual(s.history,n.history.slice(0,s.history.length));
   for(const member of Object.values(n.members))A.equal(member.place,k==='street'?'village-1':k==='resume'?'street':'porch');
 }
 raw=f.raw;result.before=hash(prior);result.after=hash(raw);
 A.deepEqual(dm.gameLog(f.state).slice(0,log.length),log);A.deepEqual(gear(),beforeGear);result.priorLogGroups=log.length;result.queued=JSON.parse(raw).data.queue.length;
 const mismatch=sync('phone').open({store,dm,generation:'f'.repeat(64)});
 A.equal((await mismatch.sync(play,()=>A.fail())).state,'incompatible');A.equal(raw,f.raw);
 A.equal((await phone.sync(play,q=>desk.handle(q))).state,'synced');
 desk.close();
 const backup=directory+'-recovery';
 require('node:child_process').execFileSync('python3',['-B','-c',`import runpy,sys,pathlib
r=runpy.run_path('campaign/offline/release/rescue.py')
r['capture'].__globals__['SOURCE']=pathlib.Path(sys.argv[1])
r['capture'](pathlib.Path(sys.argv[2]))`,directory,backup]);
 const db=new (require('node:sqlite').DatabaseSync)(backup+'/snapshots.sqlite3',{readOnly:true});
 const row=db.prepare('SELECT * FROM rescues').get();db.close();
 const records=sync('snapshots').unpack(row.body,row.codec).records;
 for(const copy of records.slice(0,2)){A(copy===prior);fixture(dm,copy).resume()}
 result.verifiedCopies=2;
 const restored=sync('desktop').open({directory:backup,dm,generation});
 try{A.equal(restored.handle(phone.request(play)).state,'current')}finally{restored.close()}
 const five=load('tools/architecture_audit/code/journey54.cjs').fixture();five.train();
 const sheets=five.state.play.sheets;five.resume();A.deepEqual(five.state.play.sheets,sheets);
 result.sharedTraining=Object.values(sheets).map(a=>[a.cls,a.level]);A.deepEqual(result.sharedTraining,[['mystic',5],['pugilist',5]]);
 fs.writeFileSync(dir+'proof.json',JSON.stringify(result,null,2)+'\n');console.log(result)
 }catch(e){try{desk.close()}catch{}throw e}
}
run().catch(e=>{console.error(e.message.slice(0,160),e.stack.split('\n').filter(l=>l.includes(' at ')).slice(0,5));process.exitCode=1});
