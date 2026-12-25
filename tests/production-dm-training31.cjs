'use strict';
// Derived class definition only, via stdin. Exercise the DM and writer
// boundaries changed by the new independent supply and training selections.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {Area:A,AreaPlay:P,AreaStore:V,Characters:C,DMRules:R}=require('../campaign/game-runtime.cjs');
const host=require('../campaign/production-rules.cjs').createRules(C);
const {open}=require('../campaign/dm-decisions.cjs');
const {floodgate}=require('../campaign/autoplay-linked.cjs');
const counts={kits:0,tools:0,scores:0,decisions:0,restores:0,refused:0};
const deny=f=>{assert.throws(f);counts.refused++};
function run(){
 const pack=A.parse(fs.readFileSync(0,'utf8'),65536,8);
 assert.equal(pack.format,'andnd-class-2');
 const d=C.defaults(pack.id,pack),options=C.options(d.cls,d.background,d.custom);
 const {digest,...base}=floodgate();
 const area=A.read(A.pack({...base,heroes:{classes:[d.cls],packs:[{id:pack.id,revision:pack.revision,digest:A.hash(A.canonical(pack))}]}}));
 const make=partyBuild=>V.inspect({area,draft:'',board:null,play:P.create(area,{partyBuild,play:'e2'.repeat(12),rng:2,seed:10804})},true);
 function channel(b){
   let current=b;
   const ctrl=open({mode:'story',read:()=>current,text:'Inspect the room'});
   const choice=P.options(area,b.play).find(o=>o.verb==='check');
   const {version,mode,nonce,choices}=ctrl.packet;
   const row=choices.find(v=>v.label===choice.label);
   assert(row);
   const key=JSON.stringify({version,mode,nonce,index:row.index});
   assert(!/inventory|training|owner|tool|pack|scores|custom|kit|writer/i.test(JSON.stringify(choices)));
   return {choice,ctrl,review:()=>ctrl.review(key),set:b=>{current=b}};
 }
 function decision(draft,changed){
   const b=make(draft),snapshot=A.canonical(b),c=channel(b);
   const review=c.review();
   const other=make(changed);
   c.set(other);deny(()=>c.review());deny(()=>review.confirm());
   const fresh=channel(b),approved=fresh.review();
   const direct=P.step(area,b.play,P.request(area,b.play,{verb:'check',id:c.choice.id}));
   const offered=P.step(area,b.play,approved.confirm());
   assert.equal(approved.preview.cost,direct.pending.label);
   assert.deepEqual(offered.pending,direct.pending);
   assert.equal(offered.rolls.length,0);
   const finish=s=>P.step(area,s,P.request(area,s,{verb:'confirm'}));
   const end=finish(offered),expected=finish(direct);
   assert.deepEqual(end.rolls,expected.rolls);
   assert.deepEqual(end.known,expected.known);
   assert.equal(end.random,expected.random);
   const actor=C.create(draft);
   const receipt=end.rolls.at(-1),event=area.events.find(e=>e.id===c.choice.id);
   assert.equal(host.reader(actor,event,receipt).modifier,C.skill(actor,event.skill));
   assert.equal(A.canonical(b),snapshot);
   V.inspect({...b,play:end},true);counts.decisions++;
 }
 for(const [kit,spec] of Object.entries(C.study.kitChoices)){
   const draft={...d,kit},actor=C.create(draft),tool=spec.training;
   const request={kind:'ability',ability:'dex',dc:12,tool};
   const source={id:'training',version:R.version,actors:[actor],grants:[],
     decisions:[{id:'task',actor:'hero',request,grants:[]}]};
   const cmds=['prepare','roll','confirm'].map((verb,revision)=>({actor:'hero',decision:'task',
     request:'r'+revision,revision,verb,...(revision===1?{faces:[7]}:revision===2?{bonus:{}}:{})}));
   const api=host.session(source),waiting=cmds.slice(0,2).reduce(api.send,api.start());
   const cp=api.checkpoint(waiting);
   const fresh=host.session(structuredClone(source)),reloaded=fresh.restore(cp.text,cp.head);
   const end=fresh.send(reloaded,cmds[2]);
   assert.deepEqual(end.entries.at(-1).result,host.compare(actor,request,[7]));
   assert.deepEqual(fresh.send(end,cmds[2]),end);
   counts.tools++;counts.restores++;
   const other=Object.keys(C.study.kitChoices).find(k=>C.study.kitChoices[k].training!==tool);
   deny(()=>host.session({...source,actors:[C.create({...d,kit:other})]}).restore(cp.text,cp.head));
   deny(()=>host.session({...source,traits:{hero:{tools:[]}}}).restore(cp.text,cp.head));
   if(tool!==spec.tool)deny(()=>host.compare(actor,{...request,tool:spec.tool},[7]));
   const change=Object.keys(C.study.kitChoices).find(k=>C.study.kitChoices[k].training===tool&&C.study.kitChoices[k].tool!==spec.tool);
   decision(draft,{...d,kit:change});counts.kits++;
 }
 for(const [j,scores] of options.scores.entries()){
   decision({...d,scores},{...d,scores:options.scores[(j+1)%options.scores.length]});counts.scores++;
 }
 assert.equal(counts.kits,18);assert.equal(counts.scores,21);
 console.log('PASS local typed decisions and training receipts',JSON.stringify(counts));
 console.log('All tool comparisons assume independent access. The existing story writer offers no new tool action.');
}
try{run()}catch(e){
 console.error('STOP',e.name,(e.stack||'').split('\n').filter(s=>s.includes('production-dm-training31.cjs:')).map(s=>s.match(/:(\d+):\d+/)?.[1]));
 process.exitCode=1;
}
