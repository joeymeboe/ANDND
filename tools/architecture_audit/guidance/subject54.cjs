'use strict';
const A=require('assert/strict'),fs=require('fs'),K=require('../../../campaign/game-runtime.cjs').Characters.house43.creator;
const dm=require('../../../campaign/dm-house43.cjs').open(),d=K.defaults('cleric'),w=K.defaults('wizard');
const ward='protection-from-evil-and-good',detect='detect-poison-and-disease';
Object.assign(d.picks,K.rollFunds('cleric',()=>4),{'gear-mode':['funds'],'gear-buy-1':['holy-water'],'gear-buy-2':['amulet']});
d.picks['class-prepared'].splice(0,2,detect,ward);
w.picks['class-cantrips'][0]='mage-hand';
const partyBuild=K.party(K.adjust(d),K.adjust(w));
let state=dm.start({play:'d'.repeat(32),seed:7,partyBuild});
const offers=()=>dm.scene(state).actions;
function choose(fn){
 const c=offers().find(fn);A(c);
 const input={id:c.id,head:dm.head(state)};
 state=dm.choose(state,input);A.throws(()=>dm.choose(state,input));
 if(state.play.pending)choose(a=>a.op==='confirm');
}
choose(a=>a.op==='follow');choose(a=>a.op==='go');
const out=[];
for(const id of [detect,ward]){
 const before=state.play,head=dm.head(state),c=offers().find(a=>a.target?.id===id&&a.target.method==='slot');A(c);
 choose(a=>a.id===c.id);const after=state.play,result=dm.head(state);
 A.equal(before.sheets.hero.slots[0]-after.sheets.hero.slots[0],1);
 A.equal(before.members.hero.equipment['holy-water']-after.members.hero.equipment['holy-water'],Number(id===ward));
 A(after.senses.some(x=>x.id===id&&x.caster==='hero'));
 A.equal(after.clock-before.clock,6);
 state=dm.restore(JSON.parse(JSON.stringify(state)),result);dm.verifiedEffects(state);A.equal(result,dm.head(state));
 out.push({id,head,result,cost:1,clock:6,water:Number(id===ward),choice:c.id});
}
fs.writeFileSync('private/architecture-audit/5.4/ui/subjects.json',JSON.stringify(out,null,1));console.log(out.length);
