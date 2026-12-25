// Isolated proposal. The shared scripts and require cache stay unchanged.
// Only aggregate counters and hashes of public source files leave the test.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createRequire}=require('node:module'),{createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util'),{tower}=require('./square-handoff.cjs');
const root=path.resolve(__dirname,'..'),file=name=>path.resolve(root,name);
const read=name=>fs.readFileSync(file(name),'utf8');
const hash=text=>createHash('sha256').update(text).digest('hex');
const check=ok=>{if(!ok)throw Error('Comparison failed')};
const deny=fn=>{try{fn()}catch{return}throw Error('Expected refusal')};
const clone=structuredClone;
let phase='load';

function replace(text,from,to){
 const parts=text.split(from);
 check(parts.length===2);
 return parts.join(to);
}
function patch(before){
 const diff=read('evidence/production/29/board40.patch');
 const lines=diff.trimEnd().split('\n');
 check(lines.shift()==='--- a/game/square.js'&&lines.shift()==='+++ b/game/square.js');
 const [,start,count,position,length]=lines.shift().match(/^@@ -(\d+),(\d+) \+(\d+),(\d+) @@$/);
 check(lines.every(line=>' +-'.includes(line[0]))&&start===position);
 const body=omit=>lines.filter(line=>line[0]!==omit).map(line=>line.slice(1));
 const old=body('+'),next=body('-');
 check(old.length===+count&&next.length===+length);
 const source=before.split('\n');
 check(equal(source.splice(start-1,+count,...next),old));
 return source.join('\n');
}

// Create an independent instance of the real desktop module graph. Only the
// in-memory Square script changes. Both versions count identical boundaries.
function engine(raw){
 const stats={lookups:0,rebuilds:0,replayedRows:0,maxEntries:0,maxEncoded:0};
 const meter={stats,remember(record){
   const current=record.current??record,prior=record.prior;
   if(prior)check(!prior.current&&!prior.prior&&prior.state.revision+1===current.state.revision);
   stats.maxEntries=Math.max(stats.maxEntries,prior?2:1);
   stats.maxEncoded=Math.max(stats.maxEncoded,current.encoded.length+(prior?.encoded.length??0));
 }};
 let script=replace(raw,'function restore(doc,s){','function restore(doc,s){meter.stats.lookups++;');
 script=replace(script,'const x=initial(m,s.startSeed,s.heroClass,s.heroBuild);',
   'meter.stats.rebuilds++;const x=initial(m,s.startSeed,s.heroClass,s.heroBuild);');
 script=replace(script,'trail=applyTracked(m,x,c,trail);','meter.stats.replayedRows++;trail=applyTracked(m,x,c,trail);');
 script=replace(script,'   return s;\n }\n function restore(doc,s){',
   '   meter.remember(recent.get(doc));return s;\n }\n function restore(doc,s){');
 const cache=new Map();
 function load(name){
   if(cache.has(name))return cache.get(name);
   const location=file('campaign/'+name),native=createRequire(location);
   const mod={exports:{}};
   function local(request){
     if(name==='game-runtime.cjs'&&request==='node:fs')return {readFileSync:(input,...rest)=>
       input===file('game/square.js')?script:fs.readFileSync(input,...rest)};
     if(name==='game-runtime.cjs'&&request==='node:vm')return {
       runInThisContext:source=>vm.compileFunction('return '+source,['meter'])(meter)};
     if(['./game-runtime.cjs','./dm-encounter40.cjs','./dm-capacity40.cjs'].includes(request))
       return load(request.slice(2));
     return native(request);
   }
   vm.compileFunction(read(location),['require','module','__dirname'],{filename:location})(local,mod,path.dirname(location));
   cache.set(name,mod.exports);
   return mod.exports;
 }
 const runtime=load('game-runtime.cjs'),dm=load('dm-session40.cjs').open();
 return {runtime,dm,stats,tag:s=>hash(runtime.Area.canonical(s))};
}

// Reuse only the in-memory constructors. Never run the SQLite, transport or
// delivery harness. Resolve finite outcome examples once on unchanged rules.
function fixtures(pairs=120){
 const source=read('tests/production-session-capacity40.cjs');
 check(pairs===120||pairs===640);
 if(pairs===640)check(hash(source)==='f599a89bf19f874ec1d6c2cf27f933aa4aa22b913e7bf83a98d2bb443c79fa49');
 const body=source.slice(source.indexOf('function board(dm'),source.indexOf('async function sample('));
 const {Characters:C}=require('../campaign/game-runtime.cjs'),dm=require('../campaign/dm-session40.cjs').open();
 const start=(reader,id)=>reader.start({play:id.repeat(32),seed:0,partyBuild:C.defaults('wizard')});
 const long=vm.compileFunction(body+'\nreturn board(dm,pairs);',['dm','start','check','pairs'])(dm,start,check,pairs);
 check(long.battle.board.history.length===2*pairs&&long.battle.commands.length===2*pairs+1);
 if(pairs===640)return {long};
 const test=read('tests/production-dm-session40.cjs');
 const head=test.slice(0,test.indexOf('function opening(){'));
 const battle=test.slice(test.indexOf('function battle(mode){'),test.indexOf('  reopen();\n  const forged=',test.indexOf('function battle(mode){')));
 check(battle.includes('check(b.outcome===')&&!battle.includes('function survivor'));
 const outcomes=vm.compileFunction(head+battle+"return t.s;}\nreturn ['victory','withdraw','defeat'].map(battle);",['require'])(require);
 return {long,outcomes};
}
function restore(input,raw){
 const {dm,stats,tag}=engine(raw),saved=clone(input),head=tag(saved);
 const start=performance.now();
 const current=dm.restore(saved,head);
 const elapsed=Math.round(performance.now()-start);
 const metrics={...stats,ms:elapsed};
 check(dm.head(current)===head&&Object.isFrozen(current)&&equal(current,input)&&equal(saved,input));
 const view=dm.view(current),scene=dm.scene(current);
 const leave=view.actions.find(o=>o.verb==='leave');
 check(leave);
 const next=dm.choose(current,{id:leave.id,head});
 check(!next.battle.active&&equal(next.battle.board,current.battle.board));
 deny(()=>dm.choose(next,{id:leave.id,head}));
 deny(()=>dm.restore(current,dm.head(next)));
 return {metrics,state:{view,scene,next,head}};
}

function audit(raw,outcomes){
 const {dm,runtime:{Square:S},stats,tag}=engine(raw);
 let denied=0;
 function reject(fn){deny(fn);denied++}
 const doc=tower(3),start=S.create(doc,31,'fighter');
 const here=S.step(doc,start,{kind:'select',actorId:'ally'});
 const walking=S.step(doc,here,{kind:'passage',id:'up0'});
 const before=clone(walking),crossed=S.step(doc,walking,{kind:'finish'}),after=clone(crossed);
 check(before.selected==='ally'&&before.walk&&after.selected==='ally'&&after.arrivals===1);
 // Caller edits must never change either retained state or its discovery trail.
 walking.actors.hero.hp++;crossed.history[0].actorId='hero';
 reject(()=>S.validate(doc,walking));reject(()=>S.validate(doc,crossed));
 const atOrigin=S.chart(doc,before),atDestination=S.chart(doc,after);
 check(atOrigin.floors.length===1&&atDestination.floors.length===2);
 check(atOrigin.floors[0].links.every(l=>!l.to)&&atDestination.floors[0].links.some(l=>l.to));
 for(const change of [x=>x.selected='hero',x=>x.floor='deck2',x=>x.history.pop(),
   x=>x.actors.ally.hp--,x=>x.positions.hero.q++,x=>x.startSeed++,x=>x.mapVersion++,x=>x.outcome='victory']){
   const forged=clone(before);change(forged);
   reject(()=>S.validate(doc,forged));
 }
 // A legal document edit keeping the same object identity, id and version
 // must still invalidate the warm path. The altered start changes the walk.
 const original=doc.start.hero;
 doc.start.hero=[0,1];S.map(doc);
 reject(()=>S.validate(doc,before));
 doc.start.hero=original;
 check(equal(S.chart(doc,before),atOrigin));
 const other=S.step(doc,before,{kind:'stop'});
 check(other.revision===after.revision&&other.floor!==after.floor&&S.chart(doc,other).floors.length===1);
 check(equal(S.chart(doc,after),atDestination));
 const misses=stats.rebuilds;
 S.validate(doc,start);check(stats.rebuilds===misses+1);
 const restored=outcomes.map(input=>{
   const s=dm.restore(clone(input),tag(input));
   check(equal(s,input));
   for(const mutate of [x=>x.battle.board.actors.hero.hp++,x=>x.battle.board.outcome=null,
     x=>x.battle.commands[0].turn++,x=>x.battle.board.history[0].kind='stop']){
     const forged=clone(s);mutate(forged);check(tag(forged)!==tag(s));
     reject(()=>dm.restore(forged,tag(forged)));
   }
   return {s,view:dm.view(s),scene:dm.scene(s)};
 });
 check(equal(restored.map(v=>v.s.battle.board.outcome),['victory','withdrawal','defeat']));
 return {denied,atOrigin,atDestination,other,restored};
}

function comparison(before,after){
 phase='fixture';
 const {long,outcomes}=fixtures();
 phase='baseline';const a=restore(long,before);
 phase='proposal';const b=restore(long,after);
 phase='comparison';
 check(equal(a.state,b.state)&&a.metrics.lookups===b.metrics.lookups);
 check(a.metrics.maxEntries===1&&b.metrics.maxEntries===2);
 check(a.metrics.replayedRows>0&&b.metrics.replayedRows===0);
 phase='boundaries before';const original=audit(before,outcomes);
 phase='boundaries after';const proposed=audit(after,outcomes);
 check(equal(original,proposed));
 console.log('PASS Square baseline',hash(before),'proposal',hash(after));
 console.log('PASS 240 board rows and 241 encounter commands, verified cold in separate engine instances');
 console.log('BEFORE',JSON.stringify(a.metrics));
 console.log('AFTER',JSON.stringify(b.metrics));
 console.log('PASS same full state, unchanged input, head, actor, actions, history, leave, stale choice and wrong-head refusals');
 console.log('PASS two-floor discovery and Stop fork, older entry eviction, changed map, victory, withdrawal and defeat');
 console.log('PASS',original.denied,'additional refusals per variant, including altered outcomes with recomputed heads');
}

function longProposal(after){
 phase='long fixture';
 const {long}=fixtures(640);
 phase='long proposal';
 const {state,metrics}=restore(long,after);
 const {view,scene,head}=state;
 check(!view.paused&&view.pending&&view.actor===long.play.actor&&scene.actor===view.actor);
 check(view.actor===long.battle.board.selected&&view.head===head&&scene.head===head);
 const {Area:A}=require('../campaign/game-runtime.cjs');
 const leave=hash(A.canonical([head,{op:'leave',choice:null}]));
 check([scene,view].every(x=>x.actions.filter(a=>a.id===leave&&a.verb==='leave').length===1));
 check(metrics.lookups===4*1280&&!metrics.rebuilds&&!metrics.replayedRows&&metrics.maxEntries===2);
 console.log('PASS long proposal only',hash(after));
 console.log('PASS 640 pairs, 1280 board rows, 1281 encounter commands, full state and input match, same actor and head-bound leave choice');
 console.log('AFTER LONG',JSON.stringify(metrics));
}

try{
 const before=read('game/square.js');
 check(hash(before)==='68540cfc563e80c7212538a50c689725264e55770affad8467de8a20535900fb');
 const after=patch(before);
 if(process.argv[2]==='--long-proposal')longProposal(after);
 else{check(process.argv.length===2);comparison(before,after)}
}catch(error){
 const lines=[...String(error.stack).matchAll(/world-replay40\.cjs:(\d+)/g)].slice(0,5).map(x=>x[1]);
 console.error('HOLD',phase,lines.join(','));process.exitCode=1;
}
