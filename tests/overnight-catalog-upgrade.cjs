'use strict';
// A class with a derived full list must keep its original history on a
// catalog upgrade. Use two disposable saves and the actual session routing.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {release}=require('../campaign/mapmaking/v2/release/manage.cjs');
const [before,after]=process.argv.slice(2,4).map(release),spell=process.argv[4]||'ice-knife';
assert(before&&after&&before!==after);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-upgrade-'));
const dir=path.join(tmp,'profiles');
const from=(r,name)=>require(path.join(r,'campaign',name+'.cjs'));
function play(r,id,draft){
 const db=from(r,'session-desktop40').openPlaytest(dir);
 try{
  const req={play:id,width:320,orbit:1,floor:1,...(draft?{op:'new',draft}:{op:'resume'})};
  const {view}=JSON.parse(from(r,'session-zero44').playReply(db,'e'.repeat(32),req));
  assert(view&&view.stamp);
  return {sheet:view.sheet,stamp:view.stamp,actions:view.actions.map(x=>x.id)};
 }finally{db.close()}
}
function party(r,expanded){
 const known=spell==='chaos-bolt';
 const K=from(r,'game-runtime').Characters.house43.creator,d=K.defaults(known?'sorcerer':'druid');
 if(expanded){
   d.picks[known?'class-known':'class-prepared'][0]=spell;
   if(known)d.picks['class-cantrips'][0]='lightning-lure';
 }
 const created=K.adjust(d),sheet=K.actor(created,'hero');
 if(known)assert.equal(sheet.cantrips.includes('lightning-lure'),expanded);
 assert.equal(sheet.learned.includes(spell),expanded);
 assert.equal(sheet.prepared.includes(spell),expanded);
 return K.party({...created,name:'Juniper'},{...K.defaults('fighter'),name:'Rowan'});
}
try{
 const a='8'.repeat(32),b='7'.repeat(32);
 const prior=play(before,a,party(before,false));
 assert.deepEqual(play(after,a),prior);
 const current=play(after,b,party(after,true));
 assert.deepEqual(play(after,b),current);
 assert.deepEqual(play(before,a),prior);
 const journal=from(after,'session-journal40').open(dir);
 try{for(const [id,source] of [[a,before],[b,after]])
    assert.equal(journal.read(id).snapshot.adapter,from(source,'dm-house43').open().revision);
 }finally{journal.close()}
 console.log('PASS',spell,'unchanged identity after upgrade and rollback, fresh spells and independent saves.');
}finally{fs.rmSync(tmp,{force:true,recursive:true})}
