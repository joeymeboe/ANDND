// Compare the existing optional game check to a detached desktop journal.
// Never treat a tool name (or a rules bonus in isolation) as proof of access.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {bell}=require('../campaign/player-training.cjs');
const {snapshot,pin}=require('../campaign/player-migration.cjs');
const modules='renderer navigation spell-data spell-practice dm-rules player-content characters area party-ledger party combat wolf-rules wolf-duel tactics-map tactics explore bell-save bell-quest';
const {C,Q,L,P,E}=vm.runInNewContext(modules.split(' ').map(n=>fs.readFileSync('game/'+n+'.js','utf8')).join('\n;')+
  '\n;({C:Characters,Q:BellQuest,L:PartyLedger,P:Party,E:Explore})',{TextEncoder});
let phase='init',denied=0;
function reject(f){a.throws(f);denied++}
function run(){
 const pack=JSON.parse(fs.readFileSync(0,'utf8')),base=C.defaults(pack.id,pack);
 const spec={id:'bell',revision:1,level:5,capacity:2,classes:[pack.id],packs:[pin(pack)]};
 const tools=Object.keys(C.study.toolTypes),gear=Object.keys(C.study.starters);
 const outputs=new Set(),groups=new Set(),abilities=new Set();
 function make(tool,trained,gear,j){
   const kit=C.study.kitId(j%2?'explorer':'dungeon',tool,trained,gear);
   const actor=L.actor(spec,{...base,kit},pack);
   let s=E.upgrade(P.upgrade(P.attach(Q.create({story:3},null,96+j),actor)));
   if(j%2)s=Q.step(s,{kind:'advance',actorId:'hero',run:s.run,revision:s.revision});
   s.actors.hero.fatigue=(j>>1)%2;
   return s;
 }
 for(const [j,tool] of tools.entries()){
   const item=gear[j%gear.length],other=tools[(j+1)%tools.length],ability=C.abilities[j%6];
   phase='select';
   const before=make(tool,tool,item,j),record=snapshot(spec,before),p=bell(record);
   const risk={tool,ability,dc:10+j%15};
   const intent={kind:'tool',actorId:'hero',...risk},q={id:'attempt',...risk};
   const request={kind:'explore',actorId:'hero',run:before.run,revision:before.revision,area:before.world.place,intent};
   const live=Q.step(before,request),result=live.world.toolCheck;
   phase='bind';
   const log=p.session(q);
   const commands=['prepare','roll','confirm'].map((verb,revision)=>({verb,actor:'hero',revision,decision:q.id,
     request:'m'+revision,...(revision===1?{faces:Array.from(result.faces)}:revision===2?{bonus:{}}:{})}));
   const rolled=commands.slice(0,2).reduce(log.send,log.start()),cp=log.checkpoint(rolled);
   const reload=bell(structuredClone(record)).session(q);
   phase='compare';
   const next=reload.send(reload.restore(cp.text,cp.head),commands[2]);
   const r=next.entries.at(-1).result;
   a.equal(r.tool,result.tool);a.equal(r.ability,result.ability);a.equal(r.dc,result.dc);
   a.equal(r.modifier,result.bonus);a.equal(r.total,result.total);
   a.equal(r.selected,Math.min(...result.faces));a.equal(r.success,result.total>=result.dc);
   a.equal(r.dice,result.faces.length);a.deepEqual(reload.send(next,commands[2]),next);
   a.deepEqual(snapshot(spec,before),record);
   phase='refuse';
   const stale=bell(snapshot(spec,live)).session(q);
   reject(()=>stale.restore(cp.text,cp.head));
   const different=bell(snapshot(spec,make(tool,tool,gear[(j+1)%gear.length],j))).session(q);
   reject(()=>different.restore(cp.text,cp.head));
   reject(()=>p.session({...q,dc:1}).restore(cp.text,cp.head));
   reject(()=>p.session({...q,faces:[20]}));
   const missing=bell(snapshot(spec,make(tool,other,item,j)));
   reject(()=>missing.session(q));
   reject(()=>missing.session({...q,tool:other}));
   outputs.add(item);groups.add(before.actors.hero.level+':'+r.mode);abilities.add(ability);
 }
 a.equal(outputs.size,gear.length);a.equal(groups.size,4);a.equal(abilities.size,6);
 console.log('PASS',tools.length,'reviewed tool types matched the game writer after detached journal restore,',outputs.size,'starter choices. Six abilities, both levels, with and without exhaustion.');
 console.log('PASS',denied,'denials for mismatched gear or training, stale play, changed difficulty, supplied results or an incompatible checkpoint. No area options, rolls or inventories created by DM.');
}
try{run()}catch(e){
 console.error('STOP',phase,e.name,e.stack.split('\n').slice(1,5).map(s=>s.match(/:(\d+):\d+/)?.[1]));process.exitCode=1;
}
