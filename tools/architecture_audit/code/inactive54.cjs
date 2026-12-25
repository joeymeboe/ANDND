'use strict';
// Real learned grants, stamped phone commands and a disposable desktop mirror.
// All historical inputs used here are structural source metadata only.
const A=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {fixture}=require('./journey54.cjs'),load=id=>require('../../../campaign/'+id+'.cjs');
const C=load('game-runtime').Characters,K=C.house43.creator;
const {generation}=load('offline/pack/read');
const held=Object.keys(require('../../../private/architecture-audit/5.4/code/spell-reach.json').classification);
const policy=load('dm-house-sources43').subjects();
A(policy.hand.length && policy.personal && load('dm-house-subjects43').wardSources(policy).length);
const out='private/architecture-audit/5.4/code/',results=[];
async function test(a,b){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-cast-'));
 let session,host;
 try{
 const f=fixture({partyBuild:K.party(K.defaults(a),K.defaults(b))});f.train();
 const {play,seed,partyBuild:draft}=f.input;
 const dm=f.dm,e=load('offline/sync/engine').bind(dm,generation);
 let raw=null,n=0;
 const phone=load('offline/sync/phone').open({generation,dm,store:{read:()=>raw,write(p,expected,next){A(p===play&&expected===raw);raw=next}}});
 const apply=cmd=>phone.commit({play,width:390,operation:(++n).toString(16).padStart(32,'0'),...cmd});
 let cp=apply({op:'new',campaign:'mine',seed,draft});
 for(const [i,choice]of f.commands.entries()){
  const {advance}=f.state.play.history[i];
  cp=apply({op:'choose',choice,stamp:e.inspect(cp).stamp,routine:0,...advance?{advance}:{}});
 }
 A.equal(cp.snapshot.head,dm.head(f.state));
 host=load('offline/sync/desktop').open({directory:dir,generation,dm:load('dm-house43').open()});
 await phone.sync(play,async q=>host.handle(q),true);
 A.equal(phone.status(play).state,'synced');host.close();host=null;
 session=load('session-desktop40').openPlaytest(dir);
 for(const width of [320,390]){
  const v=session.handle({op:'resume',play,width},true,2,load('reply-limits').zeroTier);
  for(const seat of ['hero','ally']){
   const h=seat===v.actor?v.sheet:v.companion?.sheet;
   if(!h)continue;
   const grants=[...h.prepared,...h.cantrips,...h.rituals.map(k=>'ritual-'+k)].map(s=>s.replaceAll(' ','-').toLowerCase());
   const found=v.unavailable.filter(r=>r.actor===seat&&r.reason.includes('not implemented in this version'));
   for(const id of grants.filter(id=>held.includes(id)))A(found.some(r=>r.id===id),id);
   for(const r of found){A(held.includes(r.id)&&grants.includes(r.id));results.push({seat,width,id:r.id,head:cp.snapshot.head})}
   if(width===390)console.log(seat,f.state.play.sheets[seat].cls,grants.filter(id=>held.includes(id)));
  }
 }
 }finally{session?.close();host?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
(async()=>{
 A.equal(held.length,10);
 for(const id of held)A(C.house43.inactiveSpell(id.replace(/^ritual-/,''),id.startsWith('ritual-')));
 A(!C.house43.inactiveSpell('detect-magic',true));A(!C.house43.inactiveSpell('fireball'));
 await test('cleric','paladin');await test('druid','barbarian');
 const missing=held.filter(id=>!results.some(r=>r.id===id));
 console.log('missing',missing);
 fs.writeFileSync(out+'inactive.json',JSON.stringify({held,results,missing},null,1)+'\n');
 A.equal(missing.length,0);
})().catch(e=>{console.error(e.stack);process.exitCode=1});
