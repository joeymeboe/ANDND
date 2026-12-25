'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const load=()=>{
 const C=vm.runInNewContext(['spell-data','characters'].map(n=>fs.readFileSync(path.join(root,'game',n+'.js'),'utf8')).join('\n')+'\nCharacters');
 return require('../campaign/rules-expansion/index.cjs').createRules(C).session({
   id:'handoff',actors:[C.intro('wizard')],decisions:[
     {id:'first',check:{kind:'skill',ability:'wis',skill:'Insight',dc:14}},
     {id:'second',check:{kind:'save',ability:'dex',dc:13,disadvantage:1}}
   ]
 });
};
if(process.argv[2]==='--pending'){
 const s=load();
 process.stdout.write(JSON.stringify(s.checkpoint(s.send(s.start(),{
    verb:'prepare',actor:'hero',decision:'first',request:'start',revision:0
 }))));
}else{
 assert.equal(process.argv[2],'--resume');
 const {text,head}=JSON.parse(fs.readFileSync(0,'utf8')),s=load(),p=s.restore(text,head);
 assert.equal(p.pending.plan.modifier,4);
 const cmd={verb:'confirm',actor:'hero',decision:'first',request:'roll',revision:1,faces:[10]};
 assert.throws(()=>s.send(p,{...cmd,faces:[10,11]}));
 const a=s.send(p,cmd),b=s.send(a,{verb:'prepare',actor:'hero',decision:'second',request:'next',revision:2});
 assert.deepEqual(s.send(b,cmd),b);
 const c=s.send(b,{...cmd,decision:'second',request:'save',revision:3,faces:[20,10]});
 assert.deepEqual(c.entries.filter(e=>e.result).map(e=>e.result.success),[true,false]);
 const cp=s.checkpoint(c);
 assert.deepEqual(load().restore(cp.text,cp.head),c);
 assert.throws(()=>load().restore(cp.text,head));
 console.log('PASS clean process handoff, two decisions, interrupted preview, exact retry and stale head refusal.');
}
