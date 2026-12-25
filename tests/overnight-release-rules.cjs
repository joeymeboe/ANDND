'use strict';
// Run on a frozen preview against an isolated database. A real DM snapshot
// must retain its issuing identity when the player changes the rules.
const a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const frozen=require('../campaign/mapmaking/v2/release/manage.cjs').release(process.argv[2]);
const get=name=>require(path.join(frozen,'campaign',name+'.cjs'));
const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-rule-check-'));
const play='c'.repeat(32),K=get('game-runtime').Characters.house43.creator,e=get('dm-reasoning/evidence');
let db;
try{
 const draft=K.party({...K.defaults('mystic'),name:'Robin'},{...K.defaults('wizard'),name:'Tess'});
 const open=()=>get('session-desktop40').openPlaytest(path.join(root,'journal'));
 const send=q=>db.handle({play,width:320,...q});
 db=open();
 const v=send({op:'new',draft});
 a.equal(v.ruleEffects,1);a.equal(v.sheet.carry.mode,'standard');
 function check(v){
   const snapshot=db.dmSnapshot(play,true);
   a.equal(snapshot.scope.stamp,v.stamp);
   a(e.select(snapshot,'What can I see?'));
   a.equal(e.select({...snapshot},'What can I see?'),null);
   return snapshot;
 }
 const before=check(v);
 const values={...v.rulePreferences.values,carry:'increased',fastRun:true,quickRitual:true,extendedBuffs:true};
 const updated=send({op:'rules',revision:v.rulePreferences.revision,values,stamp:v.stamp,operation:'1'.repeat(32)});
 a.notEqual(v.stamp,updated.stamp);a.notEqual(before,check(updated));
 a.equal(updated.sheet.carry.mode,'increased');
 db.close();db=open();
 const current=send({op:'resume'});
 a.equal(current.stamp,updated.stamp);check(current);
 a.deepEqual(current.rulePreferences.values,values);
 console.log('PASS frozen Mystic starter, rules commit, original and renewed DM scope, copy refusal and cold recovery.');
}finally{db?.close();fs.rmSync(root,{recursive:true,force:true})}
