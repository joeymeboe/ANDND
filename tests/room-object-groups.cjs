'use strict';
// One disposable party. No journal, enrollment or provider. Pass --offline
// for a second comparison with the pinned worker and its static mesh cache.
const assert=require('node:assert/strict');
const campaign=name=>require('../campaign/'+name+'.cjs');
const {encode}=campaign('room-orbit'),{picks}=campaign('mapmaking/v2/runtime/projection');

// Rounded faces can vanish in the shell, or remove a whole piece. Bind
// the remaining triangles to the final (deliberately reversed) portal order.
const starts=[1,3,4],good=[[0,0,0],[0,1,0],[1,0,0]],bad=[[0,0,0],[.00001,0,0],[0,1,0]];
const orbit=encode([bad,bad,good,bad,good].map(points=>({points,material:'oak'})),[[0,0,0]],[],starts);
assert.deepEqual(starts,[0,1,1,2]);
const ids=['b','c','a'],choices=ids.map((placement,i)=>({id:'a'+i,label:'Action '+i,placement}));
const projection={surfaces:{ids,choices},visible:{pieces:ids.map(()=>({}))}};
const scene={placements:[{id:'a',kind:'cabinet'},{id:'b',kind:'chest'},{id:'c',kind:'hat'}]};
const portals=choices.map(a=>({label:a.label,choice:a.id,available:true,at:null})).reverse();
assert.deepEqual(picks(projection,scene,{orbit,portals},starts),[
 {label:'Cabinet',portals:[0],ranges:[[1,1]]},{label:'Chest',portals:[2],ranges:[[0,1]]}]);
assert(!picks(projection,scene,{orbit,portals},[0,1,1,3]));
assert(!picks(projection,scene,{portals},starts));
assert(!picks(projection,scene,{orbit,portals:portals.map(p=>({...p,available:false}))},starts));

const dm=campaign('dm-house43').open(),world=campaign('room-house43').open(dm);
const K=campaign('game-runtime').Characters.house43.creator,elf=cls=>K.adjust({...K.defaults(cls),origin:'Elf'});
const draft=K.party(elf('paladin'),elf('wizard')),width=390,base={width,play:'c'.repeat(32)};
const {generation}=campaign('offline/pack/read'),engine=campaign('offline/sync/engine').bind(dm,generation);
let cp=engine.entry(null,{...base,op:'new',seed:2,draft,operation:'0'.repeat(32)}).next;
function choose(match){
 const prior=cp,{stamp,view}=engine.inspect(cp),a=view.actions.find(match);
 assert(a);
 const q={...base,op:'choose',stamp,choice:a.id,routine:0,operation:(cp.revision+1).toString(16).padStart(32,'0')};
 cp=engine.entry(cp,q).next;
 return {prior,next:cp,q};
}
function frame(mode){
 const {state,view}=engine.inspect(cp);
 const house=world.present(state,{width,orbit:true},campaign('reply-limits').zeroTier);
 const session={...view,revision:state.play.revision,chart:house.chart};
 if(mode==='narrow'){
  // No visibility kernel and no automatic walk. The room must still
  // display both table choices without granting a movement route.
  const lookup=campaign('mapmaking/v2/release/catalog').lookup();
  const manual={...dm,walkGraph:s=>({...dm.walkGraph(s),manual:true})};
  const narrow=campaign('mapmaking/v2/runtime/index').open(manual,id=>{
   const row=lookup(id);
   return {...row,review:{...row.review,kernel:false}};
  });
  return narrow.frame(state,house,session,width,true,true);
 }
 return world.furnished(state,house,session,width,mode==='legacy'?true:2);
}
function check(f,expected){
 const used=new Set(),triangles=new Set();
 for(const {label,portals,ranges,...extra} of f.picks){
  assert.deepEqual(extra,{});
  assert(label.length<=64&&portals.length&&ranges.length);
  for(const i of portals){
   const p=f.portals[i];
   assert(p?.available&&p.at===null&&!used.has(i));
   used.add(i);
  }
  for(const [start,count] of ranges){
   assert(start>=0&&count>0&&start+count<=f.orbit.tri.length);
   for(let i=start;i<start+count;i++){assert(!triangles.has(i));triangles.add(i)}
  }
 }
 const table=f.picks.find(g=>g.label==='Dining table');
 assert.deepEqual(table?.portals.map(i=>f.portals[i].label)??[],expected);
}
function same(f,g){
 assert.deepEqual(g.picks,f.picks);
 assert.deepEqual(g.portals.map(p=>p.label),f.portals.map(p=>p.label));
 assert.deepEqual(g.orbit.tri,f.orbit.tri);
}

const rooms=campaign('dm-house-sources43').sources().rules.rooms;
let entry;
for(const name of ['Portico','Foyer','Main hall','Dining room']){
 const id=dm.scene(engine.inspect(cp).state).actions.find(a=>a.verb==='go'&&rooms[a.destination].name===name).id;
 entry=[choose(a=>a.id===id),choose(a=>a.verb==='confirm')];
}
const both=['Take crystalware','Take silverware'],initial=cp,full=frame();
check(full,both);
same(full,frame());
const legacy=frame('legacy');
assert(legacy.orbit&&!legacy.picks);
choose(a=>a.label==='Step east');
choose(a=>a.label==='Step north');
const narrow=frame('narrow');
check(narrow,both);
assert(narrow.picks.some(g=>g.label==='Paneling'));
assert(!narrow.walk.routes.length);
cp=initial;
choose(a=>a.label===both[0]);
choose(a=>a.verb==='confirm');
const spent=frame(),step=choose(a=>a.label==='Step east'),moved=frame();
check(spent,both.slice(1));
check(moved,both.slice(1));
choose(a=>a.label===both[1]);
choose(a=>a.verb==='confirm');
const cleared=frame();
check(cleared,[]);

if(process.argv.includes('--offline')){
 const shell={},options={graphics:true,orbit:2,routine:false};
 require('node:vm').compileFunction(campaign('offline/runtime/bundle').build(),['globalThis'])(shell);
 const {bytes,manifest}=campaign('offline/pack/index').compile();
 const app=shell.HouseRuntime.install(new Uint8Array(bytes),manifest);
 const {digest}=campaign('offline/sync/common');
 let raw;
 const phone=app.sync({generation,store:{read:()=>raw,write(){assert.fail('Unexpected save')}}});
 for(let i=0;i<2;i++){
  for(const [history,expected] of [[entry,full],[[step],moved]]){
   const local=history[0].prior;
   const data={play:base.play,local,base:null,queue:[],offset:0,part:null,seen:[],reports:[],backups:[],conflict:null};
   raw=JSON.stringify({data,seal:digest(data)});
   const batch=phone.begin(base.play);
   try{
    assert.throws(()=>phone.arrival(batch,1,options));
    for(const {q} of history)phone.play(q,options);
    const n=history.length;
    assert.equal(batch.edge(n).next.digest,history.at(-1).next.digest);
    const finish=phone.arrival(batch,n,options);
    assert.equal(finish.frame.vector,1);
    same(expected,finish.frame);
   }finally{batch.close()}
  }
 }
 for(const [snapshot,f] of [[initial,full],[step.prior,spent],[cp,cleared]])same(f,app.resume(snapshot,width,options).frame);
 app.close();
}
console.log('PASS visible groups, full room with manual movement, both takes, spent actions and legacy frame');
if(require.main!==module)module.exports={full,narrow,spent,cleared};
