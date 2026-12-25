// Read-only W8/W12 evidence join. A public browser result has no authority
// to populate a hardware row. Matching version labels alone are insufficient.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('node:vm'),{createHash}=require('node:crypto');
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const root=path.join(__dirname,'../evidence/production/29');
const get=name=>fs.readFileSync(path.join(root,name),'utf8');
const pin=files=>sha(files.map(name=>name+' '+sha(get(name))).join('\n'));
const names=['blocks38.json','blocks38-b.json','blocks38-c.json','limits31.json',
  'returns38.json','pressure38.log','grid-blocks38.log','inside-blocks38.log','retention31.cjs'];
const read=name=>JSON.parse(get(name));
const candidate='cd063c4b3cd0e0212b3437053189dad9c88cd59aa1641c475163ef95c9afc224';
const data={traces:names.slice(0,3).map(read),limits:read(names[3]),returns:read(names[4]),
 pressure:get(names[5]),grid:get(names[6]),inside:get(names[7])};
const harness=fs.readFileSync(path.join(__dirname,'production-workload.cjs'),'utf8');
a.equal(sha(harness),'153d8ad6a103f69c208eaf72ffb26e2355d5c39725c20bea7893c5af85462da5');
const body=harness.slice(0,harness.indexOf('async function run()'))
 .replace(/^const \[apk,game\].*$/m,'const game='+JSON.stringify(candidate)+';');
const validate=vm.compileFunction(body+'\nreturn validate',['require'])(require);
const tool=get('retention31.cjs');
a.equal(sha(tool),'389fd9e0cb66ed37e1254b44604af3910795814310cfd413464f3b41b496a30b');
const returned=vm.compileFunction(tool.slice(tool.indexOf('function check('),tool.indexOf("if(process.argv.includes('--audit'))"))+'\nreturn check',['a'])(a);
function matrix({traces,limits,returns,pressure,grid,inside}){
 a.deepEqual(limits,read('limits31.json'));
 a.equal(sha(get('limits31.json')),'dff9a9e6ef788248e457a4cce08e90d5a7efe58cb5fe779e7101dc8fed076cbb');
 a.equal(traces.length,3);
 a.equal(new Set(traces.map(t=>sha(JSON.stringify(t)))).size,3);
 for(const t of traces){validate(t);a.equal(t.chromium,limits.chromium);a.equal(t.seed,limits.seed)}
 a.equal(returns.digest,candidate);a.equal(returns.seed,limits.seed);a.equal(returns.chromium,limits.chromium);
 a.deepEqual(returns.viewport,[320,568]);returned(returns);
 a.equal(returns.retention.at(-1).passes,12);
 a.deepEqual(returns.decision.rev,[30,31]);a.deepEqual(returns.decision.generations,[32,32,33]);
 const table={};
 for(const [name,{limit}] of Object.entries(limits.budget)){
   const vals=traces.map(t=>t[name]).sort((a,b)=>a-b);
   a(vals.every(n=>Number.isFinite(n)&&n>0));a(vals[1]<=limit);
   table[name]={median:vals[1],max:vals[2],limit};
 }
 a(grid.startsWith(candidate+' ')&&inside.startsWith(candidate+' '));
 const frames=[...grid.matchAll(/(\d+) frames, board, canvas, doorway and grid drift 0 CSS px/g)];
 a.equal(frames.length,8);
 const centers=[...inside.matchAll(/(?:bakery|loft) · (\d+) square centres, tap-only movement/g)];
 a.equal(centers.length,2);
 a(pressure.includes('Isolated public HTML '+candidate+' ')&&pressure.includes(limits.chromium));
 a(pressure.includes('Native quota refusal at 282 free')&&pressure.includes('committed once at 284 free'));
 a(pressure.includes('Critical memory notification accepted')&&pressure.includes('Two arrivals, one write per transition, no repeated request'));
 a(pressure.includes('Board SHA-256 '+traces[0].checkpoints.find(c=>c.label==='return').sha));
 a(pressure.includes('downloaded format 3 bytes 159366 restored revision 2365'));
 return {scope:'isolated-public-browser',candidate,seed:limits.seed,chromium:limits.chromium,viewport:returns.viewport,
    table,retainedPasses:returns.retention.at(-1).passes,frames:frames.reduce((n,m)=>n+Number(m[1]),0),
    centers:centers.reduce((n,m)=>n+Number(m[1]),0),portableBytes:159366,checkpoint:returns.decision.post,
    productionScene:null,device:null,processPeak:null,installationReserve:null,androidPressure:null,
    energy:null,thermal:null,hardwareApproval:false};
}
const report=matrix(data);
for(const change of [d=>d.traces.pop(),d=>d.traces[2]=d.traces[0],d=>d.traces[0].game='stale',
 d=>d.limits.budget.boardMs.limit++,d=>d.returns.digest='other',d=>d.returns.retention.at(-1).nodes++,
 d=>d.returns.suspended.audioMs++,d=>d.returns.decision.generations[2]++,d=>d.grid=d.grid.replace('drift 0','drift 1'),
 d=>d.pressure=d.pressure.replace('no repeated request','retried'),d=>d.inside=d.inside.replace('loft','other')]){
 const changed=structuredClone(data);change(changed);a.throws(()=>matrix(changed));
}
const payload=JSON.stringify({inputs:pin(names),...report},null,2)+'\n';
const file=path.join(root,'profile38.json');
if(process.argv.includes('--record'))fs.writeFileSync(file,payload,{flag:'wx'});
a.equal(get('profile38.json'),payload);
console.log('PASS combined evidence',sha(payload),'three traces, twelve returns, six medians, unchanged limits, 11 rejection cases.');
console.log('PASS public control, pressure and restore receipts',report.frames,'steady frames and',report.centers,'centers.');
console.log('HOLD no production scene or physical device, process peak, install reserve, Android pressure, energy or thermal evidence.');

// Bind the later signed observation without pooling two different programs.
if(process.argv.includes('--signed39')){
 const page=require('./pinned-android-html.cjs')('0.39');
 const id=sha(page),life=read('returns39.json');
 const traceNames=['../31/trace39.json','trace39-b.json','trace39-c.json'];
 const traces=traceNames.map(read),trace=traces[0];
 a.notEqual(id,candidate);
 a.equal(id,trace.game);a.equal(id,life.digest);
 a.equal(life.chromium,trace.chromium);a.equal(life.chromium,data.limits.chromium);
 a.deepEqual(life.viewport,[320,568]);a.equal(life.seed,data.limits.seed);
 const hostBody=body.replace(candidate,id);
 a.notEqual(hostBody,body);
 const validateSigned=vm.compileFunction(hostBody+'\nreturn validate',['require'])(require);
 a.equal(new Set(traces.map(t=>sha(JSON.stringify(t)))).size,3);
 for(const t of traces){
    validateSigned(t);
    a.equal(t.chromium,life.chromium);a.equal(t.seed,life.seed);
 }
 returned(life);
 a.deepEqual(life.decision,data.returns.decision);
 const comparison={};
 for(const [k,{limit}] of Object.entries(data.limits.budget)){
    const samples=traces.map(t=>t[k]);
    a(samples.every(n=>Number.isFinite(n)&&n>0));
    const [min,median,max]=samples.slice().sort((x,y)=>x-y);
    comparison[k]={min,median,max,limit,above:samples.map(n=>n>limit)};
    a(median<=limit);
 }
 const payloads=['../31/signed39.log','../31/profile39.log','../30/returns39.log','../30/interrupt39.log',
   '../20/isolation39.log','host39.log'];
 for(const file of payloads)a(get(file).includes(id));
 const packageHash=require('./production-dm-releases.cjs')['0.39'][0];
 a(get('../31/delivery39.log').includes(packageHash));
 const frames=[...get('../31/grid39.log').matchAll(/(\d+) frames, board, canvas, doorway and grid drift 0 CSS px/g)];
 a.equal(frames.length,8);
 const total=frames.reduce((n,m)=>n+Number(m[1]),0);
 const centers=[...get('../31/interior39.log').matchAll(/(?:bakery|loft) · (\d+) square centres, tap-only movement/g)];
 a.equal(centers.length,2);
 const snapshots=traces.map(t=>Math.max(t.peakSampledHeapBytes,...t.checkpoints.map(c=>c.heapBytes)));
 const apkBytes=fs.statSync(path.join(__dirname,'../ANDND-0.39.apk')).size;
 const allowance=6290954+2*1024*1024;
 a(data.pressure.includes('old pair plus candidate 6290954'));
 const inputs=pin([...payloads,'../31/grid39.log','../31/interior39.log','../31/chart39.log',
   ...traceNames,'returns39.json','../31/delivery39.log','limits31.json','pressure38.log']);
 const summary={inputs,scope:'signed-public-browser',game:id,apk:packageHash,seed:life.seed,
    chromium:life.chromium,viewport:life.viewport,comparison,snapshots,
    returns:life.retention.at(-1).passes,checkpoint:life.decision.post,frames:total,
    centers:centers.reduce((n,m)=>n+Number(m[1]),0),
    exampleOnly:{apkBytes,saveAndExportFromCandidate:allowance,threeCopies:3*apkBytes+allowance,
      fourCopies:4*apkBytes+allowance},productionScene:null,device:null,processPeak:null,
    installationReserve:null,androidPressure:null,energy:null,thermal:null,hardwareApproval:false};
 const signed=JSON.stringify(summary,null,2)+'\n';
 if(process.argv.includes('--record39'))fs.writeFileSync(path.join(root,'profile39.json'),signed,{flag:'wx'});
 a.equal(get('profile39.json'),signed);
 console.log('PASS signed 0.39',traces.length,'independent traces,',summary.returns,'returns, unchanged decision,',total,
   'fixed frames,',summary.centers,'centers, observed JS maxima including restore',snapshots);
 console.log('PASS signed evidence digest',sha(signed),'individual flags',
    Object.values(comparison).flatMap(c=>c.above).filter(Boolean).length);
 console.log('HOLD independent workloads. No physical, process, or install measurement.');
}
