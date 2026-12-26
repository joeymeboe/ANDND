'use strict';
// F4.2. Only run the pinned, offline journey blocks. Do not run the old
// fixture's file writer or persist any journal, label, choice, or route ID.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createRequire}=require('node:module'),{isDeepStrictEqual:eq}=require('node:util');
const G=require('../campaign/room-geometry43.cjs'),C=require('../campaign/mapmaking/v2/release/catalog.cjs');
const {audit}=require('../campaign/connected-floors-audit.cjs');
const D=require('../campaign/dm-house43.cjs'),T=require('../campaign/dm-house-crossings43.cjs');
const root=path.resolve(__dirname,'../private/campaigns/production-source/house');
const evidence=path.resolve(__dirname,'../evidence/production/connected-floors/chat4');
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
const hashes={
 'checks43.cjs':'a6997721d57a57bb4f87f9b7ee6f9291b05ae6c96a25ecd436c6cf09236e5372',
 'earned43.cjs':'85ce1a206caca377bba488530b71e2049e704a16ab28827cb83efa721f64217b',
 'visits43.cjs':'222964eb10f0ca6779845ebc26f63347d1c060d067b2c2bf91273c60d8f4997e',
 'travel-38dc142d5108c066.json':'38dc142d5108c0667292cedd84a236c1008afccab70f2ebf1c84e3ce8c0c08d4'
};
function read(name){
  const file=path.join(root,name),s=fs.lstatSync(file);
  check(s.isFile()&&s.nlink===1&&fs.realpathSync(file)===file&&s.uid===process.getuid()&&!(s.mode&0o077),'fixture permissions');
  const bytes=fs.readFileSync(file);
  check(G.hash(bytes)===hashes[name],'fixture pin');
  return bytes.toString();
}
// Inject the observing reader solely into the private helpers, without
// patching require.cache, source files, fs or any production method.
function fixtures(reader,adapt=f=>f){
  const helper=name=>path.join(root,name);
  function load(name){
    const file=helper(name),local=createRequire(file),mod={exports:{}};
    const resolve=id=>id==='./checks43.cjs'?f:local.resolve(id)===require.resolve('../campaign/dm-house43.cjs')?
      {open:()=>reader}:local(id);
    vm.compileFunction(read(name),['module','require'],{filename:file})(mod,resolve);
    return mod.exports;
  }
  const f=adapt(load('checks43.cjs')),earned=load('earned43.cjs');
  const script=read('visits43.cjs');
  const blocks=script.slice(script.indexOf(' {const a='),script.indexOf(' const left=expected.'))
    .trim().split(/\n (?=\{const a=)/);
  return blocks.map(block=>{
    const run=vm.compileFunction("'use strict';\n"+block,['f','require','record']);
    return record=>run(f,id=>{check(id==='./earned43.cjs','unexpected helper');return earned},record);
  });
}
function run(){
  const {cases,stats}=audit(),previous=JSON.parse(read('travel-38dc142d5108c066.json'));
  const dm=D.open(),g=G.load(G.full),sources=require('../campaign/dm-house-sources43.cjs').sources();
  const world=T.bind(sources,g),index=new Map(cases.map(c=>[c.token,c]));
  const paths=Object.values(previous.cases),coverage=new Set(paths.flatMap(p=>p.path));
  check(g.edition===previous.inventory&&G.full===previous.geometry&&coverage.size===cases.length&&
    cases.every(c=>coverage.has(c.token))&&stats.head===require(evidence+'/proof.json').inventory.head,'inventory drift');
  const accepted=new Set(),refused=new Set(),blocked=new Set(),interrupted=new Set();
  const mismatches=new Map(),problems=[],starts=new Map(),cache=new Map(),observations=new WeakMap();
  const counter={commits:0,grouped:0,solo:0,interrupted:0,reusedChoices:0,completed:0,skipped:0};
  function verify(before,after){
    const s=before.play,n=after.play,pending=s.pending,token=pending?.key;
    if(pending?.op!=='go')return;
    const e=index.get(token),actor=s.actor;
    const plan=world.plan({...s,pending:null},token);
    const rows=dm.resolve(after,{play:n.play,edition:dm.revision,rules:dm.rules,head:dm.head(after),revision:n.revision});
    const events=rows.filter(x=>x.cause==='travel');
    const expect=(v,reason)=>{if(!v)mismatches.set(token,reason)};
    if(!plan||!e){expect(false,'no-plan');return}
    if(!events.length){
      expect(n.crossings===s.crossings&&plan.who.every(k=>s.members[k].steps===n.members[k].steps),'interrupted-cost');
      interrupted.add(token);counter.interrupted++;return;
    }
    expect(s.members[actor].place===e.origin&&plan.to===e.destination&&eq(plan.seats[0],e.landing),'plan');
    expect(events.length===plan.who.length&&n.crossings===s.crossings+1&&plan.charge===1,'charge');
    for(const [i,k] of plan.who.entries()){
      const m=n.members[k];
      expect(events.filter(v=>v.target===k&&v.data.token===token&&v.data.charge===1).length===1&&
        m.steps===s.members[k].steps+1,'ledger');
      expect(m.place===e.destination&&eq(m.position,plan.seats[i])&&m.last===e.reverse,'landing');
      if(i)expect(!eq(m.position,e.landing)&&e.alternatives.some(at=>eq(at,m.position)),'group-seat');
    }
    if(e.landing&&!blocked.has(token)){
      const denied=world.plan({...s,pending:null},token,[e.landing]);
      expect(denied===null,'occupied-landing');
      if(!denied)blocked.add(token);
    }
    accepted.add(token);counter.commits++;counter[s.grouped?'grouped':'solo']++;
  }
  const reader={...dm,
    start(input){
      const k=C.hash(input);
      if(!starts.has(k))starts.set(k,dm.start(input));
      return starts.get(k);
    },
    scene(state){
      if(!observations.has(state)){
        const o=dm.scene(state),s=state.play;
        if(!o.paused&&!o.concluded&&!o.pending&&!o.combat){
          for(const t of world.at(o.place)){
            if(!refused.has(t)&&!o.actions.some(a=>a.op==='go'&&a.target===t)&&!world.plan(s,t))refused.add(t);
          }
        }
        observations.set(state,o);
      }
      return observations.get(state);
    },
    choose(before,cmd){
      check(cmd.head===dm.head(before),'stale command');
      const k=C.hash(cmd);
      if(cache.has(k)){counter.reusedChoices++;return cache.get(k)}
      const after=dm.choose(before,cmd);
      verify(before,after);cache.set(k,after);return after;
    }
  };
  const blocks=fixtures(reader);
  check(blocks.length===paths.length,'block count');
  for(const [i,visit] of blocks.entries()){
    if(paths[i].path.every(t=>accepted.has(t))){counter.skipped++;continue}
    try{
      visit((name,a)=>{
        const history=a.journal().ledger.events.filter(e=>e.cause==='travel').map(e=>e.data.token);
        check(eq(previous.cases[name].path,history),'journey change');counter.completed++;
      });
    }catch(err){
      problems.push({fixture:i+1,reason:err.message==='journey change'?'journey change':'fixture stopped',
        line:err.stack?.match(/checks43\.cjs:(\d+)/)?.[1]??null});
    }
  }
  const tally=(list,field)=>list.reduce((o,c)=>{o[c[field]]=(o[c[field]]||0)+1;return o},{});
  const passed=cases.filter(c=>accepted.has(c.token)&&!mismatches.has(c.token));
  const held=cases.filter(c=>!accepted.has(c.token)||mismatches.has(c.token));
  const report={task:'F4.2',head:stats.head,reader:dm.revision,rules:dm.rules,survey:G.full,
    prior:{sameReader:previous.reader===dm.revision,directions:coverage.size},
    total:cases.length,passed:passed.length,bySeam:tally(passed,'seam'),byMode:tally(passed,'mode'),
    byArrival:tally(passed,'requires'),paired:passed.filter(c=>accepted.has(c.reverse)).length,
    offerAndPlanDenied:refused.size,occupiedPlannerRefusals:blocked.size,
    interruptedDirections:interrupted.size,uniqueChoices:cache.size,...counter,
    geometryOnly:held.filter(c=>!accepted.has(c.token)&&!refused.has(c.token)).length,
    held:held.map(c=>({ordinal:cases.indexOf(c)+1,seam:c.seam,reason:mismatches.get(c.token)||
      (refused.has(c.token)?'refused only':'no current replay')})),problems};
  console.log(JSON.stringify(report));
  if(process.argv.includes('--record'))fs.writeFileSync(evidence+'/journeys.json',JSON.stringify(report,null,2)+'\n');
  if(held.length||problems.length)process.exitCode=1;
}
module.exports={fixtures};
if(require.main===module)try{run()}catch(e){
  console.error('F4.2 setup held at',e.stack?.match(/connected-floor-journeys\.cjs:(\d+)/)?.[1]);process.exitCode=1;
}
