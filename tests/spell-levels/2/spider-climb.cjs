'use strict';
const assert=require('node:assert/strict');
const {ready,cast,none,p,suppress,Links}=require('./protection-from-poison.cjs');
const h=require('../../../campaign/spell-levels/2/spider-climb.cjs');
const f=ready(h,2,'bitumen-and-spider','hero',['hero']),{s,q,a,engine}=f;
a.touch=true;
const u=s.units.hero,site=s.places.room,up=p(0,0,1),over=p(1,0,1);
site.cells.push(up,over);
site.links.push({from:u.position,to:up,climb:'wall',feet:5,spread:true,walk:false},
  {from:up,to:over,climb:'ceiling',feet:5,spread:true,walk:false});
u.willing=false;assert.throws(()=>engine.quote(s,q));u.willing=true;
const n=cast(f);
const step=(t,to,surface)=>h.step(t,{actor:'hero',stamp:t.sceneStamp,place:'room',
  revision:t.revision,turn:t.turnNo,kind:'climb',reviewed:true,walking:30,
  from:t.units.hero.position,to,surface},none).world;
assert.deepEqual(h.mobility(n,'hero',30),{speed:30,handsFree:true,ceiling:true});
assert.throws(()=>step(suppress(n),up,'wall'));
assert.throws(()=>step(n,up,'ceiling'));
const wall=step(n,up,'wall'),ceiling=step(wall,over,'ceiling');
assert.deepEqual(ceiling.units.hero.position,over);
assert.equal(ceiling.units.hero.remaining,u.remaining-10);
assert.deepEqual(ceiling.places.room.links,site.links);
assert.deepEqual(ceiling.casters,n.casters);
assert.equal(h.mobility(Links.advance(n,3600),'hero',30).speed,0);
console.log('Spider Climb · paid replay, reviewed wall and ceiling, two 5-foot legs, hands free, suppression and expiry');
