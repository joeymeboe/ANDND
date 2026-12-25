'use strict';
const assert=require('node:assert/strict');
const R=require('../campaign/dm-spell-objects.cjs'),A=require('../campaign/spell-access.cjs');
const lib=require('./spell-source-join.cjs'),runtime=require('../campaign/game-runtime.cjs');
const {Characters:C,TarocchiDeck44:D,ExpandedClasses44:X}=runtime;
const {cold,seats}=require('./dm-spell-upper.cjs');
const traces=[];
for(const actor of seats){
 const policy={actor,cls:'wizard',level:1};
 const p=A.derive(lib,{...policy,mods:{int:3},learned:['identify']});
 const host={revision:11,policy,item:{owner:actor,instance:'test',identified:true,held:true,
   group:'item-spell-scroll',quantity:1,ref:lib.reference('fireball')}};
 const no=()=>assert.fail('unexpected draw');
 const q=R.scroll(lib,p,host),before=cold(host);
 assert.equal(q.checkDC,13);assert.equal(q.dc,15);assert.equal(q.attack,7);
 for(const value of [9,10]){
   const result=R.readScroll(lib,p,host,cold(q),n=>{assert.equal(n,20);return value});
   assert.equal(result.success,value===10);assert.equal(result.item.quantity,0);
   assert.throws(()=>R.readScroll(lib,p,{...host,item:result.item},q,no));
 }
 assert.deepEqual(host,before);assert.equal(p.pools['slot-1'].remaining,2);
 assert.throws(()=>R.readScroll(lib,p,{...host,revision:12},q,no));
 for(const patch of [{ref:lib.reference('cure-wounds')},{held:false},{quantity:0},{identified:false},
   {owner:actor==='ally'?'hero':'ally'},{ref:lib.reference('gift-of-alacrity')}]){
   assert.throws(()=>R.scroll(lib,p,{...host,item:{...host.item,...patch}}));
 }
 const basic={...host,item:{...host.item,ref:lib.reference('shield')}};
 assert(R.readScroll(lib,p,basic,R.scroll(lib,p,basic),no).success);
 const a=C.creator2.review(C.creator2.defaults('tarocchi'),actor).actor;
 const pp=X.profile(C.profile(a));
 for(let seed=1;seed<100;seed++){
   a.cards=D.step(D.create(seed,actor),pp,{kind:'draw',count:5}).state;
   if(D.view(a.cards,pp).hand.some(k=>D.slot(k,1)))break;
 }
 const hand=D.view(a.cards,pp).hand,paying=hand.find(k=>D.slot(k,1)),cheap=hand.find(k=>!D.slot(k,1));
 const offer=R.card(lib,runtime,a,3,'magic-missile',paying);
 const original=cold(a);
 assert.throws(()=>R.card(lib,runtime,a,3,'fireball',paying));
 assert.throws(()=>R.card(lib,runtime,a,3,'magic-missile',cheap));
 assert.throws(()=>R.playCard(lib,runtime,a,4,offer));
 const after=R.playCard(lib,runtime,a,3,cold(offer));
 assert(!D.view(after.cards,pp).hand.includes(paying));
 assert.throws(()=>R.playCard(lib,runtime,after,3,offer));
 const cantrip=R.card(lib,runtime,a,3,'light',cheap);
 assert.equal(cantrip.rank,0);assert.equal(offer.rank,1);
 assert.deepEqual(a,original);
 traces.push({actor,scroll:[q.rank,q.checkDC,q.attack,q.dc],rolls:[9,10],hand:[hand.length,D.view(after.cards,pp).hand.length]});
}
console.log(JSON.stringify(traces));
