'use strict';
const assert=require('node:assert/strict');
const {build}=require('../campaign/world3d.cjs');
const fixture=require('../campaign/world3d-sample.json');
const low=['store',1,2],high=['loft',4,2];
const open=build(fixture),closed=build(fixture,{closed:true});
function alter(change){
  const src=structuredClone(fixture);
  change(src, ...src.map.floors);
  return src;
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
const check=(name,fn)=>{fn();console.log('PASS '+name)};

check('1.1 Independent 48 and 32 px grids register at 5 ft. Centers [7.5,12.5,0] and [22.5,12.5,10].',()=>{
  assert.deepEqual(open.center(low),[7.5,12.5,0]);
  assert.deepEqual(open.center(high),[22.5,12.5,10]);
  assert.deepEqual(open.center(['loft',4,3]),[22.5,17.5,10]);
  assert.throws(()=>build(alter((s,a,b)=>b.scale.y[1]++)),/spans disagree/);
  assert.throws(()=>build(alter(s=>delete s.origins.store)),/two registered/);
  assert.throws(()=>build(alter(s=>s.origins.loft[2]=NaN)),/origin/);
  assert.throws(()=>build(alter(s=>s.origins.loft[2]=0)),/height/);
});
check('1.2 Reciprocal 10 ft rise, 10 ft run. Reject drift, missing return, filled shaft and unsupported states.',()=>{
  assert.deepEqual(open.steps,{bottom:low,top:high,rise:10,run:10,cost:20});
  assert.throws(()=>build(alter(s=>s.origins.loft[0]++)),/Misaligned/);
  assert.throws(()=>build(alter((s,a,b)=>b.links=[])),/Unpaired/);
  assert.throws(()=>build(alter((s,a,b)=>b.rows[2]='...#...')),/reserve/);
  for(const flag of ['hidden','locked','disabled'])assert.throws(()=>build(alter((s,a,b)=>b.links[0][flag]=true)));
  assert.throws(()=>build(alter((s,a)=>a.rows[0]='.....l#')),/solid or open/);
});
check('1.3 Twelve ascending treads meet the landings. Open shaft has zero upper slabs. Closed shaft has two hatch plates.',()=>{
  for(const scene of [open,closed]){
    const treads=scene.solids.filter(s=>s.kind==='step');
    assert.equal(treads.length,12);
    treads.forEach((s,i)=>{
      near(s.min[0],10+i*10/12);near(s.max[0],10+(i+1)*10/12);
      near(s.max[2],(i+1)*10/12);
      assert.equal(s.min[1],10);assert.equal(s.max[1],15);assert.equal(s.min[2],0);
    });
    const plates=scene.solids.filter(s=>s.floor==='loft'&&s.min[1]===10&&s.min[0]>=10&&s.min[0]<20);
    assert.equal(plates.length,scene.closed?2:0);
    assert(plates.every(s=>s.kind==='hatch'&&s.min[2]===10&&s.max[2]===10.5));
  }
});
check('1 All solids and landings translate together. Source and scene data stay isolated.',()=>{
  const src=alter(s=>{for(const o of Object.values(s.origins)){o[0]-=5;o[1]+=7;o[2]+=12}});
  const translated=build(src);
  src.origins.store[0]=100;
  const offset=([x,y,z])=>[x-5,y+7,z+12];
  for(const at of open.addresses)assert.deepEqual(translated.center(at),offset(open.center(at)));
  translated.solids.forEach(({min,max},i)=>{
    min.forEach((n,d)=>near(n,offset(open.solids[i].min)[d]));
    max.forEach((n,d)=>near(n,offset(open.solids[i].max)[d]));
  });
  assert.throws(()=>open.solids[0].max[0]=100,TypeError);
});
const left=['loft',4,1],right=['loft',6,1],approach=['store',0,2];
const corner=[['loft',5,0],right];
check('2.1 5 ft to approach and 20 ft each way. Block clipping, shortcuts and sealed crossings.',()=>{
  assert.equal(open.move(approach,low),5);
  assert.equal(open.move(low,high),20);
  assert.equal(open.move(high,low),20);
  assert.equal(open.move(...corner),Infinity);
  assert.equal(open.move(approach,high),Infinity);
  assert.equal(closed.move(high,low),Infinity);
  assert.equal(closed.move(approach,low),5);
});
check('2.2 Reciprocal eye rays clear the open flight and corner. Hatch, slab and wall occlude.',()=>{
  for(const [scene,a,b,result] of [[open,low,high,true],[closed,low,high,false],
     [open,['store',4,2],high,false],[open,left,right,false],[open,...corner,true]]){
    assert.equal(scene.visible(a,b),result);
    assert.equal(scene.visible(b,a),result);
  }
});
check('2.3 20 ft around a wall. Open flight audible at 20 ft, silent at 19 ft. No closed path.',()=>{
  assert.equal(open.soundDistance(left,right),20);
  assert.equal(open.soundDistance(approach,high),25);
  assert(open.audible(low,high,20));
  assert(!open.audible(low,high,19));
  assert.equal(closed.soundDistance(low,high),Infinity);
  assert(!closed.audible(low,high,1000));
  for(const invalid of [-1,Infinity,NaN,'5'])assert.throws(()=>open.audible(low,high,invalid),/budget/);
});
check('2 Hatch open, closed, then open again. Movement, sight and hearing agree in both directions.',()=>{
  for(const scene of [open,closed,open]){
    for(const [a,b] of [[low,high],[high,low]]){
      assert.deepEqual([scene.move(a,b),scene.visible(a,b),scene.audible(a,b,20)],
        scene.closed?[Infinity,false,false]:[20,true,true]);
    }
  }
});
check('3.1 2,916 pairs per state. Zero asymmetries, closed-floor leaks or unguarded invalid addresses.',()=>{
  for(const scene of [open,closed]){
    assert.equal(scene.addresses.length,54);
    let links=0,views=0;
    for(const a of scene.addresses)for(const b of scene.addresses){
      const sight=scene.visible(a,b),sound=scene.soundDistance(a,b),walk=scene.move(a,b);
      assert.equal(sight,scene.visible(b,a));
      assert.equal(sound,scene.soundDistance(b,a));
      assert.equal(walk,scene.move(b,a));
      if(a[0]===b[0])continue;
      if(Number.isFinite(walk))links++;
      if(sight)views++;
      assert.equal(Number.isFinite(sound),!scene.closed);
    }
    assert.equal(links,scene.closed?0:2);
    assert.equal(views>0,!scene.closed);
  }
  for(const bad of [null,['loft',1],['store',2,2],['loft','1',0],['bad',0,0],['loft',7,0]]){
    for(const fn of [open.visible,open.move,open.soundDistance])assert.throws(()=>fn(low,bad),/address/);
  }
});
check('3.1 Flight faces all four compass directions without a drift or a new sight gap.',()=>{
  const src=structuredClone(fixture);
  let previous=open;
  for(let turn=1;turn<=4;turn++){
    const rows=src.map.floors[0].rows.length;
    const rotate=([q,r])=>[rows-1-r,q];
    const at=([floor,q,r])=>[floor,...rotate([q,r])];
    for(const f of src.map.floors){
      f.rows=Array.from(f.rows[0],(_,q)=>f.rows.map(row=>row[q]).reverse().join(''));
      [f.scale.x,f.scale.y]=[f.scale.y,f.scale.x];
      for(const l of f.links){l.from=rotate(l.from);l.via=rotate(l.via)}
    }
    for(const k of ['hero','ally'])src.map.start[k]=rotate(src.map.start[k]);
    src.map.encounter.at=rotate(src.map.encounter.at);
    const rotated=build(src);
    for(const a of previous.addresses)for(const b of previous.addresses){
      assert.equal(previous.visible(a,b),rotated.visible(at(a),at(b)));
    }
    previous=rotated;
  }
});
