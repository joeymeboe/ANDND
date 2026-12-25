'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {board,paid,advance,cold,p,seats,one}=require('./conjure-animals.cjs');
const {distance}=require('../../../campaign/spell-world/geometry.cjs');
const Raised=require('../../../campaign/spell-rulings/raised.cjs');
const rule=require('../../../campaign/spell-levels/3/animate-dead.cjs');
function select(f,targets,rank=f.q.rank,mode='animate'){
  const {state:s,q,proof:o}=f;
  q.rank=rank;q.revision=s.revision;q.targets.splice(0,q.targets.length,...targets);
  Object.assign(o,{rank,mode});
  return f;
}
function setup(r,k,rank,count){
  const f=board(r,k,rank),{state:s,proof:o,site,geometry:g}=f,u=s.units[k];
  const ghoul=r.id==='create-undead';
  const at=f.open.filter(v=>distance(u.position,v)<=10);
  const keys=Array.from({length:count},(_,i)=>{
    const key='body-'+i;
    s.units[key]={kind:'object',origin:'source-'+i,position:at[i],place:u.place,occupies:false,
      remains:ghoul||i%2?'corpse':'bones',authorized:true,humanoid:true,size:i%2?'small':'medium'};
    g.observers[k].ids.push(key);
    return key;
  });
  if(ghoul){
    site.nights={moon:{reviewed:true,start:0,end:40000}};o.night='moon';
    const item=(type,copper=0,quantity=1)=>({id:type,type,owner:k,copper,quantity});
    s.casters[k].components.items=[item('grave-dirt-pot'),item('brackish-water-pot'),item('black-onyx',15000,count)];
  }
  f.keys=keys;
  return select(f,keys);
}
function ev(s,f,targets=f.keys){
  return {actor:f.q.actor,spell:f.q.id,targets,stamp:s.sceneStamp,revision:s.revision,reviewed:true,order:'guard'};
}
function orders(f,out,feet){
  const target=f.keys[0],instance=out.raised[target].instance,k=f.q.actor;
  const e=ev(out,f),cmd=Raised.command(cold(out),e);eq(cmd.turn.bonus,false);
  eq(cmd.turn.actions,out.turn.actions);eq(cmd,Raised.command(out,e));
  assert(f.keys.every(x=>cmd.raised[x].order==='guard'));
  assert.throws(()=>Raised.command(cmd,ev(cmd,f)));
  const step=(x,turn,complete=false)=>({...ev(x,f),instance,target,turn,complete});
  eq(Raised.turn(out,step(out,1)).lastRaisedTurn.order,'defend');
  const pos=cmd.units[target].position;
  const first=Raised.turn(cmd,{...step(cmd,1),path:[p(pos.q,2)],open:true});
  eq(first.lastRaisedTurn.order,'guard');eq(first.units[target].remaining,out.units[target].speed-5);
  assert.throws(()=>Raised.turn(first,step(first,1)));
  const done=Raised.turn(first,step(first,2,true));eq(done.lastRaisedTurn.order,'guard');
  eq(Raised.turn(done,step(done,3)).lastRaisedTurn.order,'defend');
  const near=cold(out),u=near.units[k];
  near.units[target].position=p(u.position.q+feet/5,u.position.r);
  near.places.garden.cells.push({...near.units[target].position},p(u.position.q+feet/5+1,u.position.r));
  const alone=ev(near,f,[target]);eq(Raised.command(near,alone).turn.bonus,false);
  near.units[target].position.q++;assert.throws(()=>Raised.command(near,alone));
  near.units[target].position=pos;near.units[target].owner=f.other;
  assert.throws(()=>Raised.command(near,alone));
}
function lapse(f,out){
  const s=cold(out),k=f.keys[0];
  advance(s,86399);eq(Raised.reconcile(s).raised,s.raised);
  advance(s,1);assert.throws(()=>Raised.command(s,ev(s,f)));
  assert.throws(()=>Raised.reconcile(s));
  const rulings=Object.fromEntries(f.keys.map(k=>[k,{reviewed:true,team:'neutral',instance:s.raised[k].instance}]));
  const free=Raised.reconcile(s,rulings);
  assert(!free.raised&&!free.units[k].owner);eq(free.units[k].team,'neutral');eq(free.units[k].hp,s.units[k].hp);
  eq(Raised.reconcile(free),free);
}
// A new disposable scenario imports the earlier authentic raised bodies.
// Its fresh caster profile represents a reviewed later preparation. No rest
// scheduler, save or free recharge is inserted into the cast journal.
function reassert(f,rank){
  const {keys,engine,q}=f,k=q.actor;
  const ready=cold(f.state.casters[k]);
  const middle=Math.min(keys.length,q.id==='animate-dead'?9:4);
  f.state=paid(select(f,keys.slice(0,middle),7),60);
  if(middle<keys.length)f.state=paid(select(f,keys.slice(middle),5),60);
  f.state=Raised.command(f.state,ev(f.state,f));
  assert(keys.every(key=>f.state.raised[key].order==='guard'));
  advance(f.state,28800);
  f.state.casters[k]=ready;
  select(f,keys,rank,'reassert');
  const target=keys[0],s=f.state;
  s.units[target].hp--;
  const out=paid(f,60);eq(out.units,s.units);assert(out.last.local.reassert);
  eq(out.raised[target].order,'guard');eq(out.raised[target].until,out.clock+86400);
  assert(keys.every(key=>out.raised[key].instance===out.revision));
  const changed=cold(s);changed.raised[target].actor=f.other;assert.throws(()=>engine.quote(changed,q));
  const boundary=cold(s);boundary.raised[target].until=s.clock+60;
  const held=engine.commit(boundary,q,engine.quote(boundary,q),null,assert.fail);
  assert.throws(()=>engine.progress(held,held.revision,60,false,assert.fail));
  const moved=cold(s);moved.units[target].position=p(0,0);assert.throws(()=>engine.quote(moved,q));
  const stale=cold(s);stale.raised[target].spell='different';assert.throws(()=>engine.quote(stale,q));
  return out;
}
function run(){
  const records=[];
  for(const k of seats)for(const rank of one(rule.id).castRanks){
    const n=1+2*(rank-3),renewed=n+3;
    eq(rule.capacity(rank,'animate'),n);eq(rule.capacity(rank,'reassert'),renewed);
    const f=setup(rule,k,rank,n),s=paid(f,60);
    eq(s.effects,[]);eq(s.units[f.keys[0]].form,'skeleton');eq(s.units[f.keys[0]].hp,13);
    if(n>1){eq(s.units[f.keys[1]].form,'zombie');eq(s.units[f.keys[1]].hp,22)}
    orders(f,s,60);lapse(f,s);records.push([k,rank,'field','animate',n]);
    const g=setup(rule,k,rank,renewed);reassert(g,rank);records.push([k,rank,'field','reassert',renewed]);
  }
  for(const k of seats){
    const f=setup(rule,k,3,2),{state:s,engine,q,keys}=f;
    assert.throws(()=>engine.quote(s,q));select(f,keys,4);
    for(const edit of [x=>x.units[keys[0]].humanoid=false,x=>x.units[keys[0]].size='large',
      x=>x.units[keys[0]].origin=x.units[keys[1]].origin,x=>x.units[keys[0]].destroyed=true,
      x=>x.units.guardian.position=x.units[keys[0]].position,x=>x.casters[k].grants=[]]){
      const bad=cold(s);edit(bad);assert.throws(()=>engine.quote(bad,q));
    }
    select(f,[keys[1]],3);eq(paid(f,60).units[keys[1]].form,'zombie');
  }
  return {id:rule.id,records,maxAnimated:9,maxReasserted:12,commandFeet:60};
}
module.exports={run,setup,select,ev,orders,lapse,reassert};
if(require.main===module)console.log(JSON.stringify(run()));
