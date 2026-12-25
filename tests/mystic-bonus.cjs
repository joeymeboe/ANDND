'use strict';
const assert=require('node:assert/strict'),C=require('../campaign/game-runtime.cjs').Characters;
const K=C.house43.creator,d=K.defaults('mystic'),dm=require('../campaign/dm-house43.cjs').open();
for(const order of ['exorcist','faceless','clairvoyant']){
 const picks={...d.picks,'mystic-order':[order],'mystic-disciplines':['exp-mastery-of-time']};
 const options=K.options(K.adjust({...d,picks})).fields.find(f=>f.id==='mystic-bonus').options;
 assert(options['exp-soul-reaper']&&!options['exp-mastery-of-time']);
 for(const id of Object.keys(options)){
   const a=K.adjust({...d,picks:{...picks,'mystic-bonus':[id]}});
   const s=dm.start({play:'a'.repeat(32),seed:1,partyBuild:K.party(a,K.defaults('fighter'))});
   const learned=C.profile(s.play.sheets.hero).mystic.learning.disciplines;
   assert(learned.includes(id)&&learned.includes('exp-mastery-of-time'));
 }
 console.log(order,Object.keys(options).length);
}
