'use strict';
// Supplemental measured-control protocol. Generate, execute and grade in separate processes.
const fs = require('node:fs'), {createHash,randomInt} = require('node:crypto');
const assert = require('node:assert/strict');
const dir = 'private/priority-pipeline/69/measure69/measured/';
const read = p=>JSON.parse(fs.readFileSync(dir+p+'.json'));
const write = (p,data)=>fs.writeFileSync(dir+p+'.json',JSON.stringify(data),{flag:'wx',mode:0o600});
const hash = p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const fingerprint = () => Object.fromEntries([__filename,dir+'input.json',dir+'reference.json',
  'campaign/reconciliation69/index.cjs','campaign/reconciliation69/measure.cjs',
  'campaign/mapmaking/v2/unified/index.cjs'].map(p=>[p,hash(p)]));

// Independently surveyed rectangles separated by a thick partition with one threshold.
// An overpainted wall and courtyard void appear as floor on the candidate mask.
function freeze() {
  fs.mkdirSync(dir,{mode:0o700});
  const left=randomInt(5,10), right=randomInt(5,10), h=randomInt(8,14);
  const width=left+right+1, through=randomInt(1,Math.floor(h/2)), gap=randomInt(Math.ceil(h/2),h-1);
  const courtyard=[randomInt(1,left-1),randomInt(1,h-1)];
  const cells=[];
  for (const [start,end] of [[0,left],[left+1,width]]) {
    for(let x=start;x<end;x++) for(let y=0;y<h;y++) {
      if (x!==courtyard[0] || y!==courtyard[1]) cells.push([x,y]);
    }
  }
  cells.push([left,through]);
  const edges=[];
  for (const a of cells) for (const b of cells)
    if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])===1) edges.push(a+'>'+b);
  write('reference',{cells:cells.map(String),edges});
  const wall=[],rows=[];
  for(let y=0;y<h;y++) {
    if(y!==through) wall.push([left,y]);
    rows.push('.'.repeat(left)+(y===through||y===gap?'.':'#')+'.'.repeat(right));
  }
  const plan={version:1,feet:5,entry:['A',0,0],floors:[{id:'A',layer:1,height:0,rows}],
    doors:[{id:'threshold',a:['A',through,left-1],b:['A',through,left]}],walls:[],stairs:[]};
  write('input',{plan,options:{layers:{A:{wall,void:[courtyard]}}}});
  write('lock',fingerprint());
  console.log(hash(dir+'lock.json'));
}

function run() {
  const {plan,options}=read('input');
  const {reconcile}=require('../campaign/reconciliation69/index.cjs');
  write('attempt',{lock:hash(dir+'lock.json')});
  const t=performance.now(), cpu=process.cpuUsage();
  const result=reconcile(plan,options);
  const elapsedMs=performance.now()-t, used=process.cpuUsage(cpu);
  write('first',{result,elapsedMs,processCpuMs:(used.user+used.system)/1000});
}

function score() {
  const truth=read('reference'), {plan}=read('input'), {result,elapsedMs,processCpuMs}=read('first');
  const {compile}=require('../campaign/mapmaking/v2/unified/index.cjs');
  function grade(source) {
    const {geo,ok}=compile(source,{inspection:true});
    assert(ok);
    const xy=([,y,w])=>String([source.floors[0].rows[0].length-1-w,y]);
    const cells=new Set(Object.values(geo.places).flatMap(p=>p.cells.filter(c=>!c.solid).map(c=>xy(c.at))));
    const edges=new Set(geo.edges.map(e=>xy(e.at)+'>'+xy(e.landing)));
    const diff=(a,b)=>[...a].filter(k=>!b.has(k)).length;
    return {hits:truth.cells.length-diff(truth.cells,cells),extra:diff(cells,new Set(truth.cells)),
      adjacency:edges.size,wrong:diff(edges,new Set(truth.edges)),missing:diff(truth.edges,edges)};
  }
  const summary={before:grade(plan),after:grade(result.plan),holds:result.holds.length,
    changes:result.changes.length,elapsedMs,processCpuMs,promotion:false};
  console.log(summary);
  assert(summary.before.wrong>0 && !summary.after.wrong && !summary.after.missing &&
    !summary.after.extra && summary.after.hits===truth.cells.length);
  assert.deepEqual(result.plan.doors,plan.doors);
}
const [, ,action,pin]=process.argv;
if (action==='freeze') freeze();
else {
  assert.equal(hash(dir+'lock.json'),pin);
  assert.deepEqual(read('lock'),fingerprint());
  if (action==='run') run();
  else {assert.equal(action,'score');score();}
}
