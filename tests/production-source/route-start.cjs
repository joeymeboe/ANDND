// #17 test-only adapter for two isolated #18 openings. No live start or setup data.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../../campaign/game-runtime.cjs');
const {build,exercise,tag}=require('./route-matrix.cjs');
const assert=require('node:assert/strict');
(async()=>{
 const {play,checkpoint,action}=JSON.parse(fs.readFileSync(0,'utf8'));
 const text=fs.readFileSync(path.resolve(__dirname,'../../private/campaigns/production-maps/intro.andnd'),'utf8');
 const a=A.read(text);
 const reference=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../private/campaigns/production-source/intro.json'),'utf8'));
 A.valid(a.entry===reference.entry&&reference.authority==='offline-review-only');
 const plan=build(),matrix=tag(plan);
 const pin=path.resolve(__dirname,'../../private/campaigns/production-maps/expectations-'+matrix+'.json');
 A.valid(fs.readFileSync(pin,'utf8')===A.canonical(plan));
 A.valid(a.events.length===plan.events.length&&a.events.every(e=>plan.events.some(v=>tag(v)===tag(e))));
 const basis=A.hash(A.canonical({area:a.digest,source:reference.revision,rules:a.rules,matrix}));
 const idx=['a'.repeat(24),'b'.repeat(24)].indexOf(play);
 A.valid(idx>=0);
 const seed=[0,19][idx]; // Publicly reproducible fixture rolls, unrelated to setup draws.
 let s=checkpoint?.play||P.create(a,{play,seed,rng:2});
 A.valid(s.play===play&&s.seed===seed&&(!checkpoint||checkpoint.basis===basis));
 V.inspect({area:a,play:s,board:null,draft:''},true);
 if(action==='roundtrip'){
   A.valid(checkpoint&&s.revision===0);
   const result=exercise(a,plan,idx,seed,s);
   A.valid(result&&result.turns===32&&result.denials===9);
   const file=await V.backup(result.slot);
   A.valid(JSON.parse(file).backup===3&&!V.needsPassword(file));
   const copy=await V.restore(file,undefined,[a]);
   assert.deepEqual(copy,result.slot);
   s=copy.play;
 }else if(action!==null){
   A.valid(action==='switch');
   s=P.step(a,s,P.request(a,s,{verb:'switch'}));
 }
 const options=P.options(a,s),scene=P.scene(a,s);
 const allowed=reference.routes.filter(r=>!r.needs.length&&(r.from===a.entry||r.to===a.entry));
 const actual=options.filter(o=>o.verb==='go');
 A.valid(actual.length===allowed.length&&allowed.every(r=>actual.some(o=>o.id===r.id)));
 A.valid(scene.links.length===allowed.length&&s.at[s.actor]===a.entry);
 const v=P.view(a,s);
 const returned=s.revision>1;
 A.valid(!s.pending);
 if(returned){
   const crossings=s.history.filter(h=>h.action.verb==='go');
   assert.deepEqual(crossings.map(h=>h.action.id),plan.plans[idx].steps.map(e=>e.id));
   A.valid(s.actor===(idx?'ally':'hero')&&s.rolls.length===1);
   A.valid(plan.items.every(i=>s.owners[i.id]===s.actor));
 }else A.valid(!s.known[s.actor].length&&!s.rolls.length);
 const view={play,actor:s.actor,opening:A.hash(A.canonical({place:v.place,options:options.map(o=>o.label),spots:scene.units})),
   moves:actual.length,pending:!!s.pending,returned,revision:s.revision};
 process.stdout.write(JSON.stringify({view,checkpoint:{play:s,basis},events:[],basis}));
})().catch(()=>{process.exitCode=1});
