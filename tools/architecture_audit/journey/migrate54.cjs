'use strict';
const assert=require('node:assert/strict');
const api=require('../../../campaign/offline/release/migrate-house.cjs');
const raw=require('./fixture53.cjs').prior(),cp=JSON.parse(raw).data.local;
const dm=require('../../../campaign/dm-house43.cjs').open();
const record={revision:cp.revision,snapshot:cp.snapshot};
assert.deepEqual(api.verified(record,dm),record);
for(const bad of [obj=>obj.snapshot.adapter='a'.repeat(64),obj=>obj.snapshot.state.play.seed++,obj=>obj.snapshot.draft.creator++,obj=>obj.snapshot.effects.revision++]) {
 const copy=structuredClone(record);bad(copy);assert.throws(()=>api.verified(copy,dm));
}
api.rehearse(dir=>{
 const j=require('../../../campaign/session-journal40.cjs').open(dir);
 const prefs=require('../../../campaign/session-rule-preferences.cjs').open(dir);
 const side=require('../../../campaign/offline/sync/sqlite.cjs').open(dir);
 try{
  j.create(cp.play,cp.snapshot);prefs.ensure(cp.play,cp.snapshot.initialRules??require('../../../game/optional-rules.js').defaults());
  side.write(cp.play,null,raw);
 }finally{j.close();prefs.close();side.close()}
}).then(({slot,...result})=>console.log(JSON.stringify({...result,corruptionsRefused:4}))).catch(e=>{
 console.error(e.stage||e.name,e.stack.split('\n').slice(1,6));process.exitCode=1;
});
