'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {measure}=require('../campaign/reconciliation69/measure.cjs');
const placement=JSON.parse(fs.readFileSync('private/priority-pipeline/68/import68/v3/accepted/placement.json'));
const source={version:1,feet:5,entry:['pier',0,0],floors:[
  {id:'pier',layer:1,height:0,rows:['....','....','....','...#'],marks:{p:[1,1]}},
  {id:'loft',layer:2,height:1,rotation:90,rows:['...','...','...'],marks:{p:[1,1]}}],
  doors:[{id:'door',a:['pier',0,1],b:['pier',0,2],oneWay:true}],
  stairs:['pier','loft'].map(id=>({id:'rise',at:[id,1,1],feet:10,direction:'both'}))};
const opts={placement,layers:{
  pier:{grids:[{x:100,y:40,dx:10,dy:12,rotation:90},{x:107,y:40,dx:10,dy:12,rotation:90}],
    anchors:[{cell:[2,1],pixel:[82,65]},{cell:[1,0],pixel:[94,55]}],
    props:[{id:'bed',solid:true,cells:[[2,2],[2,3]]},{id:'rug',solid:false,cells:[[0,1]]}],
    wall:[[3,3]],floor:[[0,1]]},
  loft:{grids:[{x:30,y:100,dx:10,dy:10,rotation:-90},{x:30,y:100,dx:10,dy:10,rotation:90}],
    anchors:[{cell:[1,0],pixel:[35,85]},{cell:[2,1],pixel:[45,75]}]}}};
const m=measure(source,opts);
assert.deepEqual(m.holds,[]);
for(const s of Object.values(m.sheets))assert.deepEqual(s.calibration.trials.map(t=>t.valid),[true,false]);
assert.deepEqual(m.links.map(l=>l.points),[[[-2,0,0],[-1,0,0]],[[-2,1,0],[-2,1,1]]]);
assert(m.links[0].oneWay);
assert.deepEqual(m.links[1].requires,['brass-key']);
assert.deepEqual(m.links[1].reverseRequires,[]);
assert(measure({...source,stairs:source.stairs.slice(0,1)},opts).holds.some(h=>h.reason==='ambiguous stair'));
assert(measure(source,{placement:{...placement,approved:false}}).holds.some(h=>h.reason.includes('unapproved')));
const ref=['....','*...','..B.','..B#'];
const sheet=m.sheets.pier;
const overlay=sheet.rows.map((r,y)=>Array.from(r,(c,x)=>
  sheet.decoration.some(p=>String(p)===String([x,y]))?'*':
  sheet.collision.some(p=>String(p)===String([x,y]))?'B':
  sheet.wall.some(p=>String(p)===String([x,y]))?'#':c).join(''));
for(const layer of '.*B#'){
  const wrong=(a,b)=>[...a.join('')].filter((c,i)=>c===layer&&b.join('')[i]!==c).length;
  assert.deepEqual([wrong(overlay,ref),wrong(ref,overlay)],[0,0]);
}
console.log('1.1–1.3 and 1',overlay);
const {reconcile,reachable,reverse}=require('../campaign/reconciliation69/index.cjs');
const {compile}=require('../campaign/mapmaking/v2/unified/index.cjs');
const fixed=reconcile(source,opts);
assert.deepEqual(fixed.holds,[]);
assert.equal(fixed.walkable.length,22);
assert(fixed.walkable.some(p=>String(p)==='pier,1,0'));
assert(!fixed.walkable.some(p=>String(p)==='pier,2,2'));
assert(!reachable(fixed).some(p=>p[0]==='loft'));
assert.equal(reachable(fixed,['brass-key']).length,22);
assert.equal(reachable(fixed,[],['loft',1,1]).length,22);
assert.deepEqual(reverse(fixed),source);
assert(compile(fixed.plan).ok);
const small=rows=>({version:1,feet:5,entry:['a',0,0],floors:[{id:'a',layer:10,height:0,rows}]});
const cabinet={...small(['...','.#.','...']),inventory:[
  {id:'cabinet',kind:'chest',floor:'a',zone:[1,1,1,1],alternatives:[[0,1],[2,1]]}]};
const tie=reconcile(cabinet);
assert.equal(tie.changes.length,0);
assert.deepEqual(tie.holds[0].crop.rect,[0,0,3,3]);
assert.equal(tie.holds[0].reason,'tied repairs');
const only=structuredClone(cabinet);
only.inventory[0].alternatives.pop();
const repaired=reconcile(only);
assert.deepEqual(repaired.holds,[]);
assert.equal(repaired.changes.length,1);
assert.deepEqual(reverse(JSON.parse(JSON.stringify(repaired))),only);
assert(compile(repaired.plan).ok);
const detour={...small(['...','#.#']),inventory:[{id:'cabinet',kind:'chest',floor:'a',zone:[0,1,0,1],alternatives:[[1,1]]}]};
assert.deepEqual(reconcile(detour).plan.inventory[0].zone,[1,1,1,1]);
const secret={...small(['....','.#..']),doors:[{id:'key',a:['a',0,1],b:['a',0,2],oneWay:true}]};
const gate={access:{key:{requires:['key','discovery']}},protected:[{at:['a',0,3],keys:['key'],allowed:false}]};
const check=reconcile(secret,{...gate,layers:{a:{floor:[[1,1]]}}});
assert(check.holds.some(h=>h.reason==='unsupported shortcut'));
assert.equal(reachable(check,['key']).length,3);
assert.equal(reachable(check,['discovery']).length,3);
assert.equal(reachable(check,['key','discovery']).length,7);
assert.equal(reachable(check,['key','discovery'],['a',0,3]).length,4);
const recess=reconcile(small(['...','###']),{layers:{a:{floor:[[1,1],[0,1]],wall:[[0,1]],void:[[2,1]]}}});
assert.deepEqual(recess.delta.added,[['a',1,1]]);
assert.equal(recess.holds[0].reason,'contradictory surface');
const soft={coveragePct:[[90,50,50]],centerPct:[[95,65,65]],conflictPct:[[0,35,35]]};
const outline=reconcile(small(['...']),{layers:{a:{evidence:soft,support:[[1,0]]}}});
assert.deepEqual(outline.delta.removed,[['a',0,2]]);
console.log('2.1–2.3 and 2',repaired.changes,check.holds.map(h=>h.reason));
