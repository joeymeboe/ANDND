'use strict';
// Cross-check the exhaustive projected search with both the actual reader
// menus and seeded command histories. No caller supplied results or slots.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {explore}=require('../../campaign/production-source/regions-reach.cjs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {Area:A,AreaPlay:P,Characters:C,DMRules:R}=require('../../campaign/game-runtime.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const root=path.resolve(__dirname,'../../private/campaigns');
const summary={menuComparisons:0,actors:0,witnesses:0,replays:0,retries:0,cancellations:0,rolls:0,
  mappedDecisions:0,readerStops:0,refusals:0,untouchedClocks:0,grantedExternalFacts:0};
let stage='inputs';
function file(name){
  const where=path.join(root,name);
  for(const target of [path.dirname(root),root,path.dirname(where),where]){
    const s=fs.lstatSync(target);
    assert(s.uid===process.getuid()&&!(s.mode&0o077));
    assert(target===where?s.isFile()&&s.nlink===1:s.isDirectory());
  }
  return fs.readFileSync(where,'utf8');
}
const source=k=>file('production-source/'+k+'.json');
function denied(fn){assert.throws(fn);summary.refusals++;}
function reader(raw){
  assert.equal(digest(raw),'71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a');
  const a=A.read(raw);
  assert.equal(a.startLevel,1);
  assert(!a.clock&&!a.journey);
  assert(a.routes.every(r=>r.back));
  return a;
}
const option=o=>o.verb+'/'+o.id;
function menus(a,graph,actor){
  const base=P.create(a,{play:'comparison',rng:2,seed:0});
  const available=graph.labels;
  let choices=0;
  for(const v of graph.states){
    const frame=graph.projection(v);
    // Reader options depend only on place, held facts, attempt ownership,
    // and the excluded item / external / party actions. This object is
    // for a read-only menu comparison and is never sent to the writer.
    const sample={...base,actor,at:{...base.at,[actor]:frame.place},
      known:{...base.known,[actor]:frame.known},attempts:frame.attempted.map(k=>actor+'/'+k)};
    const expected=v.options.map(option).sort();
    const actual=P.options(a,sample).map(option).filter(k=>available.has(k)).sort();
    assert.deepEqual(actual,expected);
    assert(!frame.known.includes(a.encounter.victoryFact));
    choices+=actual.length;
    summary.menuComparisons++;
  }
  const m=graph.summaries;
  assert.equal(choices,m.transitions-m.rollForks+m.finishChoices);
}
// Search a deterministic seed for a requested branch before the first
// action. This mirrors the portable 32-bit stream. The reader rolls again.
function seedFor(actions,events,character){
  const targets=actions.filter(x=>x.verb==='check').map(x=>{
    const e=events.find(t=>t.id===x.id);
    assert(e.skill!=='Stealth');
    return {target:e.dc-C.skill(character,e.skill),pass:x.pass};
  });
  for(let seed=0;seed<65536;seed++){
    let state=seed;
    const match=targets.every(t=>{
      for(;;){
        state=(state+0x9e3779b9)>>>0;
        let y=state;
        y=Math.imul(y^(y>>>16),0x21f0aaad);
        y=Math.imul(y^(y>>>15),0x735a2d97);
        y=(y^(y>>>15))>>>0;
        if(y<4294967280)return (1+y%20>=t.target)===t.pass;
      }
    });
    if(match)return seed;
  }
  assert.fail();
}
function isolated(world,q,sheet){
  const scene=Object.fromEntries(q.requires.map(p=>[p.key,p.is]));
  assert(q.scope==='discovery'&&q.requires.every(p=>p.subject==='scene'));
  const frame={id:'visit',decision:q.id,region:q.region,trigger:null,place:q.options.place,variant:0,
    participants:[{actor:sheet.id,facts:{}}],present:[sheet.id],witnesses:[sheet.id],reports:[],scene};
  const api=world.tour({id:'sample',party:[sheet],visits:[frame]});
  const command=(s,verb,more)=>api.send(s,{verb,actor:sheet.id,visit:frame.id,revision:s.revision,
    request:'k'+s.revision,...more},{play:'sample',revision:s.revision,frame});
  const pending=command(api.start(),'prepare',{});
  const results=new Map();
  // Evaluate the regional definitions once per possible face and sheet.
  for(let d=1;d<=20;d++)results.set(d,command(pending,'confirm',{faces:[[d]]}).results[0]);
  return results;
}
function witness(a,graph,actor,character,table,actions){
  const seed=seedFor(actions,graph.tests,character);
  const initial=()=>P.create(a,{play:'rehearsal',rng:2,seed});
  let s=initial();
  const send=action=>{
    const cmd=P.request(a,s,action);
    const next=P.step(a,s,cmd);
    assert.equal(P.step(a,next,cmd),next);
    assert.equal(next.tick,s.tick);
    assert.equal(next.scheduled.length,0);
    summary.untouchedClocks++;
    summary.retries++;
    s=next;
  };
  if(actor==='ally')send({verb:'switch'});
  const other=actor==='ally'?'hero':'ally';
  for(const action of actions){
    const {verb,id}=action;
    assert(P.options(a,s).some(o=>o.verb===verb&&o.id===id));
    const prior=s;
    send({verb,id});
    if(verb==='check'||verb==='finish'){
      assert(s.pending);
      const cancel=P.step(a,s,P.request(a,s,{verb:'cancel'}));
      for(const k of ['at','known','attempts','rolls','random','ending','tick'])assert.deepEqual(cancel[k],prior[k]);
      assert(!cancel.pending);
      summary.cancellations++;
      send({verb:'confirm'});
      denied(()=>P.step(a,s,P.request(a,s,{verb,id})));
      if(verb==='check'){
        const result=s.rolls.at(-1);
        const expected=table.get(id).get(result.value);
        assert.equal(result.success,action.pass);
        assert.equal(result.success,expected.success);
        assert.deepEqual(expected.totals,[result.value+result.add]);
        assert.equal(s.known[actor].includes(graph.tests.find(t=>t.id===id).fact),action.pass);
        if(expected.discovery)assert(s.known[actor].includes(expected.discovery));
        summary.rolls++;
      }else{
        assert.equal(s.ending,id);
        assert(!P.options(a,s).some(o=>o.verb==='finish'));
        summary.readerStops++;
      }
    }
    assert.equal(s.at[other],a.entry);
    assert(!s.known[other].length&&!s.known[actor].includes(a.encounter.victoryFact));
  }
  let replay=initial();
  for(const h of s.history)replay=P.step(a,replay,P.request(a,replay,structuredClone(h.action),h.id));
  assert.deepEqual(replay,s);
  summary.replays++;summary.witnesses++;
}
function run(){
  const raw=source('intro');
  const stageFile=file('production-maps/intro.andnd');
  denied(()=>explore(raw+' '));
  denied(()=>reader(stageFile+' '));
  const files={regional:source('regions-v2'),cast:source('roster-v2'),rules:source('rules')};
  const world=load(files),book=JSON.parse(files.regional);
  const a=reader(stageFile);
  const graphs=[explore(raw),explore(raw,true)];
  assert.deepEqual(graphs[0].summaries,graphs[1].summaries);
  const m=graphs[0].summaries;
  assert.equal(m.noReturn+m.noLocalStop,0);
  assert.equal(m.completeVerdicts,2**m.checks);
  assert.equal(m.verdictPatterns,3**m.checks);
  assert.equal(m.directions,2*a.routes.length);
  assert.equal(m.guaranteedStopStates,m.states);
  assert.equal(m.reachableStops,2);
  assert.equal(m.definedStops,3);
  assert.equal(m.reachableStopPatterns,90);
  assert.equal(m.states,11040);
  assert.equal(m.transitions,25416);
  const actual=graphs[0].source;
  const unmet=actual.events.filter(q=>q.on==='finish'&&!graphs[0].paths.some(p=>p.at(-1)?.verb==='finish'&&p.at(-1).id===q.id));
  assert.equal(unmet.length,1);
  const dependencies=new Set(unmet[0].needs);
  for(const fact of dependencies){
    const producer=actual.events.find(e=>e.fact===fact);
    for(const requirement of producer?.needs||[])dependencies.add(requirement);
  }
  assert(dependencies.has(a.encounter.victoryFact));
  assert.equal(actual.entry,a.entry);
  assert.deepEqual(actual.events.map(e=>A.canonical(e)).sort(),a.events.map(e=>A.canonical(e)).sort());
  assert.equal(actual.routes.length,a.routes.length);
  for(const r of actual.routes){
    const match=a.routes.find(x=>x.id===r.id&&x.from===r.from&&x.to===r.to);
    assert(match?.back);assert.deepEqual(match.needs||[],r.needs);
  }
  const merged=new Set();
  const signatures=g=>g.states.map(q=>[q.p,q.known,q.attempts,q.stable,q.possible,q.direct].join('/')).sort();
  assert.deepEqual(signatures(graphs[0]),signatures(graphs[1]));
  for(const [i,actor] of ['hero','ally'].entries()){
    const graph=graphs[i],character=C.intro(i?'fighter':'wizard',actor),sheet=R.fromCharacter(C,character);
    const table=new Map();
    for(const event of graph.tests){
      const q=book.tests.find(q=>q.id==='intro-'+event.id);
      assert(q&&q.options.place===event.at&&q.passBranch===event.fact);
      table.set(event.id,isolated(world,q,sheet));
      merged.add(event.id);
    }
    stage='menus';
    menus(a,graph,actor);
    stage='witness';
    for(const actions of graph.paths)witness(a,graph,actor,character,table,actions);
    summary.actors++;
  }
  summary.mappedDecisions=merged.size;
  assert.equal(merged.size,m.checks);
  assert.equal(summary.readerStops,m.reachableStopPatterns*2);
  assert.equal(summary.witnesses,(m.verdictPatterns+m.reachableStopPatterns)*2);
  console.log(JSON.stringify({...m,...summary}));
}
try{run();}catch(e){
  const lines=String(e.stack).split('\n').flatMap(s=>s.match(/(?:regions-v2|regions-reach|record|dm-rules|area-play)\.(?:cjs|js):\d+/g)||[]);
  console.error('Offline reachability failed',stage,lines.join(' '));process.exitCode=1;
}
