'use strict';
// A dropped response cannot deliver a second message or reroll a private d100.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),{test}=require('node:test');
const {createHash}=require('node:crypto');
const {setup,view}=require('../spell-world/knowledge.cjs');
const {scene,library}=require('./pilot.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {dialogue}=require('../../campaign/spell-engine/dialogue.cjs');
const {open}=require('../../campaign/session-journal40.cjs');
const {bind}=require('../../campaign/spell-journal.cjs');
const sending=require('../../campaign/spell-levels/3/sending.cjs');
const rules=createHash('sha256').update(library.edition);
for(const name of ['spell-decision','spell-replay','spell-engine/dialogue','spell-rulings/completion',
  'spell-levels/3/sending','spell-journal'])
  rules.update(fs.readFileSync(require.resolve('../../campaign/'+name+'.cjs')));
const version=rules.digest('hex'),play='6'.repeat(32),operation='7'.repeat(32);
for(const actor of ['hero','ally'])test(actor+' · planar failure and delivery replay without a second roll',()=>{
  const {s:initial,other}=setup(actor);
  const id=sending.id,mods={wis:3},text='Please wait here.';
  initial.casters[actor]={...derive(library,{actor,cls:'cleric',level:5,mods,learned:[id],prepared:[id]}),
    components:initial.casters[actor].components};
  initial.units[actor].familiar=[other];
  const contact={authorized:true,crossPlane:true,messages:{first:text}};
  const lookup=s=>({offer:{actor,spell:id,rank:3,stamp:s.sceneStamp,revision:s.revision,subjects:[other],
    option:'first',authority:{contacts:{[actor]:{[other]:contact}}}}});
  const handlers=[dialogue(sending,lookup)];
  const engine=create(library,scene,handlers);
  const choice={schema:1,actor,id,targets:[other],decision:'offer',provider:'class',mode:'slot',rank:3,
    revision:initial.revision,trigger:null};
  const command={kind:'confirm',choice,quote:engine.quote(initial,choice),replace:null};
  assert(!JSON.stringify(command).includes(text));
  const prior=structuredClone(initial);
  let sender;
  for(const roll of [5,6]){
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spell-planar-'));
    let store;
    const reopen=()=>{
      store?.close();store=open(dir);
      return bind({store,library,initial,handlers,play,rules:version,sceneFor:scene});
    };
    try{
      const writer=reopen();writer.start();
      let draws=0;
      const saved=writer.submit(0,operation,command,(n,i)=>{
        assert.deepEqual([n,i],[100,0]);draws++;return roll;
      });
      const resumed=reopen();
      assert.deepEqual(resumed.resume(),saved);
      assert.deepEqual(resumed.submit(0,operation,command,()=>assert.fail('second roll')),saved);
      assert.equal(draws,1);
      assert.deepEqual(saved.state.last.rolls,[{sides:100,value:roll}]);
      assert.equal(saved.state.casters[actor].pools['slot-3'].remaining,1);
      assert.deepEqual(view(saved.state,other).memories,roll===5?[]:[text]);
      assert.equal(!!saved.state.last.continuation,roll===6);
      sender??=view(saved.state,actor);
      assert.deepEqual(view(saved.state,actor),sender);
      assert.deepEqual(initial,prior);
    }finally{store?.close();fs.rmSync(dir,{recursive:true,force:true})}
  }
});
