// Desktop-only migration for detached Bell Lane saves. No network, localStorage,
// keyring or Android access. Input is data, never additional game source.
// request.json = {save:{campaign,token},target,library:[oldPack,newPack,...]}
// For a campaign-only revision with the exact same independent class, set
// retainClass:true and provide the single reviewed edition in the library.
// campaign and target are PartyLedger.campaign specs. token is the exact
// serialized BellSave {body,sum} string. Keep requests and outputs private.
//   node campaign/player-migration.cjs preview request.json
//   node campaign/player-migration.cjs apply request.json REVIEW_SHA new.json
//   node campaign/player-migration.cjs rollback new.json REVIEW_SHA restored.json
// Each write requires a fresh output path. Applied files carry the original
// snapshot for exact rollback. A changed save requires a new review.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const files=['renderer','navigation','spell-data','spell-practice','dm-rules','player-content',
 'characters','party-ledger','party','combat','wolf-rules','wolf-duel','tactics-map','tactics',
 'explore','bell-save','bell-quest','area'];
const game=files.map(f=>fs.readFileSync(path.resolve(__dirname,'../game',f+'.js'),'utf8')).join('\n;\n');
const {A,S,L,C,P,B}=vm.runInNewContext(game+
 '\n;({A:Area,S:BellSave,L:PartyLedger,C:Characters,P:PlayerContent,B:SpellPractice})',{TextEncoder});
const digest=value=>A.hash(A.canonical(value));
const check=(ok,message='Invalid migration input.')=>{if(!ok)throw Error(message)};
const clone=value=>JSON.parse(JSON.stringify(value));
const limit=8*1024*1024;
function snapshot(campaign,state){
 const body=JSON.stringify(S.validate(state));
 const save={campaign:clone(L.campaign(campaign)),token:JSON.stringify({body,sum:S.digest(body)})};
 decode(save);
 return save;
}
function decode(save){
 A.keys(save,'campaign token');
 const config=L.campaign(save.campaign);
 const token=A.parse(save.token,limit,3);
 A.keys(token,'body sum');
 check(typeof token.body==='string'&&S.digest(token.body)===token.sum,'Damaged save.');
 // Native tokens contain fractional world coordinates. Preserve their exact
 // JSON rather than passing position data through the integer-only pack parser.
 const state=JSON.parse(token.body,(k,v)=>{
   check(!['constructor','prototype','__proto__'].includes(k));
   return v;
 });
 check(JSON.stringify(state)===token.body,'Unexpected save encoding.');
 check(state.version===4&&state.scene==='street'&&!state.walk&&!state.battle&&
   !state.world?.walk&&!state.camp?.healing&&!state.pending,'Finish the encounter or pending action first.');
 S.validate(state);
 permit(config,state);
 return state;
}
function permit(config,s){
 check(config.level===5&&Object.keys(s.actors).length<=config.capacity,'Party exceeds campaign capacity.');
 for(const actor of Object.values(s.actors)){
   check(config.classes.includes(actor.cls),'Class disabled for this party.');
   if(actor.custom)check(config.packs.some(pin=>pin.id===actor.custom.id&&pin.revision===actor.custom.revision&&
     (!P.independent(actor.custom)||pin.digest===digest(actor.custom))),
     'Pack disabled for this campaign.');
 }
}
const pin=pack=>clone(L.pin(pack));
function libraryFor(library,retain){
 check(Array.isArray(library)&&library.length>=(retain?1:2)&&library.length<=128);
 const packs=new Map();
 for(const input of library){
   const pack=P.read(A.canonical(input)),entry=L.pin(pack),key=entry.id+'@'+entry.revision;
   check(!packs.has(key),'Duplicate or conflicting pack revision.');
   packs.set(key,{pack,entry});
 }
 return config=>{
   const allowed=new Map();
   for(const entry of config.packs){
     const item=packs.get(entry.id+'@'+entry.revision);
     check(item&&item.entry.digest===entry.digest,'Missing pack or mismatched digest.');
     allowed.set(entry.id,item.pack);
   }
   return allowed;
 };
}
function balances(actor,profile){
 const {level,hp,hitDice,slots,wind,surge,recovery,potions}=actor;
 return {level,hp,maxHp:profile.maxHp,wounds:profile.maxHp-hp,hitDice,slots,wind,surge,recovery,potions,
   ac:profile.ac,speedFeet:profile.speed*5,spellAttack:profile.spellAttack,secondWind:profile.secondWind||0,
   spell:profile.bonusSpell?.id||null};
}
function rebindBook(book,oldId,newId){
 if(!oldId||oldId===newId)return;
 check(newId&&!Object.hasOwn(book.counts,newId)&&!book.uses.includes(newId),'Conflict in spell history.');
 book.uses=book.uses.map(id=>id===oldId?newId:id);
 if(Object.hasOwn(book.counts,oldId)){
   book.counts[newId]=book.counts[oldId];
   delete book.counts[oldId];
 }
}
function stage(request){
 A.keys(request,'save target library','retainClass');
 const retain=Object.hasOwn(request,'retainClass');
 check(!retain||request.retainClass===true,'Select explicit class retention.');
 const {save,target,library}=request;
 const s=decode(save),current=L.campaign(save.campaign),next=L.campaign(target);
 check(next.id===current.id&&next.revision>current.revision,'Wrong campaign or stale revision.');
 const allow=libraryFor(library,retain),before=allow(current),after=allow(next);
 const hero=s.actors.hero,custom=hero.custom;
 check(custom&&!hero.legacy&&hero.hp>0,'Select a living hero with custom options.');
 const oldPack=before.get(custom.id),newPack=after.get(custom.id);
 check(oldPack&&newPack,'Pack disabled for this campaign.');
 if(retain){
   // Bind the new policy to precisely the same validated actor data. Reuse
   // the old token verbatim, including its revision, wounds and time.
   check(P.independent(custom)&&oldPack===newPack&&digest(custom)===digest(oldPack),
     'An identical reviewed class must be enabled by both campaign revisions.');
   const result={campaign:clone(next),token:save.token};
   decode(result);
   const {kit,scores,moxie,tempHp,deep,fatigue,bloodied}=hero;
   const balancesBefore={...balances(hero,C.profile(hero)),kit,scores,moxie,tempHp,deep,fatigue,bloodied};
   const report={format:1,retainClass:true,campaign:next.id,revision:[current.revision,next.revision],
     pack:oldPack.id,packRevision:[oldPack.revision,newPack.revision],
     choices:Object.fromEntries(custom.options.map(o=>[o.kind,o.id])),
     changes:[],before:balancesBefore,after:balancesBefore,
     policies:[current,next],sourceDigest:digest(save),resultDigest:digest(result)};
   return {report:clone(report),review:digest(report),result};
 }
 check(!P.independent(oldPack)&&!P.independent(newPack),'Independent class changes require a reviewed migration.');
 check(newPack.revision>oldPack.revision,'A newer pack revision is required.');
 const choices=Object.fromEntries(custom.options.map(o=>[o.kind,o.id]));
 const expected=P.select(oldPack,hero.cls,choices);
 check(expected&&digest(expected)===digest(custom),'Saved choices differ from the pinned definitions.');
 const revised=P.select(newPack,hero.cls,choices);
 check(revised&&revised.options.length===custom.options.length&&
   revised.options.every(o=>choices[o.kind]===o.id),'Selected option missing or incompatible with its parent.');
 const was=C.profile(hero);
 const item=P.get(revised,'item');
 const updated={...hero,custom:clone(revised),inventory:hero.inventory.map(x=>x.type==='custom'?{...x,name:item.name}:x)};
 // Compute the new maximum without healing spent points or silently reviving.
 const max=C.profile({...updated,hp:0}).maxHp;
 updated.hp=hero.hp+max-was.maxHp;
 check(updated.hp>0,'New maximum HP cannot preserve existing wounds.');
 const now=C.profile(updated);
 const left=balances(hero,was),right=balances(updated,now);
 check(left.wounds===right.wounds&&A.canonical(was.maxSlots)===A.canonical(now.maxSlots));
 rebindBook(s.book,left.spell,right.spell);
 s.actors.hero=updated;s.hp=updated.hp;s.revision++;
 permit(next,s);
 // Use the same consumers as the equipment and spell screens.
 L.worn(updated);
 if(right.spell)check(B.get(right.spell,now)?.id===right.spell,'Updated spell is unavailable.');
 const result=snapshot(next,s);
 const report={format:1,campaign:next.id,revision:[current.revision,next.revision],pack:oldPack.id,
   packRevision:[oldPack.revision,newPack.revision],choices,
   changes:custom.options.flatMap(o=>{
     const revisedOption=P.get(revised,o.kind);
     return digest(o)===digest(revisedOption)?[]:[{kind:o.kind,id:o.id,before:o,after:revisedOption}];
   }),
   before:left,after:right,sourceDigest:digest(save),resultDigest:digest(result)};
 return {report:clone(report),review:digest(report),result};
}
function preview(request){
 const {report,review}=stage(request);
 return {...report,review};
}
function apply(request,approved){
 const {review,report,result}=stage(request);
 check(approved===review,'Review does not match this save and campaign.');
 return {save:result,receipt:{original:clone(request.save),report,review}};
}
function rollback(transaction,approved){
 A.keys(transaction,'save receipt');
 const {save,receipt}=transaction;
 A.keys(receipt,'original report review');
 const {original,report,review}=receipt;
 check(approved===review&&review===digest(report)&&report.resultDigest===digest(save)&&
   report.sourceDigest===digest(original),'Rollback would replace a changed save or receipt.');
 decode(save);decode(original);
 return clone(original);
}
function cli([kind,file,approved,out,...extra]){
 check(file&&extra.length===0&&
   (kind==='preview'?!approved&&!out:(kind==='apply'||kind==='rollback')&&approved&&out),
   'Use preview REQUEST or apply|rollback INPUT REVIEW_SHA NEW_OUTPUT.');
 const stat=fs.statSync(file);
 check(stat.isFile()&&stat.size<=limit);
 const input=A.parse(new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(file)),limit,32);
 if(kind==='preview'){
   console.log(JSON.stringify(preview(input),null,2));return;
 }
 const packet=(kind==='apply'?apply:rollback)(input,approved);
 const raw=JSON.stringify(packet)+'\n';
 check(A.size(raw)<=limit,'Detached output exceeds the file limit.');
 fs.writeFileSync(out,raw,{flag:'wx',mode:0o600});
 check(fs.readFileSync(out,'utf8')===raw,'Could not verify the new file.');
 console.log(kind==='apply'?'Applied':'Rolled back',digest(kind==='apply'?packet.save:packet));
}
if(require.main===module)try{cli(process.argv.slice(2))}
catch(err){console.error('Migration refused.',err.code==='EEXIST'?'Use a new file.':err instanceof Error&&!err.code?err.message:'Check the save and approved pack versions.');process.exitCode=1}
module.exports={pin,snapshot,decode,preview,apply,rollback};
