'use strict';
const assert=require('node:assert/strict');
const {packets,resolve}=require('../campaign/forge63/resolve.cjs');
const {compile}=require('../campaign/forge63/compile.cjs');
const {sha}=require('../campaign/compiler64/verify.cjs');
const input='Take a coin.',options={all:true};
const answers=packets(input,options).map(({id,payload})=>({id,revision:payload.revision,
  claims:payload.children.map(c=>({child:c.id,citations:c.ranges,...(c.reason==='Source claim'?
    {kind:'requirement',value:{text:input}}:
    {kind:'action',value:{id:'coin',prerequisites:[],effects:[input]}})}))}));
const result=resolve(input,answers,options);
assert.deepEqual(result.holds,[]);
assert(result.claims.some(c=>c.kind==='action'));
const spec={version:1,id:'errand',title:'A small errand',start:'square',
  resolution:{input,answers,options},sources:[{id:'raw',text:result.source,sha256:sha(result.source)}],
  requirements:result.claims.map(({id,kind,value})=>({id,kind,value,records:[kind==='action'?'coin':'goal']})),
  rooms:[{id:'square',name:'Market',text:'The stalls are deserted.',spawn:[0,0],grid:['...'],source:'raw:1'}],
  actions:[{id:'coin',name:'Coin',kind:'item',at:['square',1,0],source:'raw:1'},
    {id:'goal',name:'Take a coin',kind:'goal',requires:['coin'],at:['square',2,0],source:'raw:1'}],links:[]};
assert.deepEqual(compile(spec).holds,[]);
const wrong=structuredClone(spec);
wrong.actions[0].name='Sword';
assert.match(compile(wrong).holds[0].reason,/mapping/);
const edited=JSON.parse(JSON.stringify(spec));
edited.requirements.find(r=>r.kind==='action').value.effects=['Take a sword.'];
assert.match(compile(edited).holds[0].reason,/unverified/);
spec.resolution.answers.pop();
assert.match(compile(spec).holds[0].reason,/unresolved/);
console.log('build63: checked pickup, rejected altered subject, claim and incomplete answer');
