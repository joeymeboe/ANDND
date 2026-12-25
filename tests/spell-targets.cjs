'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const T=require('../game/spell-targets.js');
const {Square}=require('../campaign/game-runtime.cjs');
const doc=require('../campaign/square.json');
const p=(q,r,z=0)=>({q,r,z});
const actor=(id,position,team='enemy',kind='creature')=>({id,position,team,kind});
const hero=position=>actor('hero',position,'ally');
const clear={clear:true,visible:true,cover:0};
const wall={clear:false,visible:false,cover:Infinity};
const visible=()=>true;
const creature={kind:'creature',range:20};
const point={kind:'point',range:20};
const centered=(shape,size,more={})=>({...point,area:{shape,size,...more}});
function board(units){
  const map=Square.map(doc).get('yard');
  assert(map.measurement);
  const cells=map.cells.filter(c=>!c.block).map(c=>p(c.q,c.r));
  const b={units:Object.fromEntries(units.map(u=>[u.id,{id:u.id,...u.position}]))};
  return {entities:units,cells,known:visible,knownPoint:visible,ray:(a,t)=>map.sight(b,a,t)};
}
const areaCells=Array.from({length:49},(_,i)=>p(i%7-3,Math.floor(i/7)-3));
const field=()=>({entities:[hero(p(0,0)),actor('ally',p(1,0),'ally'),actor('near',p(2,0)),
  actor('far',p(3,1)),actor('box',p(1,1),'neutral','object')],cells:areaCells,ray:()=>clear,
  known:visible,knownPoint:visible});
const query=(scene,spec,targets=[],at)=>T.query(scene,'hero',spec,targets,at);
const rejects=(...args)=>assert.throws(()=>query(...args),/^Error: Invalid spell target\.$/);

test('Beacon Watch range, allegiance, self, object, point and order',()=>{
  const scene=board([hero(p(...doc.start.hero)),actor('ally',p(...doc.start.ally),'ally'),
    actor('guardian',p(...doc.encounter.at)),actor('book',p(2,4),'neutral','object')]);
  assert.deepEqual(query(scene,{kind:'self',range:0}),{ids:['hero'],cells:[],cover:[0]});
  assert.deepEqual(query(scene,{...creature,team:'enemy'},['guardian']).ids,['guardian']);
  rejects(scene,{...creature,range:19},['guardian']);
  rejects(scene,{...creature,team:'ally'},['guardian']);
  rejects(scene,creature,['book']);
  rejects(scene,{...creature,team:'other'},['hero']);
  assert.deepEqual(query(scene,{kind:'object',range:5},['book']).ids,['book']);
  assert.deepEqual(query(scene,{kind:'either',range:5,min:2,max:2},['book','ally']).ids,['book','ally']);
  assert.deepEqual(query(scene,point,[],{q:3,r:1}).cells,[p(3,1)]);
  rejects(scene,point,[],p(3,1,1));
  rejects(scene,point,[],p(1,4));
});
test('measured cover, wall, grazing corner and changed occupancy',()=>{
  function across(a,b,between=[]){
    return query(board([hero(p(...a)),actor('guard',p(...b)),...between]),creature,['guard']).cover;
  }
  assert.deepEqual(across([1,3],[1,1]),[2]);
  assert.deepEqual(across([4,4],[4,2]),[5]);
  assert.deepEqual(across([1,5],[0,4]),[0]);
  assert.throws(()=>across([2,5],[0,3]),/Invalid spell target/);
  assert.deepEqual(across([2,5],[2,2]),[0]);
  assert.deepEqual(across([2,5],[2,2],[actor('guard2',p(2,3))]),[2]);
});
test('elevation, obscurity, blocked path and explicit scene review',()=>{
  const s=field();
  s.cells=[...s.cells,p(1,1,3),p(1,1,4)];
  s.entities.push(actor('high',p(1,1,3)));
  const cast={...creature,range:15};
  assert.deepEqual(query(s,cast,['high']).ids,['high']);
  rejects(s,{...cast,range:14},['high']);
  s.ray=()=>({...clear,visible:false});
  rejects(s,cast,['high']);
  assert.deepEqual(query(s,{...cast,sight:false},['high']).ids,['high']);
  s.ray=()=>wall;
  rejects(s,{...cast,sight:false},['high']);
  rejects(s,{...point,sight:false},[],p(1,1));
  s.ray=()=>undefined;
  rejects(s,cast,['high']);
  s.ray=()=>clear;
  s.known=()=>false;
  rejects(s,{...cast,sight:false},['high']);
  s.knownPoint=()=>false;
  rejects(s,point,[],p(0,0));
});
test('split, repeated and linked selections re-read positions without spending',()=>{
  const s=field(),a={...creature,min:3,max:3};
  const shots=['near','near','far'];
  rejects(s,a,shots);
  assert.deepEqual(query(s,{...a,repeat:true},shots).ids,shots);
  rejects(s,a,['near','far']);
  const chain={...a,range:5,link:{from:'previous',range:5,sight:false}};
  const path=['ally','near','far'];
  const before=structuredClone(s.entities);
  assert.deepEqual(query(s,chain,path).ids,path);
  rejects(s,{...chain,link:{...chain.link,from:'first'}},path);
  rejects(s,chain,[...path].reverse());
  assert.deepEqual(s.entities,before);
  s.ray=(a,b)=>a.q===1&&b.q===2?wall:clear;
  rejects(s,chain,path);
  s.ray=()=>clear;
  s.entities.find(x=>x.id==='near').position=p(2,3);
  rejects(s,chain,path);
});
test('hand-marked area masks match square-board conventions and heights',()=>{
  const s=field();
  const cells=(shape,size,extras)=>query(s,centered(shape,size,extras),[],p(0,0)).cells;
  const direction={q:1,r:0};
  const square=[p(-1,-1),p(0,-1),p(1,-1),p(-1,0),p(0,0),p(1,0),p(-1,1),p(0,1),p(1,1)];
  assert.deepEqual(cells('sphere',5),square);
  assert.deepEqual(cells('cube',10),[p(0,0),p(1,0),p(0,1),p(1,1)]);
  assert.deepEqual(cells('line',15,{direction}),[p(1,0),p(2,0),p(3,0)]);
  assert.deepEqual(cells('cone',15,{direction}),[p(3,-1),p(1,0),p(2,0),p(3,0),p(2,1),p(3,1)]);
  assert.deepEqual(cells('front-cube',15,{direction}),[
    p(1,-1),p(2,-1),p(3,-1),p(1,0),p(2,0),p(3,0),p(1,1),p(2,1),p(3,1)]);
  s.cells=[...s.cells,p(0,0,-1),p(0,0,1),p(0,0,2)];
  assert.deepEqual(cells('cylinder',5,{height:10}),[...square,p(0,0,1)]);
  assert.deepEqual(cells('sphere',5),[...square,p(0,0,-1),p(0,0,1)]);
});
test('area follows reviewed rays from origin and preserves host-only victims',()=>{
  const s=field(),at=p(1,0),a=centered('sphere',10);
  s.known=(_,k)=>k!=='near';
  s.knownPoint=(_,c)=>c.q<2;
  s.ray=(from,to)=>from.q===1&&to.q===3?wall:clear;
  const full=query(s,a,[],at);
  assert.deepEqual(full.ids,['hero','ally','near']);
  assert(!full.cells.some(c=>c.q===3));
  assert(full.cells.some(c=>c.q===2));
  assert.deepEqual(query(s,{...a,team:'enemy'},[],at).ids,['near']);
  assert.deepEqual(query(s,centered('sphere',10,{kind:'object'}),[],at).ids,['box']);
  const safe=T.preview(s,'hero',a,[],at);
  assert.deepEqual(safe.ids,['hero','ally']);
  assert(!safe.cells.some(c=>c.q>=2));
  assert.deepEqual(Object.keys(safe),['ids','cells']);
  s.entities=s.entities.filter(u=>u.id!=='near');
  assert.deepEqual(T.preview(s,'hero',a,[],at),safe);
  assert.deepEqual(query(s,a,[],at).ids,['hero','ally']);
  rejects(s,a,['ally'],at);
});
test('invalid requests fail closed and a classic script gives the same result',()=>{
  const s=field();
  for(const value of [null,'hero',['unknown'],['__proto__'],['hero','ally'],[],[{}]])rejects(s,creature,value);
  for(const v of [p(0.5,0),p(0,NaN),p(0,0,null),{q:0,r:0,cost:0},p(10000,10000)])rejects(s,point,[],v);
  for(const spec of [{...point,range:-1},centered('unknown',5),centered('line',10,{direction:{q:1,r:1}}),
    centered('cylinder',10),centered('cone',10),centered('cube',7)])rejects(s,spec,[],p(0,0));
  rejects({...s,cells:[...s.cells,s.cells[0]]},creature,['ally']);
  rejects({...s,entities:[...s.entities,s.entities[0]]},creature,['ally']);
  rejects({...s,ray:null},creature,['ally']);
  rejects(s,{...creature,attack:99},['ally']);
  assert.throws(()=>T.query(s,'wrong',creature,['ally']),/Invalid spell target/);
  const js=readFileSync(require.resolve('../game/spell-targets.js'),'utf8');
  const classic=vm.runInNewContext(js+'\n;SpellTargets');
  assert.equal(JSON.stringify(classic.query(s,'hero',creature,['near'])),JSON.stringify(query(s,creature,['near'])));
});
