'use strict';
// An optional local fixture consists of an approved test party, a repeatable
// seed and a command history. No stored campaign state is imported. Replay
// every choice through the released reader into a NEW disposable journal.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const P=require('../review/reconcile/proof.cjs'),C=require('../release/catalog.cjs');
const load=(root,name)=>require(path.join(root,'campaign',name+'.cjs'));
const op=n=>n.toString(16).padStart(32,'0');
const base=path.join(P.base,'journeys');
function read(pin){
  assert(/^[a-f0-9]{64}$/.test(pin));
  const file=path.join(base,pin+'.json');
  assert.equal(P.sum(file),pin);
  const data=C.read(file);
  assert(Array.isArray(data.commands)&&data.commands.length&&data.head);
  return data;
}
function seedJournal(snapshot,pin,folder){
  const {start:{seed,partyBuild,play},commands,head}=read(pin);
  assert(!fs.existsSync(folder));
  const dm=load(snapshot,'dm-house43').open(),policy=load(snapshot,'game-runtime').Characters.house43;
  const store=load(snapshot,'session-desktop40').openCampaigns(folder,
    {...dm,start:params=>dm.start({...params,seed})},policy);
  try{
    const send=q=>store.handle({...q,play,width:320});
    let view=send({op:'new',draft:partyBuild});
    for(const [i,command] of commands.entries()){
      assert(view.revision===i&&view.actions.some(x=>x.id===command.id));
      view=send({op:'choose',choice:command.id,operation:op(i+1),stamp:view.stamp,
        ...(command.advance?{advance:command.advance}:{})});
    }
    assert.equal(view.revision,commands.length);
  }finally{store.close()}
  const journal=load(snapshot,'session-journal40').open(folder);
  try{
    const r=journal.read(play);
    assert.equal(r.snapshot.head,head);
    dm.restore(r.snapshot.state,head);
  }finally{journal.close()}
  return {play,n:commands.length,folder,pin};
}

// Continue an earned play through offered moves or one explicit gate action.
// Stop at puzzles, encounters and omitted offers. Never discover a route by
// editing the state, selecting an unavailable action or rerolling a failure.
function visitFrom(target,{snapshot,previous,seed}){
  const {play,folder}=seed;
  const root=fs.mkdtempSync(path.join(path.dirname(folder),'probe-')),saves=path.join(root,'saves');
  const dm=load(previous,'dm-house43').open(),g=load(previous,'room-geometry43');
  const endpoints=g.load(g.full).endpoints,edges=Object.values(endpoints);
  const distances=new Map([[target,0]]);
  for(const [id,n] of distances)for(const e of edges)if(e.destination===id&&!distances.has(e.origin))distances.set(e.origin,n+1);
  let store,journal,wire,view,n=seed.n,width=320,stage='entry',steps=0;
  const scene=()=>{
    const data=journal.read(play).snapshot;
    return dm.scene(dm.restore(data.state,data.head));
  };
  function open(host){
    journal?.close();store?.close();
    store=load(host,'session-desktop40').openPlaytest(saves);
    journal=load(host,'session-journal40').open(saves);
    wire=load(host,'session-zero44').playReply;
  }
  function call(q){
    const raw=wire(store,'e'.repeat(32),{play,width,orbit:1,magic:1,...q});
    assert(Buffer.byteLength(raw)<=8*1024*1024);
    view=JSON.parse(raw).view;assert.equal(view.revision,n);
  }
  function choose(a){
    assert(a&&view.actions.some(c=>c.id===a.id));
    call({op:'choose',stamp:view.stamp,choice:a.id,operation:op(++n)});
    if(view.pending){
      assert(!view.frame?.orbit&&a.verb!=='confirm');
      choose(view.actions.find(c=>c.verb==='confirm'));
    }
  }
  function enter(){
    let origin=null;
    const tried=new Set();
    while(true){
      const s=scene();
      if(s.place===target)return origin;
      assert(!s.combat&&!s.paused&&!s.concluded&&++steps<128);
      const options=s.actions.map(c=>{
        const gate=c.op==='gate'&&['open','key','force','pick','search'].includes(c.mode);
        const dst=gate?endpoints[c.target]?.destination:c.destination;
        const key=[s.place,c.op,c.target,c.mode].join('/');
        return {c,key,distance:distances.get(dst),gate};
      }).filter(o=>Number.isInteger(o.distance)&&!tried.has(o.key)&&
        (o.gate||o.c.op==='go')&&o.distance<=distances.get(s.place))
        .sort((a,b)=>(a.distance+Number(a.gate))-(b.distance+Number(b.gate))||
          Number(a.gate)-Number(b.gate));
      const next=options[0];
      if(!next&&!s.grouped&&s.at.hero===s.at.ally&&s.actions.some(c=>c.op==='group')){
        choose(s.actions.find(c=>c.op==='group'));continue;
      }
      assert(next,'No offered forward action');
      tried.add(next.key);
      origin=s.place;
      choose(next.c);
    }
  }
  function controls(){
    const f=view.frame;
    assert(f?.orbit?.tri.length>0&&f.width===width&&f.views.length===2);
    assert(f.views.every(v=>v.points.length===f.orbit.points.length&&Buffer.from(v.image.split(',')[1],'base64')[25]===3));
    assert(f.portals.every(p=>!p.available||view.actions.some(a=>a.id===p.choice&&a.label===p.label)));
    return view.actions.filter(a=>f.portals.some(p=>p.available&&p.choice===a.id));
  }
  try{
    fs.cpSync(folder,saves,{recursive:true});
    open(previous);call({op:'resume'});
    const origin=enter(),old=view;
    assert(origin);
    stage='upgrade';open(snapshot);call({op:'resume'});
    assert.equal(old.stamp,view.stamp);assert.deepEqual(old.actions,view.actions);assert.deepEqual(old.chart,view.chart);
    const entry=view.frame,offered=controls();
    const plain=JSON.parse(wire(store,'e'.repeat(32),{op:'resume',play,width})).view;
    assert(!plain.frame.orbit);assert.deepEqual(plain.frame.views,entry.views);
    const legacy=store.handle({op:'resume',play,width});
    assert(!legacy.frame?.orbit&&legacy.stamp===view.stamp);assert.deepEqual(legacy.actions,view.actions);
    const labels=rows=>rows.filter(a=>a.verb==='inspect').map(a=>a.label).sort();
    let inspected=0;
    function inspect(){
      const a=controls().find(c=>c.verb==='inspect');assert(a);choose(a);inspected++;
      assert.equal(scene().place,target);
      assert(!controls().some(b=>b.id===a.id||b.verb===a.verb&&b.label===a.label));
    }
    stage='inspection';if(labels(offered).length)inspect();
    stage='restore';const saved=view.stamp,actions=view.actions;
    width=390;open(snapshot);call({op:'resume'});
    assert.equal(saved,view.stamp);assert.deepEqual(actions,view.actions);
    const after=view.frame,remaining=controls();
    stage='return path';
    const go=scene().actions.find(a=>a.op==='go'&&a.destination===origin);
    assert(go&&remaining.some(a=>a.id===go.id));
    choose(go);assert.equal(scene().place,origin);
    assert(!view.frame||C.hash(view.frame)!==C.hash(after));
    enter();assert.equal(scene().place,target);
    assert.deepEqual(labels(controls()),labels(remaining));
    stage='remaining inspections';
    for(let i=1;i<labels(offered).length;i++)inspect();
    return {entry,after,metrics:{triangles:entry.orbit.tri.length,bytes:Buffer.byteLength(JSON.stringify(entry)),
      markers:entry.portals.length,inspections:inspected,steps:n-seed.n,exactFrame:C.hash(old.frame)===C.hash(entry)}};
  }catch(e){
    const line=e.stack?.split('\n').find(x=>x.includes('journey.cjs:'))?.match(/journey.cjs:(\d+)/)?.[1];
    throw Object.assign(Error('Progressed visit held at '+stage+' ('+(line??e.name)+')'),{stage});
  }finally{journal?.close();store?.close();fs.rmSync(root,{recursive:true,force:true})}
}

function withSeed(original,pin,fn){
  const dir=fs.mkdtempSync(path.join(P.base,'replay-'));
  try{return fn(seedJournal(original,pin,path.join(dir,'saves')))}
  finally{fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={read,seedJournal,withSeed,visitFrom};
