'use strict';
// Synthetic conditions only, never serialize an injected condition to a save.
const A=require('assert/strict'),fs=require('fs'),{fixture}=require('../code/journey54.cjs');
const K=require('../../../campaign/game-runtime.cjs').Characters.house43.creator;
const B=require('../../../campaign/dm-house-battle43.cjs'),world=require('../../../campaign/shared-world/index.cjs').catalog(),out=[];
for(const cls of ['mystic','cleric']){
 const f=fixture({partyBuild:K.party(K.defaults(cls),K.defaults('fighter'))});
 f.train();f.reach('mine-den-patrol-charge');
 const s=structuredClone(f.state.play),p=world.profiles[s.fight.id],id=cls==='cleric'?'lesser-restoration':'restore-health';
 function offers(t){
   const choices=[];B.options(t,p,(_,cmd)=>{if((cmd.mode||cmd.action)===id)choices.push(cmd)});return choices;
 }
 A.equal(s.actor,'hero');A.deepEqual(offers(s),[]);
 Object.assign(s.fight.effects.ally,{poisoned:true,frozen:2});
 const list=offers(s);A.deepEqual([...new Set(list.map(x=>x.condition))].sort(),['paralyzed','poisoned']);
 for(const cmd of list){
   const t=structuredClone(s),rows=[],step=()=>B.advance(t,t.fight,p,cmd,rows);
   A.equal(cmd.key,'ally');step();
   A(t.fight.used);A.deepEqual(offers(t),[]);A.throws(step);
   const e=t.fight.effects.ally;A.equal(e.poisoned,cmd.condition!=='poisoned');A.equal(e.frozen,cmd.condition==='paralyzed'?0:2);
   const cost=x=>cls==='cleric'?x.sheets.hero.slots[cmd.slot-1]:x.sheets.hero.resources.psi;
   A.equal(cost(s)-cost(t),cls==='cleric'?1:3);
   out.push({id,cmd,before:cost(s),after:cost(t),poisoned:e.poisoned,frozen:e.frozen});
 }
}
fs.writeFileSync('private/architecture-audit/5.4/ui/injuries.json',JSON.stringify({syntheticConditions:true,out},null,1));console.log(out.length);
