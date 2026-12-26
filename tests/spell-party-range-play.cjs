'use strict';
// A normal level-one Cleric and companion. No save writes, network,
// invented sheet balances, patched transport or test position setters.
const A=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {Characters:C}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
const {generation}=require('../campaign/offline/pack/read.cjs');
const sync=require('../campaign/offline/sync/engine.cjs');
const M=require('../campaign/offline/sync/phone.cjs');
const {route}=require('./open-world-journey.cjs');
const digest=x=>createHash('sha256').update(x).digest('hex');
const same=(a,b)=>String(a)===String(b);
const play='8'.repeat(32);
const selection=a=>a.op==='ability'&&a.target.id==='sanctuary'&&a.target.target==='ally'&&a.target.amount===1;

function journey(prior=false){
  const d=K.defaults('cleric');
  d.picks['class-prepared'][0]='sanctuary';
  const draft=K.party(K.adjust(d),{...K.defaults('fighter'),name:'Pip'});
  const reader=()=>require('../campaign/dm-house43.cjs').open();
  const width=390,seed=7;
  let dm,phone,engine,cp,raw=null,n=0;
  const store={read:()=>raw,write:(id,old,next)=>{A.equal(id,play);A.equal(old,raw);raw=next}};
  function connect(){
    dm=reader();phone=M.open({dm,generation,store});engine=sync.bind(dm,generation);
  }
  function commit(q){
    const request={play,width,operation:(++n).toString(16).padStart(32,'0'),...q};
    cp=phone.commit(request);
    return request;
  }
  function verify(){
    const head=cp.snapshot.head,fingerprint=cp.digest,queue=digest(raw);
    connect();cp=phone.checkpoint(play);engine.inspect(cp);
    A.equal(cp.digest,fingerprint);A.equal(cp.snapshot.head,head);A.equal(digest(raw),queue);
  }
  const live=()=>cp.snapshot.state.play,actor=()=>live().members.hero,other=()=>live().members.ally;
  const choices=()=>dm.scene(engine.inspect(cp).state).actions;
  function choose(match,auto=true){
    const row=choices().find(typeof match==='string'?a=>a.op===match:match);
    A(row,'Missing legal choice');
    const request=commit({op:'choose',stamp:engine.inspect(cp).stamp,choice:row.id,routine:0});
    if(auto&&live().pending)choose('confirm');
    return request;
  }
  connect();
  commit({op:'new',seed,draft});
  choose('follow');choose('go');choose(a=>a.destination==='street');
  A(choices().some(selection),'adjacent ally');
  const node=require('../campaign/shared-world/index.cjs').catalog().nodes[actor().place];
  const from=actor().position;
  // First walk together to the nearest straight, seven-square stretch.
  // Locate it solely from the measured street, before querying offers.
  const queue=[from],seen=new Set([String(from)]);
  let path,parked;
  search:for(const spot of queue){
    for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
      let p=spot;const run=[];
      for(let j=1;j<=6;j++){
        const q=[p[0],p[1]+dx,p[2]+dy];
        if(!node.byAt.get(String(p)).neighbors.some(u=>same(u,q)))break;
        run.push(q);p=q;
      }
      if(run.length===6&&node.sight?.(spot,p)!==false){
        path=run;parked=spot;break search;
      }
    }
    for(const p of node.byAt.get(String(spot)).neighbors)if(!seen.has(String(p))){
      seen.add(String(p));queue.push(p);
    }
  }
  A(path,'No measured approach');
  const walk=p=>choose(a=>a.op==='step'&&same(a.target,p));
  const approach=route(node,from,parked);
  for(const xy of approach)walk(node.at(xy));
  walk(path[0]);A.deepEqual(other().position,parked);choose('stay');
  for(const p of path.slice(1))walk(p);
  A.deepEqual(other().position,parked);
  A.equal(5*Math.max(...actor().position.slice(1).map((x,i)=>Math.abs(x-parked[i+1]))),30);
  const start=raw,available=choices().find(selection);
  A.equal(!!available,!prior);
  A(!choices().some(a=>a.op==='ability'&&a.target.target==='ally'&&['guidance','cure-wounds'].includes(a.target.id)));
  const routeProof={head:cp.snapshot.head,queue:digest(raw),checkpoint:cp.digest,
    steps:approach.length+path.length,distance:30,revision:live().revision,ward:!!available};
  verify();A.equal(choices().some(selection),!prior);
  if(prior)return {result:routeProof};
  A(available.label.includes('Pip'));
  const balance=live().sheets.hero.slots[0],clock=live().clock,positions=JSON.stringify([actor().position,other().position]);
  const untouched=()=>{
    A.equal(live().sheets.hero.slots[0],balance);A.equal(live().clock,clock);
    A(!live().buffs?.some(b=>b.spell==='sanctuary'));
  };
  choose(selection,false);A(live().pending);untouched();choose('cancel');untouched();
  choose(selection,false);untouched();verify();A(live().pending);untouched();
  const confirm=choose('confirm'),paid=raw;
  const applied=()=>{
    A.equal(live().sheets.hero.slots[0],balance-1);A.equal(live().clock,clock+6);
    A.deepEqual(live().buffs.filter(b=>b.spell==='sanctuary'),[
      {spell:'sanctuary',caster:'hero',target:'ally',left:9}]);
    A.equal(JSON.stringify([actor().position,other().position]),positions);
    A(!choices().some(selection));
  };
  applied();verify();applied();
  cp=phone.commit(confirm);A.equal(digest(raw),digest(paid));applied();
  A.throws(()=>phone.commit({...confirm,operation:'f'.repeat(32)}));
  A.equal(digest(raw),digest(paid));applied();
  return {start,paid,dm,result:{...routeProof,paidRevision:live().revision,paidHead:cp.snapshot.head,slotSpent:1,
    seconds:6,roundsLeft:9,retainedPositions:true,cancelled:true,reopened:true,duplicateSafe:true}};
}
function main(prior=false){console.log(JSON.stringify(journey(prior).result,null,2))}
module.exports={journey,main};
if(require.main===module)main(process.argv.includes('--prior'));
