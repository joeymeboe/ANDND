'use strict';
const {assert,configure,cast,clock,later,action,turn,p,cold,run,paid,no,pass,worlds,Focus,C}
  =require('../../dm-spell-containment.cjs');
const h=require('../../../campaign/spell-levels/4/watery-sphere.cjs');
const {distance}=require('../../../campaign/spell-world/geometry.cjs');
const point=(q,r)=>({q,r,z:0});
const restrained=(s,k)=>C.list(s,k).some(t=>t.kind==='restrained');
const prone=(s,k)=>C.list(s,k).some(t=>t.kind==='prone');
function crowd(large=false){
  const f=cast(h),{s,other}=f,room=s.places.room,a=s.localChoice;
  s.units[other].position=p(15);
  for(let q=6;q<=13;q++)for(let r=-3;r<=3;r++)if(r)room.cells.push(point(q,r));
  for(const from of room.cells)for(const to of room.cells)if((from.r||to.r)&&distance(from,to)===5)
    room.links.push({from,to,walk:true,spread:true,feet:5});
  const coords=large?[[9,0,11,0],[8,-1,7,-2]]:
    [[8,-1,7,-2],[9,-1,9,-2],[10,-1,11,-2],[8,1,7,2],[10,1,11,2]];
  a.order=[];a.exits={};
  for(const [i,[q,r,x,y]] of coords.entries()){
    const k=i?'target-'+i:'guardian';
    s.units[k]={...cold(s.units.guardian),position:point(q,r),size:large&&!i?'large':'medium',width:large&&!i?2:1};
    a.order.push(k);a.exits[k]=point(x,y);
  }
  a.falls=cold(a.exits);
  return f;
}
run(h,configure,({actor},out)=>{
  assert.equal(Focus.current(out,actor).instance,2);
  assert(!out.turn.actions&&restrained(out,'guardian'));
  assert(!C.traits(out,'guardian').canMove);
  assert.equal(h.members(out,out.effects[0]).length,1);
  assert(out.effects[1].engulfed);
  const ended=clock(out,60,h);
  assert(!restrained(ended,'guardian')&&prone(ended,'guardian'));
  assert.deepEqual(ended,h.reconcile(out,ended));
},()=>{
  const saved=paid(cast(h),pass);
  assert(!restrained(saved,'guardian'));assert.deepEqual(saved.units.guardian.position,p(11));
  const huge=crowd(true);
  delete huge.s.units['target-1'];
  huge.s.localChoice.order=['guardian'];
  Object.assign(huge.s.units.guardian,{size:'huge',width:3,position:p(10)});
  const largeSaved=paid(huge,no);
  assert(largeSaved.last.events[0].save.automatic);
  assert.deepEqual(largeSaved.units.guardian.position,p(11));
  const immune=cast(h);immune.s.units.guardian.conditionImmunities=['restrained'];
  const free=paid(immune);assert(!restrained(free,'guardian')&&free.last.events[0].prevented);
  const protectedTarget=cast(h);
  protectedTarget.s.effects=[{spell:'freedom-of-movement',target:'guardian',caster:'ally',
    concentration:false,start:0,until:100,instance:1,rank:4}];
  assert(!restrained(paid(protectedTarget),'guardian'));
  const hidden=cast(h);hidden.s.units.guardian.hidden=true;
  assert(!JSON.stringify(hidden.engine.quote(hidden.s,hidden.q)).includes('guardian'));
  assert(restrained(paid(hidden),'guardian'));
  const turnEnd=turn(paid(cast(h)),'guardian');
  const attempt=action(turnEnd,'end-water',{attempt:true,exitChoices:true,exit:p(11)});
  const escaped=later(turnEnd,h.endTurn,attempt,pass);
  assert.deepEqual(escaped.units.guardian.position,p(11));assert(!restrained(escaped,'guardian'));
  const back=cold(escaped);back.units.guardian.position=p(10);back.revision++;
  const step=action(back,'enter-water',{complete:true,exitChoices:true,order:['guardian'],exits:{guardian:p(11)}});
  const reentered=h.enter(escaped,back,step,worlds(back),()=>1);
  assert(restrained(reentered,'guardian'));
  assert.equal(reentered.revision,back.revision);
  assert.throws(()=>h.enter(escaped,reentered,step,worlds(reentered),no));
  const wrong=cold(escaped);wrong.units.guardian.position=p(9);
  assert.throws(()=>h.enter(wrong,back,step,worlds(back),no));
  const failed=later(turnEnd,h.endTurn,attempt);
  assert(restrained(failed,'guardian'));
  for(const x of [failed,later(turnEnd,h.endTurn,{...attempt,attempt:false},no)])
    assert.throws(()=>h.endTurn(x,{...attempt,revision:x.revision},worlds(x),no));
  const f=cast(h),{actor,other}=f;
  f.s.units.guardian.position=p(8);f.s.localChoice.exits.guardian=p(7);
  const start=turn(paid(f),actor);
  const move=action(start,'move-water',{from:p(9),path:[p(10),p(11)],ground:true,complete:true,
    order:[other],exitChoices:true,exits:{[other]:p(13)}});
  const ram=later(start,h.move,move);
  assert.equal(ram.turn.actions,0);
  assert.deepEqual(ram.units.guardian.position,p(10));
  assert(restrained(ram,other)&&restrained(ram,'guardian'));
  const end=turn(ram,actor),travel=action(end,'move-water',{from:p(11),ground:true,complete:true,
    path:[12,13,14,15,16,17].map(p),order:[],exitChoices:true});
  const far=later(end,h.move,travel,no);
  assert.deepEqual([far.units.guardian.position,far.units[other].position],[p(16),p(18)]);
  for(const invalid of [{path:[p(12),p(11)]},{path:[...travel.path,p(18)]},{path:[p(13)]},
    {ground:false},{complete:false},{contactFree:false},{from:p(10)}])
    assert.throws(()=>h.move(end,{...travel,...invalid},worlds(end),no));
  const wall=cold(end);wall.walls={door:{place:'room',edges:['11,0,0>12,0,0'],walk:true}};
  assert.throws(()=>h.move(wall,travel,worlds(wall),no));
  const object=(n,normalFlame)=>({kind:'object',position:p(n),place:'room',burning:true,normalFlame});
  far.units.near=object(23,true);far.units.distant=object(24,true);far.units.magic=object(20,false);
  const dropped=clock(far,60,h);
  assert(!dropped.units.near.burning&&dropped.units.distant.burning&&dropped.units.magic.burning);
  assert(prone(dropped,'guardian')&&prone(dropped,other));
  assert.deepEqual(dropped.waterEnds[0].quenched,['near']);
  const packed=paid(crowd(),d=>d===4?3:1);
  assert.equal(packed.last.rolls.at(-1).sides,4);
  assert.deepEqual(packed.last.events.at(-1).fall.id,'target-2');
  assert(prone(packed,'target-2')&&!restrained(packed,'target-2'));
  assert.equal(h.members(packed,packed.effects[0]).length,4);
  const displaced=paid(crowd(true));
  assert(prone(displaced,'guardian')&&restrained(displaced,'target-1'));
  for(const bad of [s=>s.localChoice.ground=false,s=>s.localChoice.complete=false,
    s=>s.localChoice.order=[],s=>s.localChoice.exits.guardian=p(12),s=>s.localChoice.exits.guardian=p(8),
    s=>s.localChoice.exits.guardian=p(14),s=>s.localChoice.exitChoices=false,s=>s.blocked=true]){
    const invalid=cast(h);bad(invalid.s);
    assert.throws(()=>invalid.engine.quote(invalid.s,invalid.q));
  }
});
