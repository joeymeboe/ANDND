'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {createHash}=require('node:crypto');
const C=vm.runInNewContext(['spell-data','characters'].map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n')+'\nCharacters');
const rules=require('../campaign/rules-expansion/index.cjs').createRules(C);
const scope=()=>({id:'synthetic',actors:[C.intro('fighter','hero'),C.intro('wizard','ally')],decisions:[
 {id:'a',check:{kind:'ability',ability:'str',dc:14}},
 {id:'b',check:{kind:'passive',ability:'wis',skill:'Perception',dc:14}},
 {id:'c',check:{kind:'save',ability:'con',dc:13,advantage:1}},
 {id:'d',check:{kind:'skill',ability:'dex',skill:'Stealth',dc:11}}
]});
const input=[
 ['prepare','hero','a'],['cancel','hero','a'],['prepare','ally','a'],['confirm','ally','a',[15]],
 ['prepare','ally','b'],['confirm','ally','b',[]],['prepare','hero','c'],['confirm','hero','c',[8,9]],
 ['prepare','hero','d'],['confirm','hero','d',[8,9]]].map(([verb,actor,decision,faces],revision)=>({
    verb,actor,decision,revision,request:'op'+revision,...(faces?{faces}:{})
 }));
const run=(s,n=input.length)=>input.slice(0,n).reduce(s.send,s.start());
const sha=text=>createHash('sha256').update(text).digest('hex');
test('four rule forms and two actors share a replay, with no charge on cancel or passive',()=>{
 const sc=scope(),before=structuredClone(sc),s=rules.session(sc),whole=run(s);
 const p=run(s,1); assert.equal(p.pending.actor,'hero');assert.equal(p.pending.plan.dice,1);
 assert.equal(run(s,2).pending,null);
 assert.deepEqual(whole.entries.filter(e=>e.result).map(e=>[e.command.actor,e.result.total,e.result.success,e.command.faces.length]),
  [['ally',14,true,1],['ally',14,true,0],['hero',13,true,2],['hero',10,false,2]]);
 assert.deepEqual(structuredClone(sc),before);
 const pending=run(s,3);sc.actors[1].scores.str=20;sc.decisions[0].check.dc=1;
 assert.deepEqual(s.send(pending,input[3]),run(rules.session(scope()),4));
});
test('fresh session at all eleven prefixes and idempotent deliveries across confirmation',()=>{
 const s=rules.session(scope()),goal=s.checkpoint(run(s));
 for(let i=0;i<=input.length;i++){
   const cp=s.checkpoint(run(s,i)),fresh=rules.session(scope());
   assert.equal(sha(cp.text),cp.head);
   const now=fresh.restore(cp.text,cp.head);
   for(const cmd of input.slice(0,i))assert.deepEqual(fresh.send(now,cmd),now);
   const final=input.slice(i).reduce(fresh.send,now);
   assert.deepEqual(fresh.checkpoint(final),goal);
 }
});
test('wrong actor, stale revision, conflicting retry, repeated event and out-of-order mutations fail atomically',()=>{
 const s=rules.session(scope());
 for(const [n,cmd] of [
   [0,{...input[1],revision:0}],[1,{...input[1],actor:'ally'}],[1,{...input[1],decision:'c'}],
   [1,{...input[2],revision:1}],[1,{...input[0],decision:'c'}],[1,{...input[1],faces:[12]}],
   [3,{...input[3],actor:'hero'}],[3,{...input[3],revision:2}],[3,{...input[3],faces:[]}],
   [4,{...input[3],faces:[16]}],[4,{...input[2],request:'reopen',revision:4}],
   [4,{...input[3],request:'repeat',revision:4}],[4,{...input[4],decision:'unlisted'}],
   [4,{...input[4],actor:'guest'}],[5,{...input[5],faces:[20]}],[6,{...input[6],text:'outside'}]
 ]){
   const state=run(s,n),before=s.checkpoint(state);
   assert.throws(()=>s.send(state,cmd));assert.deepEqual(s.checkpoint(state),before);
 }
});
test('recovery rejects altered inputs, outcomes, prefixes, stale anchor and inconsistent history even if rehashed',()=>{
 const s=rules.session(scope()),base=run(s),{text,head}=s.checkpoint(base);
 for(const mutate of [
   v=>v.entries[3].result.total++,v=>v.entries[3].command.faces[0]++,v=>v.entries.reverse(),
   v=>v.entries.splice(0,1),v=>v.revision--,v=>v.basis='wrong',v=>v.entries[4].result={},
   v=>v.entries[1].command.actor='ally',v=>v.pending={},v=>v.entries[4].command.request='op0'
 ]){
   const forged=structuredClone(base);mutate(forged);const str=JSON.stringify(forged);
   assert.throws(()=>s.restore(str,head));assert.throws(()=>s.restore(str,sha(str)));
 }
 const alt=input.map(c=>c.revision===3?{...c,faces:[17]}:c);
 const other=s.checkpoint(alt.reduce(s.send,s.start()));
 assert.throws(()=>s.restore(other.text,head));
 assert.throws(()=>s.restore(text.slice(1),head));assert.throws(()=>s.restore(text,undefined));
 assert.throws(()=>s.restore(text+' ',head));
 assert.throws(()=>s.restore(s.checkpoint(run(s,3)).text,head));
 for(const change of [v=>v.actors.reverse(),v=>v.decisions[0].check.dc++,v=>v.id='other']){
   const sc=scope();change(sc);assert.throws(()=>rules.session(sc).restore(text,head));
 }
});
test('malformed scopes and unverified decisions cannot enter play',()=>{
 for(const change of [
   o=>o.actors.push(o.actors[0]),o=>o.decisions.push(o.decisions[0]),o=>o.actors=[],
   o=>o.decisions=[],o=>o.actors[0].scores.str=22,o=>o.id='',o=>o.decisions[2].check.kind='attack',
   o=>o.decisions[0].check.dc=0,o=>o.decisions[3].check.skill='Arcana',o=>o.automatic=true
 ]){
   const sc=scope();change(sc);assert.throws(()=>rules.session(sc));
 }
});
