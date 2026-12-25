'use strict';
// A disposable reader 10 journal. Confirm a normal slot cast and a quick ritual
// under the same pinned policy, then turn the setting off and cold restore.
process.env.ANDND_MYSTIC10='1';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const house=require('../campaign/dm-house43.cjs'),desktop=require('../campaign/session-desktop40.cjs');
const journal=require('../campaign/session-journal40.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-buffs-')),play='f'.repeat(32);
let db,store,v,n=0;
function open(){db=desktop.openCampaigns(dir,house.open(),C.house43);store=journal.open(dir)}
function close(){store?.close();db?.close()}
const send=q=>db.handle({play,width:320,...q});
const operation=()=>(++n).toString(16).padStart(32,'0');
const read=()=>store.read(play).snapshot.state.play;
const choose=a=>v=send({op:'choose',choice:a.id,operation:operation(),stamp:v.stamp});
const cast=re=>{choose(v.actions.find(a=>re.test(a.label)));choose(v.actions.find(a=>a.verb==='confirm'))};
try{
 open();
 const wizard=K.defaults('wizard');
 wizard.picks['class-prepared']=['longstrider','shield','feather-fall','detect-magic'];
 wizard.picks['class-book']=[...wizard.picks['class-prepared'],'magic-missile','charm-person'];
 v=send({op:'new',draft:K.party(K.adjust(wizard),K.defaults('fighter')),
   optionalRules:{v:1,values:{quickRitual:true,extendedBuffs:true}}});
 const ritual=/^Detect Magic.*Ritual/;
 for(let i=0;i<3&&!v.actions.some(a=>ritual.test(a.label));i++)cast(/^Go /);
 const before=read();
 cast(/^Longstrider/);cast(ritual);
 const after=read();
 assert.equal(after.clock,before.clock+12);
 assert.equal(after.sheets.hero.slots[0],before.sheets.hero.slots[0]-1);
 assert.equal(after.buffs[0].left,600);
 assert.equal(after.senses[0].until-after.clock,600);
 assert.equal(after.senses[0].waiting,1);assert.equal(after.buffs[0].waiting,1);
 assert(!Object.hasOwn(after,'extendedBuffs'));assert.equal(after.history.at(-1).extendedBuffs,1);
 assert.equal(v.sheet.effects.filter(label=>label.includes('until combat or rest')).length,2);
 send({op:'rules',stamp:v.stamp,operation:operation(),revision:v.rulePreferences.revision,values:{}});
 close();open();v=send({op:'resume'});
 assert.deepEqual(read(),after);
 assert.equal(v.sheet.effects.filter(label=>label.includes('until combat or rest')).length,2);
 console.log('Reader 10 confirmed slot and quick ritual, duration, toggle and cold replay passed.');
}finally{close();fs.rmSync(dir,{recursive:true,force:true})}
