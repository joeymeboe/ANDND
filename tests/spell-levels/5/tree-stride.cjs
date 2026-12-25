'use strict';
const {assert,setup,paid,point:p,cold}=require('../../dm-spell-instant.cjs');
const {hash}=require('../../spell-world/knowledge.cjs');
const stride=require('../../../campaign/spell-world/stride.cjs');
const h=require('../../../campaign/spell-levels/5/tree-stride.cjs');
const eq=assert.deepStrictEqual;
function cast(k,rank,mode){
  const f=setup(h,k,rank,mode),{s,q}=f;
  q.targets=[];q.decision='opaque';
  Object.assign(s.localChoice,{place:'room',kind:'self'});
  const site=s.places.room;
  for(const x of [101,102,103])site.cells.push(p(x));
  for(const [a,b] of [[101,102],[102,101]])site.links.push({from:p(a),to:p(b),walk:true,spread:true,feet:5});
  const tree=(n,extra={})=>({position:p(n),species:'oak',size:'large',living:true,accessible:true,exits:[p(n+1)],...extra});
  site.grove={complete:true,stamp:s.sceneStamp,authorized:true,trees:{
    home:tree(1,{exits:[p(0),p(2)],known:[k]}),ash:tree(5,{species:'ash'}),
    sapling:tree(9,{size:'small'}),far:tree(103),stump:tree(11,{living:false}),target:tree(101)}};
  s.units[k].size='medium';s.areas={};s.roundNo=1;s.turnNo=2;
  return stride.begin(paid(f),k,30);
}
const event=(s,k)=>({revision:s.revision,stamp:s.sceneStamp,turn:s.turnSerial,round:s.roundNo,actor:k,
  place:'room',instance:2,reviewed:true,contactFree:true,origin:'home'});
const rows=[];
for(const k of ['hero','ally'])for(const rank of [5,6,7])for(const mode of ['board','field','room']){
  const x=cast(k,rank,mode),e=event(x,k),before=hash(x),a=h.enter(x,e);
  eq(hash(x),before);eq(a,h.enter(cold(x),e));eq(a.units[k].remaining,25);eq(a.stride.spent,5);
  eq(a.treeKnowledge,{[k]:[{place:'room',locations:[p(9),p(11),p(101)]}]});
  const exit={...event(a,k),destination:'target',position:p(102)};
  const out=h.exit(a,exit);eq(out,h.exit(cold(a),exit));eq(out.casters,x.casters);
  eq(out.units[k].position,p(102));eq(out.units[k].remaining,20);eq(out.stride.spent,10);
  assert(!out.travelPending);assert.throws(()=>h.exit(out,exit));
  rows.push({actor:k,mode,rank,digest:hash(out)});
  if(rank!==5||mode!=='field')continue;
  const back=h.exit(a,{...exit,destination:'home',position:p(0)});
  assert.throws(()=>h.enter(back,event(back,k)));assert.throws(()=>h.enter(a,event(a,k)));
  back.roundNo++;back.turnSerial++;assert(h.enter(back,event(back,k)).travelPending);
  const last=cold(x);last.stride.spent=25;
  const stayed=h.enter(last,e);assert(!stayed.travelPending);eq(stayed.units[k].remaining,0);eq(stayed.units[k].position,p(0));
  last.stride.spent=30;assert.throws(()=>h.enter(last,e));
  for(const [destination,n] of [['ash',6],['sapling',10],['far',102],['stump',12],['target',0]])
    assert.throws(()=>h.exit(a,{...exit,destination,position:p(n)}));
  for(const mutate of [s=>s.units.guardian.position=p(102),s=>s.places.room.grove.trees.target.living=false,
    s=>s.clock=60,s=>s.turnSerial++,s=>s.effects[0].suppressed=true,s=>s.places.room.grove.complete=false,
    s=>s.walls.block={place:'room',walk:true,edges:['101,0,0>102,0,0']} ]){
    const changed=cold(a);mutate(changed);assert.throws(()=>h.exit(changed,exit));
  }
  assert.throws(()=>h.enter(x,{...e,contactFree:false}));
}
console.log(JSON.stringify(rows));

