'use strict';
// N155. Use actual field offers with both seat orders and fixed public cells.
const fs=require('node:fs'),assert=require('node:assert/strict');
const ui=fs.readFileSync(require.resolve('../game/session-ui.js'),'utf8');
const show=Function(ui.slice(ui.indexOf(' function focusChoice('),ui.indexOf(' function carryNote('))+'\nreturn focusChoice;')();
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const E=require('../campaign/dm-house-events43.cjs'),P=require('../campaign/session-powers43.cjs');
const {sensory}=require('../campaign/dm-house-subjects43.cjs');
const pos=n=>[1,0,n],cells=[0,1].map(i=>({at:pos(i),neighbors:[pos(1-i)]}));
const geo={floors:{lab:{fit:{feet:5}}},places:{lab:{status:'measured',floor:'lab',barriers:[],cells}}};
const power=P.create(E,{targets:()=>[],adjacent:(s,k,t)=>sensory(geo,s,k,s.members[t].position),
 sensory:(...a)=>sensory(geo,...a)});
const hear='comprehend-languages',image='silent-image';
for(const actor of ['hero','ally']){
 const a=K.defaults('wizard'),b=K.defaults('fighter');
 a.name='Red';b.name='Blue';b.picks['origin-language']=['Orc'];
 for(const field of ['class-book','class-prepared'])a.picks[field].splice(0,2,image,hear);
 const party=[K.adjust(a),K.adjust(b)];
 if(actor==='ally')party.reverse();
 const s=E.start({inventory:{entry:'lab'}},{seed:11,play:'e'.repeat(32),partyBuild:K.party(...party)});
 s.actor=actor;
 for(const [i,k] of ['hero','ally'].entries()){
   s.members[k].position=pos(i);
   s.members[k].light=k===actor?null:{kind:'torch',until:7200};
 }
 s.senses=[{caster:actor,id:'detect-magic',until:600}];
 for(const fast of [0,1]){
   s.quickRitual=fast;
   const old=structuredClone(s),list=[];
   power.options(s,(op,key,label,verb)=>{if([hear,image].includes(key.id))list.push({op,key,label,verb})});
   assert.equal(list.length,3);
   const sheet={creator:2,effects:P.describe(s,actor)};
   for(const {key,label} of list){
     const confirm={label:'Confirm · '+label};
     const prompt=show({sheet},{confirm});
     if(key.id===image||key.method==='ritual'&&!fast){
       assert.equal(prompt?.cancel,'Keep Detect Magic',label);
       assert.equal(prompt.confirm,'Replace Detect Magic · Cast '+label.replace(' · Ends concentration',''));
       assert(!show({sheet,encounter:{}},{confirm}));
     }else assert(!prompt);
   }
   assert.deepEqual(s,old);
 }
}
console.log('PASS room replacement labels and prices for 12 choices, both seats and both ritual rules');
