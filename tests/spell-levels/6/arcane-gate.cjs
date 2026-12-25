'use strict';
// Shared public fixture for the five measured surfaces. The actual authority,
// debit and journal perform every cast. Follow-ups remain host reducer tests.
const assert=require('node:assert/strict');
const {pay,grant,scene,none}=require('../../spell-world/authority.cjs');
const {p,setup,cold}=require('../../spell-world/travel.cjs');
const {grid,rail}=require('../../spell-world/geometry.cjs');
const {library,pilot}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {resolve}=require('../../../campaign/spell-focus.cjs');
const stride=require('../../../campaign/spell-world/stride.cjs');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const S=require('../../../campaign/spell-world/surfaces.cjs');
const gate=require('../../../campaign/spell-levels/6/arcane-gate.cjs');
function fixture(h,actor,rank,a,width=27,height=5,react=false){
  const {id}=h,{s:world,other}=setup(actor,id,rank),{state}=pilot(actor);
  const s={...state,...world,effects:[],areas:{},context:'room',turnNo:1};
  const rows=Array.from({length:height},(_,i)=>rail(width,i));
  const {cells,links,connect}=grid(rows);
  for(let i=1;i<height;i++)for(let q=0;q<width;q++)connect(rows[i-1][q],rows[i][q]);
  s.places.room={authorized:true,plane:'one',cells,links};
  for(const u of Object.values(s.units))Object.assign(u,{hp:100,maxHp:100,conditions:[],
    conditionImmunities:[],kind:'creature',type:'humanoid',saves:{dex:0,con:0},conSave:1,remaining:30});
  s.casters[actor]=grant(actor,id);
  const mat=h.spec(library.lookup(id)).component.material;
  if(mat)s.casters[actor].components.items[0].type=mat.id;
  const q={schema:1,revision:s.revision,actor,id,mode:'slot',provider:'class',rank,
    targets:[],trigger:null,decision:'choice'};
  const lookup=(st,k)=>({choice:{stamp:st.sceneStamp,revision:st.revision,place:'room',actor:k,
    reviewed:true,spell:id,rank,subjects:[],...a}});
  if(react){s.counterOffers={[other]:[actor]};s.casters[other]=grant(other,counter.id)}
  const handlers=[h.handler(lookup),counter],engine=create(library,scene,handlers);
  const journal=()=>segment(library,scene,s,handlers,{execute(b,c,draw){
    if(c.kind==='respond')return engine.respond(b,c.command,draw);
    assert.equal(c.kind,'confirm');return engine.commit(b,c.choice,c.quote,c.replace,draw);
  }});
  return {s,other,q,a,engine,journal};
}
const denied=f=>assert.throws(()=>f.engine.quote(f.s,f.q));
const follow=(s,actor,details={})=>({actor,reviewed:true,instance:2,turn:s.turnNo,revision:s.revision,
  stamp:s.sceneStamp,...details});
const release=(s,actor)=>resolve(s,{revision:s.revision,instance:2,actor,reason:'release'},none);
function commit(f,draw=none){
  const {s,q,engine}=f,owner=s.casters[q.actor];
  assert.throws(()=>engine.quote(s,{...q,targets:['watcher']}));
  assert.throws(()=>engine.quote(s,{...q,point:p(2,0)}));
  if(library.lookup(q.id).components.includes('M')){
    const a=cold(s);a.casters[q.actor].components.items=[];
    assert.throws(()=>engine.quote(a,q));
  }
  const {next,rec}=pay(f,draw);
  assert.deepEqual(next.casters[q.actor].components,owner.components);
  assert.equal(next.last.local.instance,2);
  const report={id:q.id,actor:q.actor,rank:q.rank,slotSpent:1,actionSpent:1,
    journal:S.hash(rec),draws:next.last.rolls.map(r=>[r.sides,r.value])};
  return {next,report};
}
const each=run=>console.log(JSON.stringify(['hero','ally'].flatMap(actor=>[6,7].map(rank=>run(actor,rank))),null,2));
module.exports={fixture,denied,follow,release,commit,each,p,cold,none};
function run(actor,rank){
  const near={point:p(2,0),facing:'west',ground:true,clearance:true};
  const far={...near,point:p(100,0),facing:'east'};
  const f=fixture(gate,actor,rank,{near,far},103,2);
  const {s,other}=f;
  near.ground=false;denied(f);near.ground=true;
  near.point=p(3,0);denied(f);near.point=p(2,0);
  far.point=p(101,0);denied(f);far.point=p(100,0);
  s.blocked=100;denied(f);delete s.blocked;
  const {next:n,report}=commit(f);
  assert.deepEqual(gate.visible(n,'room',p(1,0)),[near.point]);
  assert.deepEqual(gate.visible(n,'room',p(99,0)),[]);
  const line=[p(1,0),p(2,0),p(3,0)],ray={clear:true,visible:true,cover:0};
  assert.equal(S.sight(n,'room',line,ray).visible,false);
  const cmd=(t,to)=>follow(t,other,{kind:'walk',permitted:true,fits:true,to});
  n.turn.active=other;
  const cross=cmd(n,p(2,0)),arrived=gate.cross(cold(n),cross);
  assert.deepEqual(arrived.units[other].position,p(101,0));
  assert.equal(arrived.units[other].remaining,25);assert.throws(()=>gate.cross(arrived,cross));
  const back=gate.cross(cold(arrived),cmd(arrived,p(100,0)));
  assert.deepEqual(back.units[other].position,p(1,0));
  assert.equal(back.units[other].remaining,20);
  const budget=stride.begin(n,other,30);
  budget.areas.remote={place:'hall',cells:[p(2,0)],barrier:true,difficult:true,onEntry:true};
  const walk=gate.cross(budget,cross);
  assert.deepEqual(walk.areas,budget.areas);
  assert.equal(walk.stride.spent,5);assert.equal(walk.units[other].remaining,25);
  assert.equal(gate.cross(walk,cmd(walk,p(100,0))).stride.spent,10);
  const wrong=cold(n);wrong.units[other].position=p(3,0);
  assert.deepEqual(gate.cross(wrong,cross).units[other].position,p(2,0));
  const occupied=cold(n);occupied.units.watcher.position=p(101,0);
  assert.throws(()=>gate.cross(occupied,cross));
  const obj=cold(n);obj.units.watcher={place:'room',kind:'object',position:p(1,1)};
  const moved=gate.cross(obj,follow(obj,'watcher',{kind:'forced',feet:5,permitted:true,fits:true,to:p(2,1)}));
  assert.deepEqual(moved.units.watcher.position,p(101,1));
  assert.throws(()=>gate.cross({...n,clock:700},cross));
  const off=release(n,actor);assert.throws(()=>gate.cross(off,cmd(off,p(2,0))));
  assert.deepEqual(S.sight(off,'room',line,ray),ray);
  n.turn.active=actor;
  const turn=t=>follow(t,actor,{facing:['east','west'],clearance:true});
  const changed=gate.rotate(cold(n),turn(n));
  assert.equal(changed.turn.bonus,false);assert.throws(()=>gate.rotate(changed,turn(changed)));
  assert.deepEqual(gate.visible(changed,'room',p(1,0)),[far.point]);
  s.units.watcher.position=p(100,1);s.units.watcher.hidden=true;
  const fail=commit(f);
  assert(fail.next.last.local.failed);assert.deepEqual(fail.next.effects,[]);
  const response={};
  if(rank===6){
    const pending=fixture(gate,actor,rank,{near,far},103,2,true);
    const {reader,rec,next}=pay(pending);assert(next.interrupt&&!next.effects.length);
    for(const kind of ['counter','pass']){
      const command=pending.engine.offers(next).find(x=>x.kind===kind);
      assert(command);
      if(kind==='pass'){
        near.facing='east';assert.throws(()=>pending.engine.respond(next,command,none));near.facing='west';
      }
      const r=reader.append(cold(rec),{kind:'respond',command},()=>20),after=reader.restore(cold(r));
      assert.deepEqual(after,r.state);assert.equal(after.effects.length,Number(kind==='pass'));
      assert.deepEqual(after.casters[actor],next.casters[actor]);response[kind]=S.hash(r);
    }
  }
  return {...report,tripCost:10,paidFailure:fail.report.journal,response};
}
if(require.main===module)each(run);
