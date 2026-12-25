// Reader boundary for the two isolated, sealed starts. Input and output are
// private pipes. Never print source names, assertions or dialogue to a log.
'use strict';
const {Area:A,AreaPlay:P,AreaStore:V}=require('../../campaign/game-runtime.cjs');
const {exercise,tag,build}=require('./route-matrix.cjs');
const {access,controls}=require('../../private/campaigns/production-maps/access31.cjs');
const path=require('node:path'),fs=require('node:fs'),eq=require('node:assert/strict');
const {area,revision,approach,settle}=access(),a=A.read(JSON.stringify(area)),m=build(),ids=['a'.repeat(24),'b'.repeat(24)];
const pin=path.resolve(__dirname,'../../private/campaigns/production-maps/expectations-'+tag(m)+'.json');
eq.equal(fs.readFileSync(pin,'utf8'),A.canonical(m));
const basis=tag({matrix:tag(m),map:revision,digest:a.digest,rules:a.rules});
const indexed=ids.map((play,idx)=>{
 const open=P.create(a,{play,seed:[0,19][idx],rng:2});
 const ref=exercise(a,m,idx,open.seed,open).slot.play;
 const who=idx?'ally':'hero',other=idx?'hero':'ally';
 const facts=ref.known[who];eq.equal(facts.length,3);eq.deepEqual(ref.known[other],[]);
 const actions=[...ref.history.map(h=>h.action),{verb:'switch'},{verb:'switch'},
   {verb:'report',fact:facts[0]},{verb:'switch'}];
 return {open,actions,who,other,ref,rows:controls().filter(c=>c.idx===idx)};
});
async function one({play,checkpoint,action}){
 const idx=ids.indexOf(play);eq(idx>=0);
 const {open,actions,who,other,ref,rows}=indexed[idx];
 let s=checkpoint?.play??open;
 const slot=()=>({area:a,play:s,board:null,draft:''});
 const initial={at:null,place:a.entry,actor:who,revision:0};
 let pos=checkpoint?.position??initial,named=checkpoint?.named||0;
 eq.equal(s.play,play);eq.equal(s.seed,open.seed);eq(s.revision<=actions.length);
 if(checkpoint){
   eq.equal(checkpoint.basis,basis);
   eq.deepEqual(pos,pos.revision===0?initial:rows[pos.revision-1].n);
   eq.equal(s.history.filter(h=>h.action.verb==='go').length,pos.revision);
 }
 V.inspect(slot(),true);
 if(action!==null){
   eq.deepEqual(action,{next:s.revision+1});
   const x=actions[s.revision];eq(x);
   const cmd=P.request(a,s,x),prev=tag(s);
   for(const change of [{head:s.revision+1},{play:ids[1-idx]},{epoch:s.epoch+1},{actor:s.actor===who?other:who}]){
     eq.throws(()=>P.step(a,s,{...cmd,...change}));eq.equal(tag(s),prev);
   }
   if(x.verb==='go'){
     const row=rows[pos.revision],allow=new Set(P.options(a,s).filter(o=>o.verb==='go').map(o=>o.id));
     eq.deepEqual(row.position,pos);eq.equal(x.id,row.req.side.route);
     const r=approach(pos,x.id,allow),{segment,...req}=r;
     eq.deepEqual(req,row.req);eq.equal(segment.registration,revision);
     eq.equal(segment.crossingFeet,null);eq.equal(segment.tactical,false);
     if(segment.mode==='named')named++;
     pos=settle(pos,r,allow);eq.deepEqual(pos,row.n);
   }
   if(x.verb==='report')eq.deepEqual(s.known[other],[]);
   const next=P.step(a,s,cmd);eq.deepEqual(P.step(a,next,cmd),next);
   eq.throws(()=>P.step(a,next,{...cmd,id:cmd.id+'-delayed'}));eq.equal(tag(s),prev);s=next;
   if(x.verb==='report'){
     eq.throws(()=>P.step(a,s,P.request(a,s,x)));
     eq.deepEqual(s.known[other],[x.fact]);
   }
   const stored=await V.backup(slot());
   eq(!V.needsPassword(stored));
   eq.deepEqual(await V.restore(stored,undefined,[a]),slot());
 }
 eq.equal(s.at[who],pos.place);eq.equal(s.at[other],a.entry);
 if(s.revision===ref.revision)eq.deepEqual(s,ref);
 const v=P.view(a,s);
 eq.deepEqual(v.journal.map(x=>x.turn),s.history.filter(h=>h.audience.includes(s.actor)).map(h=>h.turn));
 eq.equal(v.facts.length,s.known[s.actor].length);
 if(s.revision>=ref.revision){
   eq.deepEqual(s.owners,ref.owners);eq.deepEqual(s.rolls,ref.rolls);
   eq.deepEqual(s.known[who],ref.known[who]);eq.equal(v.bag.length,s.actor===who?4:0);
   if(s.actor===other){
     eq.equal(v.facts.length,Number(s.revision===actions.length));
     eq(!v.journal.some(j=>j.turn<=ref.revision||j.words));
     if(s.revision===actions.length)eq(v.journal.some(j=>j.turn===s.revision-1));
   }
 }
 return {view:{play,actor:s.actor,head:s.revision,end:actions.length,view:tag(v),choices:tag(P.options(a,s)),
   pending:!!s.pending,crossings:pos.revision,named,known:v.facts.length,rolls:s.rolls.length},
   checkpoint:{play:s,position:pos,named,basis},events:[],basis};
}
(async()=>{
 const rl=require('node:readline').createInterface({input:process.stdin,terminal:false});
 for await(const line of rl){
   try{process.stdout.write(JSON.stringify(await one(JSON.parse(line)))+'\n')}
   catch(e){process.stdout.write(JSON.stringify({failure:e.stack.split('\n').find(z=>z.includes('route-decisions31.cjs:'))?.match(/cjs:(\d+)/)?.[1]||'denied'})+'\n')}
 }
})().catch(()=>{process.exitCode=1});
