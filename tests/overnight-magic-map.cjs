'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const map=require('../campaign/magic-map.cjs');
const {personal}=require('../campaign/magic-map-personal.cjs');
const session=require('../campaign/magic-session.cjs');
const {inventory}=require('../campaign/magic-map-inventory.cjs');
const {file,zeroTier,gameReply}=require('../campaign/reply-limits.cjs');
const {ward,view,shapes,peer,personal:party}=require('./overnight-magic-map-fixtures.cjs');
const bytes=v=>Buffer.byteLength(JSON.stringify(v));
function joined(v,rows=[],budget=zeroTier){
  const original=structuredClone(v);
  const out=map.attach(v,peer,budget,rows);
  assert.deepEqual(v,original);
  const {magicMap,...ordinary}=out;
  assert.deepEqual(ordinary,original);
  assert(magicMap);
  assert.deepEqual(map.read(JSON.parse(JSON.stringify(out))),magicMap);
  return out;
}
function check(){
  const proof={},fixtures={};
  const w=ward(),active=joined(w);
  fixtures.ward=active;
  assert.deepEqual(active.magicMap.items.map(i=>i.actor),[0,0]);
  for(const key of Object.keys(peer)){
    const legacy={...peer,[key]:0};
    assert.deepEqual(map.negotiate(legacy),{});
    assert.equal(map.attach(w,legacy),w);
    assert.deepEqual(map.attach(active,legacy),w);
  }
  assert.deepEqual(map.negotiate(peer),{magicMap:1});
  for(const flag of ['pending','paused','encounter','outcome','stepReceipt'])
    assert.equal(map.project({...w,[flag]:true}),null);
  assert.equal(map.project({...w,frame:null}),null);
  const moved=view('hero',3);
  moved.frame.walk.party[0].point=moved.frame.actors[0]=2;
  const status={actor:'hero',buffs:[{spell:'mage-armor',target:'hero',left:2}]};
  moved.magic=session.project(moved,status);
  assert.deepEqual(moved.magic.active,w.magic.active);assert.deepEqual(moved.magic.events,[]);
  const cold=structuredClone(moved);
  cold.magic=session.project(cold,structuredClone(status));
  fixtures.moved=joined(moved);
  assert.deepEqual(joined(cold),fixtures.moved);
  assert.notEqual(fixtures.moved.magicMap.frame,active.magicMap.frame);
  assert.equal(map.read({...moved,magicMap:active.magicMap}),null);
  assert.equal(session.project(moved,{...status,buffs:[{...status.buffs[0],left:0}]}),null);
  assert.equal(session.project(view('ally'),{...status,actor:'ally'}),null);
  let pairs=0;
  for(const actor of ['hero','ally']){
    const {v,state,before,dm,rows}=party(actor);
    const receipts=personal(v,state,before,dm);
    assert.equal(receipts.length,1);
    const paired=joined(v,receipts);
    assert.deepEqual(paired.magicMap.items.map(i=>i.actor),[0,1,0]);
    assert.deepEqual(joined(v).magicMap.items.map(i=>i.actor),[0,0]);
    const extra={audience:[],line:null,cause:'absent',data:{private:true}};
    assert.deepEqual(personal(v,state,before,{...dm,resolve:()=>[extra,...rows]}),receipts);
    assert.deepEqual(personal(v,state,before,{...dm,resolve:()=>[{...rows[0],audience:[actor]}]}),[]);
    assert.deepEqual(personal(v,state,{...before,revision:0},dm),[]);
    assert.deepEqual(personal(v,state,before,{...dm,head:()=>''}),[]);
    const other=actor==='hero'?'ally':'hero';
    const movedState=structuredClone(state);movedState.play.members[other].position[2]++;
    assert.deepEqual(personal(v,movedState,before,dm),[]);
    const missing=structuredClone(v);missing.frame.walk.party.pop();missing.frame.actors.pop();
    assert.deepEqual(personal(missing,state,before,dm),[]);
    fixtures['personal-'+actor]=paired;
    for(const [name,{v,row}] of Object.entries(shapes(actor))){
      assert.equal(map.attach(v,{...peer,witnesses:[row]}),v);
      const out=joined(v,[row]);
      if(actor==='hero')fixtures[name]=out;
      for(const bad of [{disclosed:false},{phase:'end'},{viewer:other},{stamp:'f'.repeat(64)},{frame:'0'.repeat(32)}])
        assert.equal(map.project(v,[{...row,...bad}]),null);
      assert.equal(map.project(v,[row,row]),null);
      const off=structuredClone(v);off.frame.floor.key='b'.repeat(24);
      assert.equal(map.project(off,[row]),null);
      const hidden=structuredClone(row);
      hidden.secret={target:888,point:[888,123,456]};
      if(name==='block'){
        hidden.segments[0].to=888;
        hidden.segments.push(...Array(15).fill({disclosed:false,to:888}));
        assert.deepEqual(out.magicMap.items[0].legs,[[v.frame.actors[0],3]]);
      }
      assert.deepEqual(map.project(v,[hidden]),out.magicMap);
      pairs++;
      const cut=structuredClone(row);
      if(cut.segments)cut.segments.at(-1).clear=false;
      if(cut.fragments)cut.fragments[0].clipped=false;
      if(cut.mode==='impact')cut.approved=false;
      assert.equal(map.project(v,[cut]),null);
    }
  }
  proof.witnessPairs=pairs;
  assert.deepEqual(fixtures.missile.magicMap.items[0].legs,[[0,2],[0,4],[0,2]]);
  assert.deepEqual(fixtures.fork.magicMap.items[0].legs,[[0,4],[4,2],[4,5]]);
  assert.equal(fixtures.wall.magicMap.items[0].faces.length,6);
  assert.equal(fixtures.vines.magicMap.items[0].faces.length,4);
  assert.equal(fixtures.raised.frame.orbit.points[fixtures.raised.magicMap.items[0].point][2],.75);
  let refused=0;
  function bad(base,change){
    const x=structuredClone(base);change(x,x.magicMap,x.magicMap.items[0]);
    assert.equal(map.read(x),null);refused++;
  }
  for(const mutation of [
    (v,m)=>m.items.reverse(),(v,m)=>m.items.push(m.items[0]),(v,m)=>m.items=Array(25).fill(m.items[0]),
    (v,m)=>m.v=2,(v,m)=>m.stamp='0'.repeat(64),(v,m)=>m.viewer='ally',(v,m)=>m.frame='0'.repeat(32),
    (v,m,i)=>i.raw=[0,0,0],(v,m,i)=>i.actor=1,(v,m,i)=>i.actor=-1,
    v=>v.frame.walk.key='e'.repeat(16),v=>v.frame.walk.party[0].slot='ally',
    v=>v.frame.orbit.points[0][2]=NaN,v=>v.frame.orbit.points[0][2]=Infinity,
    v=>v.frame.orbit.points[0][2]=513,v=>v.frame.orbit.xyz[0][0]=3,
    v=>v.frame.floor.offset[1]++,v=>v.frame.views[1].points.pop(),
    v=>v.magic.active[0].id=v.magic.events[0].id,v=>v.magic.active[0].from='source',
    v=>v.frame.orbit.points=Array(4097).fill([0,0,0])
  ])bad(active,mutation);
  for(const legs of [[[0,3],[3,4]],[[0,-1]],[[0,98]],[[0,1.2]],[[0,0]],[[1,3]]])
    bad(fixtures.block,(v,m,i)=>i.legs=legs);
  for(const faces of [[[6,6,9]],[[7,8,11]],[[0,1,333]],[[6,7,8],[8,7,6]],Array(17).fill([0,1,2])])
    bad(fixtures.vines,(v,m,i)=>i.faces=faces);
  bad(fixtures.raised,(v,m,i)=>i.point=999);
  bad(fixtures.fork,(v,m,i)=>i.legs[1]=[3,5]);
  proof.malformedRefused=refused;
  proof.budgets={};
  for(const [name,limits] of Object.entries({file,zeroTier})){
    const base={...w,text:'É'};
    const overhead=bytes(joined(base,[],limits));
    const exact={...base,text:base.text+'a'.repeat(limits.session-overhead)};
    const result=map.attach(exact,peer,limits);
    assert(result.magicMap);assert.equal(bytes(result),limits.session);
    const over={...exact,text:exact.text+'x'};
    assert.equal(map.attach(over,peer,limits),over);
    proof.budgets[name]={exact:bytes(result),oneExtra:'compact',ordinary:bytes(over)};
    if(name==='zeroTier'){
      proof.budgets[name].envelope=Buffer.byteLength(gameReply('0'.repeat(32),result));
      assert.equal(proof.budgets[name].envelope,8388608);
    }
  }
  const {rows,summary}=inventory();
  // Diff distinct reader decisions once per shared shape and gate. This
  // exercises presentation only. It does not simulate grants or a cast.
  const diffs=new Map();
  for(const r of rows){
    const key=[r.decision,r.kind,r.material].join('/');
    if(!diffs.has(key)){
      const v=view(),enabled=r.decision==='mapped',visible=enabled||r.decision==='compact';
      if(visible)v.magic={v:1,stamp:v.stamp,active:[],events:[{id:'7'.repeat(16),kind:r.kind,
        material:r.material,from:'actor',to:enabled?'actor':'target',phase:'cast',count:1}]};
      const original=structuredClone(v);
      const {magicMap,...base}=map.attach(v,peer,file);
      assert.equal(!!magicMap,enabled,key);
      assert.deepEqual(base,original);assert.deepEqual(v,original);
      diffs.set(key,{mapped:!!magicMap,ordinaryEqual:true});
    }
    r.diff=key;
  }
  proof.references=rows.length;proof.sharedChecks=diffs.size;
  proof.attachmentBytes=Object.fromEntries(Object.entries(fixtures).map(([k,v])=>[k,bytes(v.magicMap)]));
  return {fixtures,proof,rows,summary,diff:Object.fromEntries(diffs)};
}
if(require.main===module){
  const {fixtures,proof,rows,summary,diff}=check();
  if(process.argv[2]==='--receipt'){
    const dir=path.resolve(__dirname,'../evidence/production/spells/overnight/map-host');
    for(const [name,data] of Object.entries({fixtures,proof,summary,diff}))
      fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(data,null,2)+'\n');
    fs.writeFileSync(path.join(dir,'modes.ndjson'),rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
  }
  console.log(JSON.stringify({proof,totals:summary.totals}));
}
module.exports={check};
