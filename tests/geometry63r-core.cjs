'use strict';
// Offline inspection runner. No grader, reference tiles, journeys or approval.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {adapt}=require('../campaign/reconciliation69/benchmark/atlas.cjs');
const {reconcile}=require('../campaign/reconciliation69/index.cjs');
const atlas=require('../campaign/mapmaking/atlas63/index.cjs');
const read=p=>JSON.parse(fs.readFileSync(p));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function inspect(mode,source,out,archive,prior) {
  assert.equal(!!archive,!!prior,'supply both earlier observations or neither');

  const save=(name,data)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(data),
    {mode:0o600,flag:'wx'});
  const pin=()=>({reader:atlas.version(),runner:sha(__filename),readerRunner:sha(__filename.replace(/\.cjs$/,'.py')),
    adapter:sha(require.resolve('../campaign/reconciliation69/benchmark/atlas.cjs')),
    kernel:sha(require.resolve('../campaign/reconciliation69/index.cjs')),
    measure:sha(require.resolve('../campaign/reconciliation69/measure.cjs')),
    sources:[source,archive,prior].filter(Boolean).map(sha)});
  if(mode==='pin')return save('inputs',pin());
  assert.equal(mode,'inspect');
  const file=path.join(out,'observations.json');
  const before=read(path.join(out,'inputs.json'));
  assert.deepEqual(pin(),before);
  const current=read(file);
  assert(current.sheets.every(s=>s.source.sha256===before.sources[0]));
  const run=(name,report,older,audit)=>{
    if(!report.plan) return save(name,{output:null,holds:report.holds});
    const {plan,options}=adapt(report,older,audit);
    save(name,{output:reconcile(plan,options)});
  };
  run('fresh',current);
  if(archive) {
    const v2=read(archive),v1=read(prior);
    run('historical',v2,v1);
    run('multi-input',v2,v1,current);
  }
  assert.deepEqual(pin(),before);
  save('complete',{status:'inspection-only',promotion:false,observationHash:sha(file)});
}
if(require.main===module){
  if(process.argv.length===2){controls();process.exit(0)}
  process.umask(0o077);
  assert([5,7].includes(process.argv.length),'pin|inspect SOURCE NEW_DIR [V2_OBSERVATIONS V1_OBSERVATIONS]');
  inspect(...process.argv.slice(2));
}
module.exports={inspect};

function controls(){
  const id='art',rows=['.....'];
  const grid={x:0,y:0,cols:5,rows:1,dx:16,dy:16};
  const sheet={id,source:{sha256:'test'},holds:[],calibration:{grid,holds:[],feet:5},
    surface:{rows,walls:[],evidence:{coveragePct:[[100,80,80,80,80]],centerPct:[[100,55,55,55,55]],
      conflictPct:[[0,0,0,0,0]]}},passages:{doors:[]}};
  const plan={version:1,feet:5,floors:[{id,layer:1,rows,height:0,rotation:0,marks:{}}],
    entry:[id,0,0],stairs:[],walls:[],doors:[]};
  const report={sheets:[sheet],holds:[],plan};
  const old=structuredClone(report),audit=structuredClone(report);
  old.sheets[0].surface.rows=['...##'];
  const fresh=audit.sheets[0];
  fresh.surface.rows=['..#.#'];
  fresh.surface.evidence.regions={projectedRows:rows,auditedRows:['..###'],verifiedRows:['..#.#']};
  fresh.passages.doors=[{a:[0,0],b:[0,1],open:false}];
  const run=(...args)=>{
    const {plan,options}=adapt(...args);
    return reconcile(plan,options);
  };
  assert.deepEqual(run(report,old).plan.floors[0].rows,rows);
  const result=run(report,old,audit);
  assert.deepEqual(result.plan.floors[0].rows,rows);
  const {options}=adapt(report,old,audit);
  assert.deepEqual(options.layers.art.evidence.sameSourceDisputes,[[2,0],[4,0]]);
  assert.equal(result.holds.filter(h=>h.reason.startsWith('disputed center')).length,2);
  assert.equal(result.links.length,0);
  assert(result.holds.some(h=>h.reason==='unconfirmed door'));
  assert.equal(require('../campaign/reconciliation69/index.cjs').reachable(result).length,1);
  fresh.calibration.grid.x++;
  assert.throws(()=>adapt(report,old,audit));
  const scaled=structuredClone(report);
  scaled.sheets[0].calibration.feet=10;
  scaled.sheets[0].passages.doors=fresh.passages.doors;
  const layer=adapt(scaled).options.layers.art;
  assert.deepEqual(layer.observedDoors,[{a:[1,1],b:[2,1]}]);
  assert.equal(layer.evidence.centerPct[0].length,10);
  assert.equal(layer.grid.dx,8);
  console.log('Held disagreement, prior support, verified recovery, unresolved gate, grid mismatch and expanded scale passed');
}
