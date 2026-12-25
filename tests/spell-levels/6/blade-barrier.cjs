'use strict';
const assert=require('node:assert/strict');
const {fixture,denied,follow,release,commit,each,p,cold,none}=require('./arcane-gate.cjs');
const S=require('../../../campaign/spell-world/surfaces.cjs');
const h=require('../../../campaign/spell-levels/6/blade-barrier.cjs');
const base={visible:true,clear:true,cover:2};
const draw=d=>d===20?1:3;
function run(actor,rank){
  const a={shape:'line',start:p(2,0),axis:'r',feet:25,clearance:true},f=fixture(h,actor,rank,a);
  const {s,other}=f;
  a.feet=105;denied(f);a.feet=25;
  a.start=p(19,0);denied(f);a.start=p(2,0);
  s.units.watcher.position=p(2,4);
  const {next:n,report}=commit(f);
  assert.equal(n.units.watcher.hp,100);
  const line=[p(1,0),p(2,0),p(3,0)];
  assert.deepEqual(S.sight(n,'room',line,base),{...base,cover:5});
  n.turn.active=other;
  const walk=(t,q)=>follow(t,other,{kind:'walk',to:p(q,0)});
  const leg=walk(n,2),first=S.step(cold(n),leg,draw);
  assert.deepEqual(first,S.step(n,leg,draw));assert.throws(()=>S.step(first.world,leg,none));
  const u=first.world.units[other];
  assert.deepEqual(first.events[0].part.values,[3,3,3,3,3,3]);
  assert.equal(u.remaining,20);assert.equal(u.hp,82);
  const out=S.step(first.world,walk(first.world,1),none).world;
  const back=S.step(out,walk(out,2),none).world;
  assert.equal(back.units[other].hp,82);assert.equal(back.units[other].remaining,5);
  back.turnNo++;
  const start=t=>follow(t,other,{kind:'start'});
  const next=h.boundary(cold(back),start(back),d=>d===20?20:3);
  assert.equal(next.world.units[other].hp,73);
  assert.throws(()=>h.boundary(next.world,start(next.world),none));
  for(const gone of [release(n,actor),{...n,clock:700}]){
    assert.deepEqual(S.sight(gone,'room',line,base),base);
    assert.equal(S.step(gone,walk(gone,2),none).world.units[other].remaining,25);
  }
  const forced=S.step(n,follow(n,other,{kind:'forced',feet:5,to:p(2,0)}),draw).world;
  assert.equal(forced.units[other].remaining,30);assert.equal(forced.units[other].hp,82);
  const ring={shape:'ring',center:p(6,2),gridApproved:true,diameter:20,height:20,clearance:true};
  const r=commit(fixture(h,actor,rank,ring));
  assert.equal(r.next.effects.at(-1).surface.cells.length,8);
  return {...report,ring:r.report.journal,entry:18,reentry:0,start:9,cover:5,walk:10,forced:0};
}
if(require.main===module)each(run);
