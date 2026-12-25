'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {fixtureFactory}=require('./atlas-consequences.cjs');
const {boundary}=require('../../campaign/production-source/outcome-boundary.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const stats={cases:0,withdrawals:0,restores:0,denials:0,bystander:0,stable:0,recovered:0,
  loss:0,interventions:0,continuations:0,retries:0,terminalGrants:0};
const reject=f=>{assert.throws(f);stats.denials++};
function read(name){
  const root=path.resolve(__dirname,'../../private'),target=path.join(root,'campaigns','production-source',name+'.json');
  for(let p=target;;p=path.dirname(p)){
    const s=fs.lstatSync(p);
    assert(s.uid===process.getuid()&&!(s.mode&0o077));
    assert(p===target?s.isFile()&&s.nlink===1:s.isDirectory());
    if(p===root)break;
  }
  return fs.readFileSync(target,'utf8');
}
function run(){
  const files={regional:read('regions-v2'),rules:read('rules'),cast:read('roster-v2')};
  const book=read('optical-v1/branchbook'),formulas=read('optical-v1/dice');
  const {cases,make}=fixtureFactory(files,formulas);
  for(const [index,row] of cases.entries())for(const pass of [false,true]){
    const {receipts,totals,setup}=make([row,cases[(index+1)%cases.length]],pass);
    const cfg=setup({current:1});
    const fresh=()=>boundary(files,book,formulas,cfg);
    const open=mark=>fresh().read(mark.text,mark.head);
    const act=(mark,verb,data={})=>{
      const api=open(mark);
      const cmd={proof:api.proof,request:'v'+mark.head.slice(0,24),verb,...data};
      const next=api.send('actor',cmd,mark.head);
      assert.deepEqual(open(mark).send('actor',cmd,mark.head),next);
      stats.retries++;stats.restores++;
      reject(()=>api.send('other',cmd,mark.head));
      reject(()=>api.send('actor',cmd,next.head));
      reject(()=>open(next).send('actor',cmd,next.head));
      return next;
    };
    const status=(mark,phase,allowed,forward=false)=>{
      const api=open(mark),view=api.view('actor');
      assert.equal(api.campaignEnded,false);assert.equal(view.phase,phase);
      assert.deepEqual(view.permitted,allowed);assert.equal(view.canNext,forward);
      assert.deepEqual(api.view('other'),{observations:[]});
      const witness=api.view('observer');
      assert.deepEqual(Object.keys(witness),['observations']);
      for(const proof of witness.observations)assert.deepEqual(proof,{owner:'observer',visit:'visit0',fallen:true});
      reject(()=>api.view('unknown'));
      if(!forward)reject(()=>api.next(receipts[1],mark.head));
      for(const verb of ['confirm','cancel','continue','aid','preview','deathSave','close'])
        if(!allowed.includes(verb))reject(()=>api.send('actor',{proof:api.proof,request:'other',verb},mark.head));
    };
    const start=fresh().start(receipts[0]);
    status(start,'ready',['preview']);
    const pending=act(start,'preview');
    status(pending,'pending',['cancel','confirm']);
    const cancel=act(pending,'cancel');stats.withdrawals++;
    assert.deepEqual(open(cancel).view('actor'),open(start).view('actor'));
    const impacted=act(act(cancel,'preview'),'confirm');
    status(impacted,'dying',['deathSave','aid']);
    assert.equal(open(impacted).view('observer').observations.length,1);stats.bystander++;
    assert.equal(open(impacted).view('actor').observations[0].total,totals[0]);
    reject(()=>act(impacted,'deathSave',{face:0}));
    reject(()=>act(impacted,'aid',{grant:'outside'}));
    const dead=act(act(impacted,'deathSave',{face:1}),'deathSave',{face:3});
    status(dead,'dead',[]);stats.loss++;
    const stable=[10,11,19].reduce((s,face)=>act(s,'deathSave',{face}),impacted);
    status(stable,'stable',['aid']);stats.stable++;
    const treated=act(stable,'aid',{grant:'healing'});
    status(treated,'awake',['continue']);stats.interventions++;
    const awake=act(impacted,'deathSave',{face:20});
    status(awake,'awake',['continue','aid']);stats.recovered++;
    for(const saved of [awake,treated]){
      const settled=act(saved,'continue');
      status(settled,'settled',[],true);
      const reader=open(settled);
      reject(()=>reader.next(receipts[0],settled.head));
      reject(()=>reader.next(receipts[1],saved.head));
      const resumed=reader.next(receipts[1],settled.head);
      assert.equal(open(resumed).view('actor').phase,'ready');
      assert.deepEqual(open(resumed).view('observer'),open(impacted).view('observer'));
      assert.equal(open(resumed).view('actor').observations.length,open(settled).view('actor').observations.length);
      stats.continuations++;
    }
    const changed=JSON.parse(dead.text);
    changed.decision='f'.repeat(64);
    const text=JSON.stringify(changed);
    reject(()=>fresh().read(text,digest(text)));
    stats.cases++;
  }
  assert.equal(stats.cases,12);assert.equal(stats.continuations,24);
  console.log('PASS',JSON.stringify(stats));
  console.log('LIMIT six guarded formulas with synthetic sheets and owner-supplied aid. Local loss holds the review only. No campaign conclusion or playable command.');
}
try{run()}catch(e){
  const lines=String(e.stack).split('\n').flatMap(s=>s.match(/(?:outcome-boundary|atlas-recovery|atlas-consequences|record)\.cjs:\d+/g)||[]);
  console.error('Outcome boundary stopped',lines.join(' '));process.exitCode=1;
}
