'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {adjudicate}=require('../../campaign/production-source/atlas-resolutions.cjs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {fixture}=require('./regions-v2.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
let held=0,missing=0,read=0,refusals=0,recovered=0,quantities=0;
function deny(fn){assert.throws(fn);refusals++;}
function run(){
 const {files,branches,raw}=JSON.parse(fs.readFileSync(0,'utf8'));
 const data=JSON.parse(raw),book=JSON.parse(files.regional),world=load(files);
 const compare=adjudicate(files,branches,raw);
 deny(()=>adjudicate(files,branches,raw+' '));
 for(const key of [...Object.keys(data.branches),...Object.keys(data.held)]){
  const q=book.tests.find(x=>x.id===key);
  for(const pass of [false,true]){
   const {scope,v,faces}=fixture(q,{pass}),reader=world.tour(scope);
   const move=(s,verb,more={})=>reader.send(s,{request:verb,verb,actor:'hero',revision:s.revision,visit:v.id,...more},
      {play:scope.id,revision:s.revision,frame:v});
   const wait=move(reader.start(),'prepare');
   deny(()=>compare(scope,reader.checkpoint(wait),v.id));
   const done=move(wait,'confirm',{faces}),cp=reader.checkpoint(done);
   assert.equal(done.results.at(-1).success,pass);
   deny(()=>compare(scope,{text:cp.text,head:'bad'},v.id));
   if(data.held[key]){deny(()=>compare(scope,cp,v.id));held++;continue;}
   const api=compare(scope,cp,v.id);
   const expected=data.branches[key].branches[Number(pass)];
   if(!expected){
    assert.deepEqual(api,{status:'unspecified',permissions:[]});missing++;continue;
   }
   assert.equal(api.status,expected.condition);read++;
   const cmd={request:'example',revision:0,actor:'hero',verb:'inspect'},p=expected.value;
   const probes=[{}];
   if(api.status==='damage'){
    probes.length=0;
    for(let j=1;j<=p.sides;j++)probes.push({faces:Array(p.number).fill(j)});
    for(const bad of [[],[0],[1.5],Array(p.number).fill(true),Array(p.number).fill(p.sides+1)])
       deny(()=>api.send(api.start(),{...cmd,faces:bad}));
   }
   if(api.status==='exhaustion'){
    probes.length=0;
    for(let j=0;j<6;j++)probes.push({prior:j});
    for(const prior of [true,-1,6,1.5])deny(()=>api.send(api.start(),{...cmd,prior}));
   }
   for(const extra of probes){
    const c={...cmd,...extra},start=api.start();
    deny(()=>api.send(start,{...c,actor:'friend'}));deny(()=>api.send(start,{...c,apply:true}));
    const s=api.send(start,c),a=s.comparison;
    if(extra.faces){assert.equal(a.amount,Math.floor(p.number*extra.faces[0]/p.divisor));quantities++;}
    if('prior' in extra)assert.equal(a.next,extra.prior+1);
    if(api.status==='fall')assert.equal(a.feet,p.feet);
    assert.equal(a.citation,expected.part.pin);assert.deepEqual(a.permissions,[]);
    assert.deepEqual(api.send(s,c),s);
    deny(()=>api.send(s,{...c,request:'repeat',revision:1}));
    const save=api.checkpoint(s);
    assert.deepEqual(adjudicate(files,branches,raw)(scope,cp,v.id).restore(save.text,save.head),s);
    const edit=JSON.stringify({...s,comparison:{...a,permissions:['reveal']}});
    deny(()=>api.restore(edit,digest(edit)));recovered++;
   }
  }
 }
 process.stdout.write(JSON.stringify({held,missing,read,refusals,recovered,quantities}));
}
try{run()}catch{process.exitCode=1;}
