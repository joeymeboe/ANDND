'use strict';
// Node 22, disposable spell-reader journal. Apply proposed shared hunks to
// temporary copies and load those copies with the regular module graph.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),Module=require('node:module');
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),root=path.resolve(__dirname,'..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'countercharm-'));
const patch=path.join(root,'evidence/production/spells/overnight/countercharm/integration.patch');
function stage(){
 const files=['campaign/spell-session.cjs','campaign/spell-world/continuity.cjs','game/optional-rules.js'];
 for(const f of files)fs.cpSync(path.join(root,f),path.join(tmp,f));
 if(!fs.readFileSync(path.join(tmp,files[0]),'utf8').includes('countercharmFor'))
   execFileSync('patch',['--batch','--forward','--fuzz=0','-p1','-i',patch],{cwd:tmp,stdio:'inherit'});
 for(const f of files.slice(0,2)){
   const id=path.join(root,f),m=new Module(id,module);
   m.filename=id;m.paths=Module._nodeModulePaths(path.dirname(id));require.cache[id]=m;
   m._compile(fs.readFileSync(path.join(tmp,f),'utf8'),id);m.loaded=true;
 }
}
function run(){
 stage();
 const library=require('./spell-source-join.cjs'),{derive}=require('../campaign/spell-access.cjs');
 const {open}=require('../campaign/session-journal40.cjs'),{connect}=require('../campaign/spell-reader.cjs');
 const rules=createHash('sha256').update(fs.readFileSync(patch)).update(fs.readFileSync(require.resolve('../campaign/countercharm10.cjs'))).digest('hex');
 const Timing=require('../game/spell-timing.js'),C=require('../campaign/spell-engine/conditions.cjs');
 const {attach}=require('../campaign/spell-world/encounter.cjs'),{reader}=require('../campaign/spell-world/continuity.cjs');
 const prefs={v:1,revision:3,values:{countercharm:true}};
 const cells=Array.from({length:8},(_,q)=>({q,r:0,z:0}));
 const links=cells.slice(1).map((to,i)=>({from:cells[i],to,spread:true,walk:false,feet:10}));
 const effect=(spell,condition,n)=>({spell,condition,conditionId:'source-'+n,instance:n,target:'ally',
   caster:'guardian',start:0,until:60,concentration:false});
 const profile=(actor,cls,level)=>derive(library,{actor,cls,level,mods:{cha:2,int:3}});
 const unit=(q,team='ally')=>({kind:'creature',team,position:cells[q],place:'hall',canSee:false,
   hp:10,maxHp:10,conditions:[],conditionImmunities:[]});
 const mark=(kind,id=kind)=>({kind,id,magical:false});
 function fixture(mode,cls,level){
   const units={hero:unit(0),ally:unit(6),guardian:{...unit(7,'enemy'),hidden:true,conditions:[mark('charmed')]}};
   units.ally.conditions.push(mark('poisoned'),mark('charmed'));
   const state={context:mode,clock:0,sceneStamp:'scene.1',revision:1,turn:Timing.start('hero'),
     units,places:{hall:{authorized:true,cells,links}},casters:{hero:profile('hero',cls,level),ally:profile('ally','paladin',6)},
     effects:[effect('hypnotic-pattern','charmed',1),effect('cause-fear','frightened',2),
       effect('phantasmal-killer','frightened',3)]};
   const frame={mode,actor:'hero',units,foeIds:['guardian'],actions:1,source:'hall',round:1};
   return structuredClone({state,frame});
 }
 const proof=(s,actor)=>({v:1,ruleEffects:1,reviewed:true,rulePreferences:prefs,party:['hero','ally'],
   stamp:s.sceneStamp,actor,revision:s.revision,place:'hall',paths:{hero:[cells[0]],ally:cells.slice(0,7)}});
 const options={library,candidates:()=>[],countercharmFor:proof,geometryFor:()=>assert.fail('no sight query')};
 const host=reader(options),off=reader({...options,countercharmFor:null});
 const shown=(s,r=host)=>r.menu({state:s,revision:0},'test');
 const preview=s=>shown(s).actions.length;
 const {state,frame}=fixture('board','bard',6),s=attach(state,frame);
 const song=require('../campaign/countercharm10.cjs').bind(proof);
 for(const cls of ['bard','paladin','wizard'])for(const level of [5,6,7]){
   const n=structuredClone(s);
   n.casters.hero=profile('hero',cls,level);
   assert.equal(song.rows(n).length,Number(cls!=='wizard'&&level>=6));
 }
 const alt=(changes)=>reader({...options,countercharmFor:(...args)=>({...proof(...args),...changes})});
 const disabled=alt({rulePreferences:{...prefs,values:{countercharm:false}}});
 assert.deepEqual(shown(s,disabled).actions,shown(s,off).actions);
 assert.equal(shown(s,disabled).stamp,shown(s,off).stamp);
 for(const change of [{actor:'ally'},{ruleEffects:0},{v:0},{reviewed:false},{revision:2},{stamp:'old'},
   {paths:{}},{party:['hero']},{party:['hero','guardian']}]){
   assert.equal(shown(s,alt(change)).actions.length,0);
 }
 const silenced=q=>({spell:'silence',caster:'guardian',target:'guardian',anchor:true,instance:10,
   surface:{place:'hall',cells:[cells[q]]},until:90,concentration:true});
 for(const change of [
   n=>n.units.ally.team='neutral',n=>n.units.ally.team='enemy',n=>n.units.ally.canHear=false,
   n=>n.units.ally.conditions.push(mark('deafened')),n=>n.units.hero.canSpeak=false,
   n=>n.places.hall.links[2].spread=false,n=>n.effects.push(silenced(3)),n=>n.effects.push(silenced(0)),
   n=>n.units.ally.conditions.push(mark('frightened','source-2')),
   n=>n.turn.actions=n.encounter.actions=0,n=>n.units.hero.conditions.push(mark('stunned')),
   n=>n.units.ally.position=cells[7],n=>{n.units.ally.conditions=[];n.effects=[]}
 ]){
   const n=structuredClone(s);change(n);assert.equal(song.rows(n).length,0);
 }
 const self=structuredClone(s);self.units.ally.position=cells[7];self.units.hero.conditions.push(mark('frightened'));
 const nearer=song.execute(self,song.rows(self)[0].command);
 const after=song.execute(nearer,song.rows(nearer)[0].command);
 assert.equal(after.units.hero.conditions.length,0);
 assert.deepEqual(after.units.ally,self.units.ally);assert.deepEqual(after.effects,self.effects);
 const switched=structuredClone(s);switched.turn=Timing.next(s.turn,'ally');
 switched.encounter.actor='ally';assert.equal(song.rows(switched).length,0);
 const current=shown(s),choice=current.resolve(current.stamp,current.actions[0].id);
 assert.throws(()=>host.execute(s,{...choice,target:'guardian'}));
 const pending=host.execute(s,choice);
 assert.deepEqual(pending.turn,s.turn);
 const changed=alt({rulePreferences:{...prefs,revision:4}});
 assert.notEqual(shown(s,changed).stamp,current.stamp);
 assert.deepEqual(shown(pending,changed).actions.map(a=>a.verb),['cancel']);
 const confirm=shown(pending),yes=confirm.resolve(confirm.stamp,confirm.actions[0].id);
 assert.throws(()=>changed.execute(pending,yes));
 const no=confirm.resolve(confirm.stamp,confirm.actions[1].id);
 assert.deepEqual(host.execute(pending,no),s);
 assert.throws(()=>host.execute(s,yes));
 const sample=[];
 for(const [mode,cls] of [['room','bard'],['board','paladin']]){
   const f=fixture(mode,cls,6),play=(mode==='board'?'1':'2').repeat(32);
   const folder=path.join(tmp,'store-'+mode);
   let db;
   const restart=()=>{
     db?.close();db=open(folder);
     return connect({...f,play,store:db,options,rules,draw:()=>assert.fail('no roll')});
   };
   try{
     let w=restart(),v=w.start();
     const tap=(view,i,op)=>({revision:view.revision,operation:String(op).padStart(32,'0'),actor:view.actor,
       stamp:view.stamp,id:view.actions[i].id});
     const q=tap(v,0,1);
     assert.throws(()=>w.choose({...q,actor:'ally'}));
     const review=w.choose(q);
     w=restart();assert.deepEqual(w.view(),review);
     const commit=tap(review,0,2);
     assert.throws(()=>w.choose({...commit,stamp:q.stamp}));
     const done=w.choose(commit),live=w.snapshot();
     w=restart();assert.deepEqual(w.choose(commit),done);
     assert.throws(()=>w.choose({...commit,operation:'4'.repeat(32)}));
     assert.deepEqual(w.snapshot(),live);
     const r=live.state,t=C.traits(r,'ally');
     assert.equal(live.changes[mode==='board'?'action':'used'],mode==='room');
     assert.equal(r.clock,0);assert.deepEqual(r.casters,f.state.casters);
     assert.deepEqual(r.turn,{...f.state.turn,actions:0});
     assert.deepEqual(r.units.guardian,f.state.units.guardian);
     assert(!C.traits(f.state,'ally').canAct&&!C.traits(f.state,'ally').canMove);
     assert(t.canAct&&t.canMove&&!t.frightened&&t.poisoned);
     assert.deepEqual(r.effects.map(e=>[e.spell,e.condition]),[['phantasmal-killer',undefined]]);
     assert.deepEqual(r.units.ally.conditions,[mark('poisoned')]);
     const next=structuredClone(r);delete next.encounter;next.context='field';
     next.turn=Timing.next(next.turn,'ally');assert(!C.traits(next,'ally').frightened);
     next.units.ally.conditions.push(mark('frightened','fresh'));assert(C.traits(next,'ally').frightened);
     assert(!JSON.stringify([v,review,done]).match(/guardian|source-|ally|hall|paths/));
     sample.push([v,review,done]);
   }finally{db?.close()}
 }
 assert.deepEqual(sample[0].map(x=>x.actions),sample[1].map(x=>x.actions));
 console.log('PASS both class thresholds, room/board, sound and privacy, stale, cancel, duplicate, two cold journals, 4 linked/sheet conditions cleared, 1 action');
 return sample;
}
if(require.main===module){try{run()}finally{fs.rmSync(tmp,{recursive:true,force:true})}}
else module.exports={run,tmp};
