'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const ui=fs.readFileSync(require.resolve('../game/session-ui.js'),'utf8');
const show=Function(ui.slice(ui.indexOf(' function focusChoice('),ui.indexOf(' function carryNote('))+'\nreturn focusChoice;')();
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
const E=require('../campaign/dm-house-events43.cjs'),P=require('../campaign/session-powers43.cjs');
const Q=require('../campaign/dm-house-subjects43.cjs');
const ward='protection-from-evil-and-good';
const power=P.create(E,{targets:()=>[],adjacent:()=>false,
 wardSources:()=>Q.wardSources({category:'Undead',manifestations:[0]})});
for(const actor of ['hero','ally']){
 const d=K.defaults('cleric'),other=K.defaults('fighter');
 d.name='Red';other.name='Blue';
 Object.assign(d.picks,K.rollFunds('cleric',()=>4),{'gear-mode':['funds'],'gear-buy-1':['holy-water']});
 d.picks['class-prepared']=[...new Set([ward,...d.picks['class-prepared']])].slice(0,d.picks['class-prepared'].length);
 const party=[K.adjust(d),K.adjust(other)];
 if(actor==='ally')party.reverse();
 const s=E.start({inventory:{entry:'lab'}},{seed:11,play:'c'.repeat(32),partyBuild:K.party(...party)});
 s.actor=actor;
 for(const [i,k] of ['hero','ally'].entries())s.members[k].position=[1,0,i];
 s.senses=[{caster:actor,id:'detect-magic',until:600}];
 const before=structuredClone(s),list=[];
 power.options(s,(op,key,label,verb)=>{if(key.id===ward)list.push({op,key,label,verb})});
 assert.equal(list.length,1);
 const confirm={label:'Confirm · '+list[0].label};
 const v={sheet:{creator:2,effects:P.describe(s,actor)}};
 const p=show(v,{confirm});
 assert.equal(p.cancel,'Keep Detect Magic');
 assert.equal(p.confirm,'Replace Detect Magic · Cast '+list[0].label.replace(' · Ends concentration',''));
 assert.match(p.confirm,/Slot 1 · 1 holy water · 6s/);
 assert.equal(show({...v,encounter:{}},{confirm}),undefined);
 assert.deepEqual(before,s);
}
console.log('PASS both ward seats preserve focus, slot, material and time until confirmed');
