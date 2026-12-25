// Validate the reviewed class against the ordinary disposable reader writer.
// Read the authorized definition from stdin only. Do not log inputs or tapes.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {Area:A,AreaStore:V,Square:S,DMTactics:T,Characters:C}=require('../campaign/game-runtime.cjs');
const {session,floodgate}=require('../campaign/autoplay-linked.cjs');
const {open}=require('../campaign/dm-decisions.cjs');
const area=floodgate(),map=area.encounter.map;
let denials=0,step='setup',restores=0,typed=0;
const reject=fn=>{a.throws(fn);denials++};
const clone=structuredClone;
function initial(build,seed,move){
 const r=session(area,seed,{partyBuild:build});
 r.begin();r.send({kind:'engage'});if(r.board.walk)r.send({kind:'finish'});
 if(move)r.send({kind:'tactic',actorId:'hero',intent:{kind:'act',aim:{action:'move',cell:{q:3,r:2}}}});
 return r.slot;
}
const context=s=>({play:s.play.play,actor:T.owner(s.board),revision:s.board.revision});
const channel=(read,text)=>open({mode:'board',read,text});
function decision(o,label){
 const {nonce,mode,version,choices}=o.packet;
 const ids=choices.filter(c=>c.label===label);
 a.equal(ids.length,1);
 const index=ids[0].index;
 const packet={nonce,mode,version,index};
 reject(()=>o.review(JSON.stringify({...packet,roll:20})));
 reject(()=>o.review(JSON.stringify({...packet,index:choices.length})));
 return o.review(JSON.stringify(packet));
}
async function recover(slot){
 const saved=V.inspect(clone(slot),true);a.deepEqual(saved,slot);
 const copy=V.fork(slot);a.notEqual(copy.play.play,slot.play.play);a.deepEqual(copy.board,slot.board);
 a.notEqual(copy.tacticalLog.at(-1).receipt.before,slot.tacticalLog.at(-1).receipt.before);
 const backup=await V.backup(saved);
 a.deepEqual(await V.restore(backup,undefined,[area]),slot);
 restores++;
}
async function run(){
 const pack=A.parse(fs.readFileSync(0,'utf8'),65536,8);
 const d=C.defaults(pack.id,pack);
 const start=initial(d,1258,false);
 const ctx=context(start);
 step='new stamp';
 const o=channel(()=>start,'Dig deep');
 const label=o.packet.choices.find(c=>/^Dig Deep/i.test(c.label)).label;
 const live=decision(o,label).confirm();
 const current=V.advanceBoard(start,live.board,live.evidence);
 a.equal(current.board.history.at(-1).hazards,2);a.equal(current.board.resistSeconds,0);
 await recover(current);
 const prop=T.propose(map,start.board,ctx,live.evidence.input);
 const replay=T.resolve(map,start.board,ctx,prop,true,live.board.history);
 a.deepEqual(replay,live);
 for(const bad of [false,1,3,'2',null]){
   const history=clone(current.board.history);history.at(-1).hazards=bad;
   reject(()=>T.resolve(map,start.board,ctx,prop,true,history));
 }
 const misplaced=clone(current.board.history);misplaced.at(-2).hazards=2;
 reject(()=>T.resolve(map,start.board,ctx,prop,true,misplaced));
 step='legacy history';
 const prior=clone(current.board.history);delete prior.at(-1).hazards;
 const legacy=T.resolve(map,start.board,ctx,prop,true,prior);
 a.equal(legacy.board.resistSeconds,undefined);
 a.notDeepEqual(legacy.evidence,live.evidence);
 const original={...current,board:legacy.board,tacticalLog:[legacy.evidence]};
 await recover(original);
 for(const [slot,e] of [[original,live.evidence],[current,legacy.evidence]])
   reject(()=>V.inspect({...slot,tacticalLog:[e]},true));
 step='leader and proposal';
 const counts=new Set();
 for(const seed of [1258,1410]){
   const before=initial(d,seed,true);
   const v=T.view(map,before.board,context(before));
   for(const [id,match,cost] of [
     ['push',/^Shove back 5 ft /,'Action'],
     ['drive',/^Stick and Move · Push 5 ft /,'Bonus action · 1 Moxie'],
     ['trip',/^Stick and Move · Shove /,'Bonus action · 1 Moxie']]){
     step=id;
     let current=before;
     const row=v.choices.find(r=>match.test(r.label));a(row);
     const text=row.label;
     const channelFor=x=>channel(()=>current,x);
     const o=channelFor(text);
     if(id!=='push'){
       a.equal(o.packet.choices.length,1);
       for(const s of [text+' and end turn',text+' or wait',text+'?',text.slice(0,-2),'Stick and Move · hidden'])
         reject(()=>channelFor(s));
     }
     const cancelled=decision(o,text);cancelled.cancel();reject(()=>cancelled.confirm());
     const original=decision(o,text),stale=decision(o,text);
     a.equal(original.preview.cost,cost);a.equal(original.preview.detail,row.preview);
     const accepted=original.confirm();
     reject(()=>original.confirm());
     const direct=T.resolve(map,before.board,context(before),
       T.propose(map,before.board,context(before),{text}),true);
     a.deepEqual(direct.board,accepted.board);a.deepEqual(direct.receipt,accepted.receipt);
     a.equal(accepted.receipt.draws,2);
     a.equal(accepted.commands.at(-2).intent.aim.action,id);
     const b=accepted.board.battle;
     const [roll,defense]=b.rolls.slice(-2);
     a.equal(roll.kind,'athletics');a.equal(defense.kind,'resist');
     const u=b.units.hero,t=b.units.guardian,p=t.profile;
     const won=roll.value+C.skill(before.board.actors.hero,'Athletics')>
        defense.value+Math.max(p.strCheck??p.strSave,p.dexCheck??p.dexSave);
     counts.add(won);
     if(id==='trip')a.equal(t.prone,won);
     else a.equal(t.r,won?0:1);
     a.equal(u.moxie,before.board.battle.units.hero.moxie-Number(id!=='push'));
     a.equal(u.bonus,id==='push');
     current=V.advanceBoard(before,accepted.board,accepted.evidence);
     reject(()=>stale.confirm());reject(()=>decision(o,text));
     V.inspect(clone(current),true);typed++;
   }
 }
 a.equal(counts.size,2);
 console.log('PASS guided timing version 2 and pre-stamp history,',restores,'fork and portable restores. Swapped receipts, ineligible and malformed stamps refused.');
 console.log('PASS',typed,'assisted board decisions including exact compound labels, both outcomes, cost, cancellation, replay and stale rejection.',denials,'refusals.');
 for(const n of ['dm-tactics','tactics','square','characters'])console.log(n,crypto.createHash('sha256').update(fs.readFileSync('game/'+n+'.js')).digest('hex'));
}
run().catch(e=>{console.error('STOP',step,e.name,(e.stack||'').split('\n').slice(1,5).map(l=>l.match(/:(\d+):\d+/)?.[1]));process.exitCode=1});
