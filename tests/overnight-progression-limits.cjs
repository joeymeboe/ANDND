// Capacity is a separate test. It must not produce a third ending or grant.
'use strict';
const {Characters:C,Area}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const {isDeepStrictEqual:equal}=require('node:util');
const House=require('../campaign/dm-house43.cjs');
function check(ok){if(!ok)throw Error('Capacity comparison failed')}
function run(){
 const dm=House.open(),partyBuild=K.party(K.defaults('pugilist'),K.defaults('tarocchi'));
 const max=Area.maxHistory;
 function pick(s,verb){
   const {head,actions}=dm.view(s);
   return dm.choose(s,{head,id:actions.find(x=>x.verb===verb).id});
 }
 let s=dm.start({partyBuild,play:'7'.repeat(32),seed:7});
 for(let i=0;i<max-2;i++)s=pick(s,'switch');
 const pending=pick(s,'talk'),accepted=pick(pending,'confirm'),cancelled=pick(pending,'cancel');
 check(dm.view(pending).pending&&accepted.play.revision===max&&cancelled.play.revision===max);
 check(equal(s.play.members,cancelled.play.members)&&!equal(s.play.members,accepted.play.members));
 for(const t of [pick(s,'switch'),accepted,cancelled]){
   const v=dm.view(t);
   check(v.paused&&!v.outcome&&!v.pending&&!v.actions.length&&!t.play.awards.stage&&dm.observe(t).paused);
   let refused=false;
   try{dm.choose(t,{head:v.head,id:dm.view(pending).actions[0].id})}catch{refused=true}
   check(refused);
 }
 const fresh=House.open(),copy=fresh.restore(structuredClone(accepted),dm.head(accepted));
 check(equal(fresh.view(copy),dm.view(accepted)));
 return {reader:dm.revision,capacity:max,pauses:3,staleRefusals:3,cold:1};
}
try{console.log(JSON.stringify(run()))}catch{console.error('Capacity comparison held');process.exitCode=1}
