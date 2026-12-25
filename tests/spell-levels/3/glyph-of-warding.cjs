'use strict';
const assert=require('node:assert/strict');
const {field,pay,event,each,cold,none,denied,p}=require('./magic-circle.cjs');
const {scene}=require('../../spell-world/authority.cjs');
const {hash}=require('../../spell-world/knowledge.cjs');
const g=require('../../../campaign/spell-levels/3/glyph-of-warding.cjs');
function run(actor,rank){
  const energy=['acid','cold','fire','lightning','thunder'][rank-3];
  const container=rank%2===0,trigger=container?'open':'stand';
  const a={anchor:'altar',mode:'runes',rule:'test',diameter:5,energy,trigger,container,closable:container,
    point:p(1,0),touch:true};
  const f=field(g,actor,rank,a,{seconds:3600}),{s,other}=f;
  const item=s.casters[actor].components.items[0];
  item.copper--;denied(f);item.copper++;
  a.diameter=11;denied(f);a.diameter=10;
  a.mode='stored';denied(f);a.mode='runes';
  a.point=p(2,0);denied(f);a.point=p(1,0);
  s.units[actor].investigation=3;s.units.watcher.hidden=true;
  const {n,report}=pay(f);
  assert.equal(n.casters[actor].components.items[0].quantity,0);
  assert.deepEqual(g.view(n,actor,'room'),[]);
  const cmd=(st,k,kind,extra={})=>event(st,k,{kind,place:'room',at:a.point,anchor:a.anchor,...extra});
  const search=cmd(n,actor,'search',{inspectable:true});
  assert.deepEqual(g.view(g.search(n,search,()=>1).world,actor,'room'),[]);
  const found=g.search(n,search,()=>20).world;
  assert.deepEqual(g.view(found,actor,'room'),[{found:true}]);assert.deepEqual(g.view(found,other,'room'),[]);
  assert.throws(()=>g.search(found,search,none));
  const carry=(st,at,to)=>g.carry(st,cmd(st,actor,'carry',{at,to,toPlace:'room',continuous:true}));
  const safe=carry(n,a.point,p(3,0));assert(safe.wards['ward-4']);
  const beyond=carry(cold(safe),p(3,0),p(4,0));assert.deepEqual(beyond.wards,{});
  assert.throws(()=>carry(beyond,p(4,0),p(1,0)));
  function burst(st,draw,extra={}){
    const e=cmd(st,other,'trigger',{trigger,rule:a.rule,witnessed:true,matches:true,exempt:false,complete:true,
      cover:{[actor]:0,[other]:0,watcher:0},...extra});
    return g.trigger(st,e,scene(st,actor),draw);
  }
  assert.equal(burst(n,none,{exempt:true}),n);assert.equal(burst(n,none,{matches:false}),n);
  assert.throws(()=>burst(n,none,{rule:'foreign'}));
  assert.throws(()=>burst(n,none,{cover:{[actor]:0,[other]:0}}));
  const roll=(sides,i)=>sides===8?3:i===rank+2?20:1;
  const out=burst(n,roll),amount=3*(rank+2);
  assert.deepEqual(out,burst(cold(n),roll));assert.deepEqual(out.casters,n.casters);
  assert.equal(out.lastGlyph.events.length,3);assert.equal(out.lastGlyph.rolls.length,rank+5);
  assert.equal(out.units.watcher.hp,100-amount);
  assert.equal(out.units[actor].hp,100-Math.floor(amount/2));
  assert.equal(out.lastGlyph.events[0].part.type,energy);
  assert.throws(()=>burst(out,none));assert.deepEqual(out.wards,{});
  const corner=cold(n);corner.units.watcher.position=p(3,0);
  for(const link of corner.places.room.links)
    if(link.from.q===2&&link.from.r===0&&link.to.q===3&&link.to.r===0)link.spread=false;
  assert.equal(burst(corner,roll).units.watcher.hp,100-amount);
  for(const link of corner.places.room.links)if(link.to.q===3)link.spread=false;
  assert.equal(burst(corner,roll).units.watcher.hp,100);
  return {...report,energy,spent:20000,amount,digest:hash([out,beyond,found])};
}
each(g,run);
