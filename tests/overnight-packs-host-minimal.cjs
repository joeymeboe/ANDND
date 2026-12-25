// Isolated compatibility check without a base library or ordinary cantrips.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {fixture}=require('./overnight-packs-host-fixture.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pack-minimal-'));
const f=fixture(dir);
try{
 const {config,handle,set,ids}=f;
 delete config.base;
 const original=config.host;
 config.host=actor=>{
   const {cantrips,...host}=original(actor);
   return host;
 };
 const op='content-play',play='4'.repeat(32);
 f.acknowledge();
 let result=handle({op,task:'new',set,play,draft:{actor:'hero',spell:ids.spell}});
 assert.equal(result.state,'ok');
 function tap(label){
   const {actions,stamp,revision}=result.view;
   const choice=actions.find(a=>a.label.startsWith(label))?.id;
   assert(choice,label);
   result=handle({op,task:'choose',play,choice,stamp,operation:String(revision+1).padStart(32,'0')});
   assert.equal(result.state,'ok',label);
 }
 tap('Switch character');
 const slots=result.view.sheet.slots[0];
 assert(!result.view.actions.some(a=>a.label.includes('Cantrip')));
 tap('Ember Spiral');
 tap('Confirm');
 assert.equal(result.view.sheet.slots[0],slots-1);
 assert.equal(result.view.message,'Spell attack hit.');
 f.reopen();assert.deepEqual(handle({op,task:'resume',play}),result);
 console.log('PASS minimal host, no base or cantrips, one confirmed spell, hit, one slot spent, identical cold resume.');
}finally{f.close();fs.rmSync(dir,{recursive:true,force:true})}
