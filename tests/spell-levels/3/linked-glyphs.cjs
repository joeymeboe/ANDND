'use strict';
const assert=require('node:assert/strict');
const {field,pay,event,each,cold,none,denied,p}=require('./magic-circle.cjs');
const {hash}=require('../../spell-world/knowledge.cjs');
const g=require('../../../campaign/spell-levels/3/linked-glyphs.cjs');
function run(actor,rank){
  const a={anchor:'box',effectAnchor:'stone',mode:'alarm',rule:'approved',diameter:5,trigger:'open',container:true,
    closable:true,point:p(1,0),effectPoint:p(0,0),touch:true,effectTouch:true,discovered:true};
  const f=field(g,actor,rank,a,{seconds:3600}),{s,other}=f;
  a.discovered=false;denied(f);a.discovered=true;
  a.effectPoint=p(3,0);denied(f);a.effectPoint=p(0,0);
  a.mode='stored';denied(f);a.mode='alarm';
  const item=s.casters[actor].components.items[0];item.copper--;denied(f);item.copper++;
  s.units[actor].investigation=6;
  for(const q of [1056,1057,105601,105602])s.places.room.cells.push(p(q,0));
  const {n,report}=pay(f);assert.equal(n.casters[actor].components.items[0].quantity,0);
  const side=(st,k,kind,detection=true,extra={})=>event(st,k,{place:'room',kind,
    side:detection?'detection':'effect',anchor:detection?a.anchor:a.effectAnchor,at:detection?a.point:a.effectPoint,...extra});
  for(const d of [true,false]){
    const e=side(n,actor,'search',d,{inspectable:true});
    const seen=g.search(n,e,()=>20).world;
    assert.deepEqual(g.view(seen,actor,'room'),[{found:true}]);assert.deepEqual(g.view(seen,other,'room'),[]);
    assert.deepEqual(g.view(g.search(n,e,()=>1).world,actor,'room'),[]);
  }
  const carry=(q,d)=>g.carry(n,side(n,other,'carry',d,{to:p(q,0),toPlace:'room',continuous:true}));
  assert(carry(3,true).wards['ward-4']);assert.deepEqual(carry(4,true).wards,{});
  assert(carry(105601,false).wards['ward-4']);assert.deepEqual(carry(105602,false).wards,{});
  const ping=(st,d=true,extra={})=>g.trigger(st,side(st,other,'trigger',d,{trigger:'open',rule:a.rule,
    witnessed:true,matches:true,exempt:false,...extra}));
  const at=cold(n);at.units[actor].position=p(1056,0);at.units[actor].sleeping=true;
  assert.throws(()=>ping(at,false));assert.equal(ping(at,true,{exempt:true}),at);
  const done=ping(cold(at));assert.deepEqual(done,ping(at));assert.throws(()=>ping(done));
  assert.equal(done.units[actor].sleeping,false);assert.deepEqual(done.witnesses[actor],['You sense your alarm.']);
  assert(!done.witnesses[other]);assert.deepEqual(done.wards,{});
  const far=cold(at);far.units[actor].position=p(1057,0);const silent=ping(far);
  assert(!silent.witnesses?.[actor]);assert(silent.units[actor].sleeping);assert.deepEqual(silent.wards,{});
  const missing=cold(at);missing.units[actor].place='hall';assert.throws(()=>ping(missing));
  return {...report,spent:30000,digest:hash([done,silent])};
}
each(g,run);
