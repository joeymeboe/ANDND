'use strict';
// Two-floor calibration fixture. The independently enumerated seams are
// distinct from the compiler and the blinded first-attempt roster.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const M='../campaign/mapmaking/autonomous63/';
const C=require(M+'cache.cjs'),W=require(M+'world.cjs'),J=require(M+'journey.cjs');
const {batch}=require(M+'index.cjs'),{verify}=require(M+'check.cjs');
const {create,replay}=require('../campaign/mapmaking/v2/unified/reader.cjs');
const lower='lower',upper='upper',first='act-a3bb45072d7a77c7',second='act-672da397e15de6f6',take='act-abac01431bf5c78a';
const a='chest-02d49b23035d37ba',b='chest-bbc6d395fa4b14bd',rug='rug-f1c65ed1dfa10b07';
const plan={version:1,feet:5,entry:[lower,0,0],floors:[
  {id:lower,layer:1,height:0,rows:Array(4).fill('........'),rotation:0,marks:{root:[0,0]},
    regions:[{id:'A',rect:[0,0,3,3]},{id:'B',rect:[0,4,3,7]}]},
  {id:upper,layer:2,height:1,rows:Array(4).fill('....'),rotation:0,marks:{root:[1,0]}}],
  stairs:[lower,upper].map((id,i)=>({id:'rise',at:[id,0,i?0:7],feet:10,direction:'both'})),
  walls:[1,2,3].map(r=>({a:[lower,r,3],b:[lower,r,4]})),doors:[{id:'door',a:[lower,0,3],b:[lower,0,4]}],
  occupants:[{id:'guardian',at:[upper,3,3]}],actions:[
    {id:'alarm',at:[upper,0,1],encounter:'trial'},{id:'peace',named:true,verb:'inspect',control:'seal'}]};
const scenario={locks:{door:first},rules:{[second]:{revealAfter:first},alarm:{foes:['guardian']},peace:{resolve:'trial'}}};
function reference(){
  const cells=[],edges=[],blocked=['1,2,5','1,2,1'];
  for(const l of [1,2])for(let i=0;i<4;i++)for(let j=0;j<=(l===1?7:3);j++)cells.push([l,i,j].join());
  for(const x of cells)for(const y of cells){
    if(blocked.includes(x)||blocked.includes(y))continue;
    const [l,i,j]=x.split(',').map(Number),[k,u,v]=y.split(',').map(Number);
    if(l!==k||Math.abs(i-u)+Math.abs(j-v)!==1)continue;
    if(l===1&&Math.min(j,v)===3&&Math.max(j,v)===4){if(i===0)edges.push(x+'/'+y+'@5#door')}
    else edges.push(x+'/'+y+'@5#');
  }
  edges.push('1,0,0/2,0,3@10#rise','2,0,3/1,0,0@10#rise');
  const both={visible:[a,b],markers:[]},empty={visible:[],markers:[]};
  return {cells,edges,props:['lower/A/chest/'+a,'lower/B/chest/'+b,'upper/C/rug/'+rug],
    actions:[first+'/'+a,second+'/'+b,take+'/'+rug,'alarm/trial','peace/seal'],encounters:['alarm'],
    states:{entry:both,['approach-'+first]:{...both,markers:[first]},['approach-'+second]:{...both,markers:[second]},
      ['approach-'+take]:{visible:[rug],markers:[take]},['after-'+take]:empty,['reload-'+take]:empty,return:both}};
}
async function main(){
  const dir=fs.mkdtempSync(path.resolve(process.argv[2]??'/tmp','control63-'));
  const f=name=>path.join(dir,name),file=f('jobs.json'),out=f('out');
  fs.writeFileSync(f('notes.md'),'Floor lower\nRoom A: A chest. Open the chest.\nRoom B: A chest. Open the chest.\nFloor upper\nRoom C: A rug. Take the rug.\n');
  const ref=reference();
  C.write(f('survey.json'),plan);C.write(f('rules.json'),scenario);C.write(f('score.json'),ref);
  const good={id:'control',files:['notes.md'],survey:'survey.json',scenario:'rules.json',reference:'score.json',
    interventions:[{type:'setup',role:'author',cause:'synthetic survey'}],disposable:true};
  C.write(file,{version:1,jobs:[{id:'missing',files:['absent.png']},good]});
  const r=await batch(file,out),[bad,ok]=r.results;
  console.log(dir,ok.status,ok.holds.slice(0,8));
  assert.equal(bad.status,'failed');assert(ok.staged);
  const stage=name=>C.read(f('out/control/cache/'+ok.events.find(e=>e.name===name).pin+'.json')).data;
  const brief=stage('brief'),world=stage('fit'),j=stage('play'),visual=stage('pictures'),reg=stage('graph');
  assert.equal(j.final.active.length+j.final.occupants.length,0);
  assert.equal(j.trace.flatMap(x=>x.events).filter(e=>e.type==='trigger').length,1);
  assert.equal(j.head,J.journey(world.geo).head);
  const fromStart=create(world.geo,{closed:['door']},J.hooks(world.geo));
  assert.equal(J.availability(world.geo,fromStart.state,world.geo.actions[1]).revealed,false);
  assert.throws(()=>J.choose(world.geo,fromStart,first),/ineligible/);
  fromStart.dispatch({type:'move',to:[1,0,4]});
  assert.throws(()=>fromStart.dispatch({type:'gate',id:'door',open:true}),/locked/);
  const changed=structuredClone(j.save);changed.decisions[0].head='invalid';
  assert.throws(()=>replay(world.geo,changed,J.hooks(world.geo)),/decision hash/);
  for(const kind of ['props','edges','recovery']){
    const copy=structuredClone(world),run=structuredClone(j);
    if(kind==='props')copy.geo.placements.pop();
    if(kind==='edges')copy.geo.edges.splice(copy.geo.edges.findIndex(e=>e.gate==='rise'),1);
    if(kind==='recovery')run.recovery.pop();
    assert(verify(plan,brief,copy,run,visual,ref).holds.includes('mismatch '+kind));
  }
  const invalid=structuredClone(plan);invalid.floors[0].width=7;
  assert(W.register(invalid).holds.some(h=>h.includes('conflicting width')));
  const block=structuredClone(plan);block.occupants[0].at=block.entry;
  assert(W.assembleWorld(block,W.register(block),brief,scenario).holds.includes('blocked spawn'));
  const rules=structuredClone(scenario);rules.rules[first]={effect:'unsupported'};
  assert(W.assembleWorld(plan,reg,brief,rules).holds.includes('unimplemented rule '+first));
  const cyclic=structuredClone(world.geo);cyclic.actions[0].rule.requires=second;
  assert(J.journey(cyclic).holds.includes('unreachable action '+first));
  const gate=structuredClone(plan);gate.doors[0].oneWay=true;
  const changedWorld=W.assembleWorld(gate,W.register(gate),brief,scenario);
  assert(!changedWorld.geo.edges.some(e=>e.gate==='door'&&String(e.at)==='1,0,3'));
  assert(J.journey(changedWorld.geo).holds.includes('no legal return to entry'));
  const resumed=(await batch(file,out)).results[1];
  assert.equal(resumed.firstDigest,ok.firstDigest);assert(resumed.events.every(e=>e.hit));
  assert.equal(resumed.candidate,ok.candidate);
  const changedFile=f('texture.json');
  C.write(changedFile,{stone:'555555',slab:'666666'});
  C.write(file,{version:1,jobs:[{...good,texture:'texture.json'}]});
  const interrupt=(_id,e)=>{if(e.name==='pictures'&&!e.hit)throw Error('stop after pictures')};
  const edit=(await batch(file,out,interrupt)).results[0];
  const rebuilt=x=>x.events.filter(e=>!e.hit).map(e=>e.name);
  assert.deepEqual(rebuilt(edit),['pictures']);
  assert(edit.holds.includes('stop after pictures'));
  C.write(f('survey.json'),gate);
  const door=(await batch(file,out,(_id,e)=>{if(e.name==='play')throw Error('stop after play')})).results[0];
  assert.deepEqual(rebuilt(door),['graph','fit','play']);
  const native=f('out/control/cache/'+ok.events[0].pin+'.json');
  const stale=C.read(native);stale.method='vision';C.write(native,stale);
  const staleRun=(await batch(file,out,(_id,e)=>{if(e.name==='native')throw Error('stop after native')})).results[0];
  assert(staleRun.events[0].invalid&&!staleRun.events[0].hit);
  console.log(JSON.stringify({control:ok.counts,pin:ok.firstDigest,heads:ok.stage.heads,
    steps:j.steps.length,commands:j.trace.length,views:j.views.length,edges:ref.edges.length,ms:ok.ms,
    reuse:resumed.events.length,texture:rebuilt(edit),door:rebuilt(door),staleRejected:true}));
}
main().catch(e=>{console.error(e);process.exitCode=1});
