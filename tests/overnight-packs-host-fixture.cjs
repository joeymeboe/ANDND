'use strict';
// Only a new empty temporary directory. Never open campaign files.
const fs=require('node:fs'),path=require('node:path');
const {setup}=require('./overnight-packs-play.cjs');
const host=require('../campaign/content-packs/host.cjs');
const transfer=require('../campaign/content-packs/transfer.cjs');
function fixture(dir){
 if(fs.readdirSync(dir).length)throw Error('Empty test directory required');
 const peer='b'.repeat(64),hero=setup(715),ally=setup(715,'ally');
 const {bundle,policy}=hero.fixture;
 const desk=transfer.open(path.join(dir,'desk')),approved=desk.approve(bundle,policy);
 const config={campaign:'pilot',enabled:policy.allowed,rules:'7'.repeat(64),
  host:actor=>actor==='hero'?hero.host:ally.host,base:{library:require('./spell-source-join.cjs'),
    handlers:[require('../campaign/spell-levels/0/fire-bolt.cjs')]}};
 const settings={desk,config:()=>config,draw:n=>n===20?15:3};
 let api=host.open(dir,settings);
 function handle(q,who=peer){
   return q.op==='content-play'?api.handle(who,q):desk.handle(who,q);
 }
 return {peer,desk,approved,config,ids:hero.ids,set:approved.digest,handle,
  acknowledge:()=>handle({op:'content-receipt',set:approved.digest,indexDigest:approved.indexDigest}),
  reopen(){api.close();api=host.open(dir,settings)},close(){api.close();desk.close()}};
}
module.exports={fixture};
