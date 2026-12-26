'use strict';
// Saved rule markers belong to the history, never to a player command.
// Prove each rule transition uses just the verified two-choice suffix.
const A=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const api=n=>require(path.resolve('campaign',n+'.cjs'));
// The worker's only mechanism for observing the rule reader is accepting
// its WeakMap. Use exactly that public build transformation in this test.
const url=pathToFileURL(path.resolve('campaign/dm-house43.cjs')).href;
const from='function open(){return reader(new WeakMap())}';
const to='function open(records=new WeakMap()){return reader(records)}';
const build=fs.readFileSync(path.resolve('campaign/offline/runtime/bundle.cjs'),'utf8');
A(build.includes("'"+from+"'")&&build.includes("'"+to+"'"));
let observed=false;
require('node:module').registerHooks({load(id,ctx,next){
 const out=next(id,ctx);if(id!==url)return out;
 A(out.source.includes(from));observed=true;
 return {...out,source:out.source.replace(from,to)};
}});
function openObserver(){
 const modules={'node:util':require('node:util'),'campaign/offline/pack/read.cjs':{},
   'campaign/offline/pack/format.cjs':{},'campaign/offline/pack/worker.cjs':{bindFiles:()=>({})}};
 for(const key of ['dm-house43','roll-public','combat-feedback','room-house43','session-desktop40',
    'reply-limits','offline/sync/engine','magic-map-reply','game-runtime'])modules['campaign/'+key+'.cjs']=api(key);
 const runtime=api('offline/runtime/entry')({},{},{},()=>({Buffer,modules}));
 return runtime.open({files:{},generation});
}
const {fixture}=require(path.resolve('tools/architecture_audit/code/journey54.cjs'));
const K=api('game-runtime').Characters.house43.creator;
const generation='e'.repeat(64);
const check=[];
function exercise(marker){
 const worker=openObserver(),dm=worker.dm,events=[];
 const life='exp-mastery-of-life-and-death';
 const mage=(disciplines,extra={})=>K.adjust({...K.defaults('mystic'),...extra,picks:{
  'mystic-order':[disciplines===life?'faceless':'exorcist'],'mystic-disciplines':[disciplines],
  ...(marker==='rosterTargets'?{'mystic-bonus':['exp-mastery-of-stars']}:{})}});
 let seed,partyBuild,mode,key;
 if(marker==='rosterCon'){
  seed=2;
  partyBuild=K.party(mage(life,{origin:'Elf'}),K.adjust({...K.defaults('paladin'),origin:'Elf'}));
  mode='exp-energy-drain';key=0;
 }else if(marker==='rosterTargets'){
  seed=7;
  const rogue=K.defaults('rogue');rogue.picks['bg-tool-replacement']=['smith'];
  partyBuild=K.party(rogue,mage(life,{origin:'Elf'}));
  mode='exp-solar-flare';key=1;
 }else{
  seed=7;
  partyBuild=K.party(mage('exp-mastery-of-time'),K.defaults('pugilist'));
  mode='exp-borrowed-time';key='ally';
 }
 const f=fixture({seed,partyBuild},dm);
 f.train();
 if(marker==='rosterTargets'){
  // Focused path from tests/mystic-targets.cjs.
  const go=id=>f.reach('mine-'+id);
  go('den-patrol-sneak');go('den-vault-pick');A(f.state.play.journey.flags.unlocked);
  go('powder');require(path.resolve('tools/architecture_audit/code/route54.cjs')).resolve(f);
  go('cistern');go('cistern-dies-salvage');
  for(const step of ['fill5','pour5','empty3','pour5','fill5','pour5','place5'])go('cistern-basin-'+step);
  go('smith');go('smith-construct-signal');
  for(let i=0;f.state.play.actor!=='ally'&&i<6;i++)f.act(f.offers().find(v=>['end','decline'].includes(v.target?.action)));
 }else f.reach('mine-den-patrol-charge');
 const offer=f.offers().find(c=>c.target?.mode===mode&&c.target.key===key);
 A(offer,marker);
 // An independent sibling with an irrelevant legacy setting shares the
 // verified base but has no way to populate the worker's hot suffix.
 const sibling=marker==='economy58'?dm.withPriorCon(x=>x):dm.withPriorEconomy(x=>x);
 const pending=sibling.choose(f.state,{id:offer.id,head:dm.head(f.state)});
 const live=sibling.choose(pending,{id:sibling.scene(pending).actions.find(c=>c.op==='confirm').id,head:sibling.head(pending)});
 A.equal(live.play.history.at(-1)[marker],1);
 const n=f.state.play.revision;
 A.equal(live.play.revision,n+2);
 const head=sibling.head(live);
 A(!worker.hasHead(live.play.play,head));
 globalThis.resumeProgress=(...q)=>events.push(q);
 try{
  A.deepEqual(dm.restore(structuredClone(live),head),live);
  A.deepEqual(events,[[11,2,n,n+2],[11,2,n+1,n+2],[11,2,n+2,n+2],[10,0,-1,n+2]]);
  check.push({marker,start:n,received:[n+1,n+2],cold:false});
 }finally{delete globalThis.resumeProgress;worker.close()}
}
for(const marker of ['rosterCon','economy58','rosterTargets'])exercise(marker);
A(observed);
console.log(JSON.stringify(check));
