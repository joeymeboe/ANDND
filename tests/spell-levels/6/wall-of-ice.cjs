'use strict';
const assert=require('node:assert/strict');
const {fixture,denied,follow,release,commit,each,p,cold,none}=require('./arcane-gate.cjs');
const S=require('../../../campaign/spell-world/surfaces.cjs');
const h=require('../../../campaign/spell-levels/6/wall-of-ice.cjs');
const {graph}=require('../../../campaign/spell-world/geometry.cjs');
const base={clear:true,visible:true,cover:0};
function run(actor,rank){
  const a={shape:'panels',axis:'r',panels:Array.from({length:10},(_,i)=>p(1+i*2,1)),
    solid:true,clearance:true,placementApproved:true,placement:'center',pushes:[]};
  const f=fixture(h,actor,rank,a),{s,other}=f;
  s.units.watcher.position=p(5,1);s.units.watcher.hidden=true;
  denied(f);
  a.pushes.push({id:'watcher',position:p(6,1)});denied(f);
  a.pushes[0].position=p(5,2);
  a.solid=false;denied(f);a.solid=true;
  a.panels[9]=p(20,1);denied(f);a.panels[9]=p(19,1);
  const {next:n,report}=commit(f,d=>d===20?1:3);
  const initial=rank===6?30:36;
  assert.equal(n.units.watcher.hp,100-initial);assert.deepEqual(n.units.watcher.position,p(5,2));
  assert.equal(n.last.events[0].part.type,'cold');
  n.turn.active=other;
  const line=[p(1,1),p(1,2)],walk=(t,to)=>follow(t,other,{kind:'walk',to});
  const at=S.step(n,walk(n,p(1,1)),none).world;
  assert.equal(graph(S.geometry(at,'room')).edge(...line).walk,false);
  assert.equal(S.sight(at,'room',line,base).clear,false);
  assert.throws(()=>S.step(at,walk(at,p(1,2)),none));
  const shot=(t,total,damage,type)=>follow(t,other,{paid:true,section:0,total,natural:total,damage,type});
  const hp=t=>t.effects.at(-1).surface.sections[0].hp;
  const miss=h.strike(at,shot(at,11,30,'fire'));assert.equal(hp(miss),30);
  const nick=h.strike(miss,shot(miss,12,2,'force'));assert.equal(hp(nick),28);
  const hit=shot(nick,12,14,'fire'),open=h.strike(cold(nick),hit);
  assert.equal(hp(open),0);assert.throws(()=>h.strike(open,hit));
  assert.throws(()=>h.strike(open,shot(open,12,1,'force')));
  const map=graph(S.geometry(open,'room'));
  assert.equal(map.edge(...line).walk,true);assert.equal(map.edge(p(3,1),p(3,2)).walk,false);
  assert.deepEqual(S.sight(open,'room',line,base),base);
  const air=rank===6?5:6;
  const entry=S.step(open,walk(open,p(1,2)),d=>d===20?20:2);
  assert.equal(entry.world.units[other].hp,100-air);
  const back=S.step(entry.world,walk(entry.world,p(1,1)),none).world;
  assert.equal(back.units[other].hp,100-air);
  back.turnNo++;back.units[other].saves.con=15;
  const next=S.step(cold(back),walk(back,p(1,2)),()=>2);
  assert.equal(next.events[0].save.mod,15);assert.equal(next.world.units[other].hp,100-2*air);
  for(const off of [release(at,actor),{...at,clock:700}]){
    assert.deepEqual(S.sight(off,'room',line,base),base);
    assert.equal(S.step(off,walk(off,p(1,2)),none).world.units[other].hp,100);
  }
  const curved={};
  if(rank===6)for(const shape of ['sphere','dome']){
    const pair=(q,r,dq,dr)=>[p(q,r),p(q+dq,r+dr)];
    const sections=[
      [pair(7,1,0,-1),pair(8,1,0,-1)],[pair(7,2,0,1),pair(8,2,0,1)],
      [pair(7,1,-1,0),pair(7,2,-1,0)],[pair(8,1,1,0),pair(8,2,1,0)]];
    const cut={...a,shape,equator:true,gridApproved:true,center:p(8,2),radius:5,
      placement:'between',pushes:[],sections};
    delete cut.panels;delete cut.axis;
    const b=fixture(h,actor,rank,cut);
    cut.radius=15;denied(b);cut.radius=5;
    const first=sections.pop();denied(b);sections.push(first);
    const r=commit(b),map=graph(S.geometry(r.next,'room'));
    for(const [from,to] of sections.flat()){
      assert(!map.edge(from,to).walk&&!map.edge(to,from).walk);
    }
    assert(map.edge(p(7,1),p(8,1)).walk);
    curved[shape]=r.report.journal;
  }
  return {...report,initial,breach:[30,30,28,0],air,repeat:0,curved};
}
if(require.main===module)each(run);
