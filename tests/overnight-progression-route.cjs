'use strict';
// Same pinned disposable script as production-house-earned43. Supply
// deterministic high rolled scores and the current release level picker.
// Every action and award still comes from the actual campaign reader.
const fs=require('node:fs'),path=require('node:path'),{createRequire}=require('node:module');
const {compileFunction}=require('node:vm'),{digest,check}=require('../campaign/rules-expansion/record.cjs');
const root=path.resolve(__dirname,'../private/campaigns/production-source/house');
function helper(name,pin){
 const file=path.join(root,name),stat=fs.lstatSync(file);
 check(fs.realpathSync(file)===file&&stat.uid===process.getuid()&&!(stat.mode&0o077)&&stat.isFile()&&stat.nlink===1);
 const text=fs.readFileSync(file);check(digest(text)===pin);
 return {file,text};
}
const {file,text}=helper('joined43.cjs','103ada331a7abfdb311c3bdb9e1cf46fb41f74d6cacc4d7c35f79884fda815fe');
const f=require(helper('checks43.cjs','a6997721d57a57bb4f87f9b7ee6f9291b05ae6c96a25ecd436c6cf09236e5372').file);
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
function route(mode,hero,ally,seed=3){
 const lead=K.adjust({...K.defaults(hero),ability:K.rollAbilities(()=>6),background:'Urchin'});
 const support={...K.defaults(ally),ability:K.rollAbilities(()=>6)};
 const draft=K.party(lead,K.adjust(support));
 C.house43.checkParty(draft);
 const base=createRequire(file),m={exports:{}};
 let party;
 const use={...f,player:()=>{
   party=f.player(seed,draft);
   party.advance=()=>{
     const a=party.d.member(party.s(),party.s().play.actor),level=a.level+1;
     const picks=C.house43.level(a,level).picks;
     party.send(party.find('advance'),{advance:{level,picks}});
   };
   return party;
 }};
 compileFunction(text.toString(),['module','require','__dirname','__filename'],{filename:file})(m,id=>id==='./checks43.cjs'?use:base(id),root,file);
 try{
   const result=m.exports.journey(mode);
   const {play}=result.after.state;
   check(play.partyBuild.cls===hero&&play.partyBuild.ally.cls===ally);
   const milestones=f.x.conditions.milestones;
   const awards=party.journal().ledger.events.filter(e=>Object.hasOwn(e,'level'));
   check(milestones.length===2&&play.awards.stage===milestones.length&&awards.length===8);
   for(const {proof,level} of milestones)for(const actor of ['hero','ally']){
     const pair=awards.filter(e=>e.target===actor&&e.cause===proof);
     check(pair.length===2&&pair[0].kind==='earn'&&pair[1].kind==='claim'&&
       pair[0].revision<pair[1].revision&&pair.every(e=>e.level===level&&
         e.audience.length===1&&e.audience[0]===actor));
   }
   return {...result,start:{play:play.play,seed,partyBuild:draft}};
 }catch(e){
   const n=party?.s()?.play;
   throw Error('Route held at '+n?.revision+
     ' helper line '+e.stack.match(/joined43.cjs:(\d+)/)?.[1]);
 }
}
module.exports={route};
