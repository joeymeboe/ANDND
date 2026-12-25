'use strict';
// Exercise the actual transport in a temporary journal, never the live host.
// Routing is restricted to offered first steps. No teleporting, fixture flags,
// player saves, or fabricated actions to get past locked routes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {release,catalog}=require('./manage.cjs'),C=require('./catalog.cjs');
const play='c'.repeat(32),id='e'.repeat(32);
const base=path.resolve(__dirname,'../../../../private/mapmaking/v2');
function visit(target,{snapshot=release('release53c'),previous=release('release53b'),same=false}={}){
  const load=(name,root=snapshot)=>require(path.join(root,'campaign',name+'.cjs'));
  const record=C.lookup(catalog(snapshot))(target);
  assert(record,'No reviewed room in that catalog');
  const K=load('game-runtime').Characters.house43.creator;
  const draft=K.party(K.adjust({...K.defaults('fighter'),origin:'Elf'}),K.defaults('wizard'));
  const dm=load('dm-house43').open(),G=load('room-geometry43');
  const edges=Object.values(G.load(G.full).endpoints);
  fs.mkdirSync(base,{recursive:true,mode:0o700});
  const dir=fs.mkdtempSync(path.join(base,'visit-')),saves=path.join(dir,'saves');
  let db,wire,journal,view,n=0,stage='entry',width=320;
  const scene=()=>{
    const {state,head}=journal.read(play).snapshot;
    return dm.scene(dm.restore(state,head));
  };
  function open(root=snapshot){
    journal?.close();db?.close();
    db=load('session-desktop40',root).openPlaytest(saves);
    journal=load('session-journal40').open(saves);
    wire=load('session-zero44',root).playReply;
  }
  function call(q){
    const raw=wire(db,id,{play,width,orbit:1,magic:1,...q});
    assert(Buffer.byteLength(raw)<=8*1024*1024);
    view=JSON.parse(raw).view;
    assert(view.revision===n);
  }
  function choose(a){
    assert(a&&view.actions.some(v=>v.id===a.id));
    call({op:'choose',stamp:view.stamp,choice:a.id,operation:(++n).toString(16).padStart(32,'0')});
    if(view.pending){
      assert(!view.frame?.orbit&&a.verb!=='confirm');
      choose(view.actions.find(a=>a.verb==='confirm'));
    }
  }
  function enter(){
    const seen=new Set();
    let origin;
    while(scene().place!==target){
      const s=scene();
      assert(!seen.has(s.place));seen.add(s.place);
      const queue=s.actions.filter(a=>a.op==='go'&&!seen.has(a.destination))
        .map(a=>({first:a,at:a.destination}));
      const visited=new Set(seen);
      for(const {first,at} of queue){
        if(visited.has(at))continue;
        visited.add(at);
        if(at===target){origin=s.place;choose(first);break}
        for(const edge of edges)if(edge.origin===at)queue.push({first,at:edge.destination});
      }
      assert(scene().place!==s.place,'No open approach');
    }
    return origin;
  }
  function controls(){
    const f=view.frame;
    assert(f?.orbit?.tri.length>0&&f.width===width&&f.views.length===2);
    // A terrain fallback also has an orbit. Only the room renderer uses
    // indexed PNGs, so a silent fallback must not count as a furnished visit.
    assert(f.views.every(v=>v.points.length===f.orbit.points.length&&
      Buffer.from(v.image.split(',')[1],'base64')[25]===3));
    assert(f.portals.every(p=>!p.available||view.actions.some(a=>a.id===p.choice&&a.label===p.label)));
    return view.actions.filter(a=>f.portals.some(p=>p.available&&p.choice===a.id));
  }
  try{
    open(previous);call({op:'new',draft});
    const origin=enter(),old=view;
    stage='upgrade';open();call({op:'resume'});
    assert.equal(old.stamp,view.stamp);assert.deepEqual(old.actions,view.actions);assert.deepEqual(old.chart,view.chart);
    const entry=view.frame,offered=controls();
    if(same)assert.deepEqual(entry,old.frame);
    const plain=JSON.parse(wire(db,id,{op:'resume',play,width})).view;
    assert(!plain.frame.orbit);assert.deepEqual(plain.frame.views,entry.views);
    const legacy=db.handle({op:'resume',play,width});
    assert(!legacy.frame?.orbit&&legacy.stamp===view.stamp);assert.deepEqual(legacy.actions,view.actions);
    const inspect=offered.filter(a=>a.verb==='inspect');
    let inspected=0;
    function inspectOne(){
      const a=controls().find(a=>a.verb==='inspect');
      if(!a)return;
      choose(a);inspected++;
      assert(scene().place===target);
      const left=controls();
      assert(!left.some(b=>b.id===a.id||b.verb===a.verb&&b.label===a.label));
    }
    stage='inspection';inspectOne();
    stage='restore';
    const saved=view.stamp,actions=view.actions;
    width=390;open();call({op:'resume'});
    assert.equal(saved,view.stamp);assert.deepEqual(actions,view.actions);
    const after=view.frame,remaining=controls();
    stage='return path';
    const go=scene().actions.find(a=>a.op==='go'&&a.destination===origin);
    assert(go&&remaining.some(a=>a.id===go.id));
    choose(go);assert.equal(scene().place,origin);
    assert(!view.frame||C.hash(view.frame)!==C.hash(after));
    enter();assert.equal(scene().place,target);
    const labels=list=>list.filter(a=>a.verb==='inspect').map(a=>a.label).sort();
    assert.deepEqual(labels(controls()),labels(remaining));
    stage='remaining inspections';
    for(let i=1;i<inspect.length;i++)inspectOne();
    const metrics={triangles:entry.orbit.tri.length,bytes:Buffer.byteLength(JSON.stringify(entry)),
      markers:entry.portals.length,inspections:inspected,steps:n,exactFrame:C.hash(old.frame)===C.hash(entry)};
    return {entry,after,metrics};
  }catch(e){throw Error('Visit held at '+stage+' '+e.name+' '+e.stack?.split('\n').find(s=>s.includes('visit.cjs:'))?.trim())}
  finally{journal?.close();db?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={visit};
if(require.main===module){
  process.umask(0o077);
  const [target,from='release53b',to='release53c',flag]=process.argv.slice(2);
  const {entry,after,metrics}=visit(target,{snapshot:release(to),previous:release(from),same:flag==='--unchanged'});
  const dir=fs.mkdtempSync(path.join(base,'render-'));
  C.atomic(path.join(dir,'frames.json'),[entry,after]);
  console.log('PASS',metrics,path.basename(dir));
}
