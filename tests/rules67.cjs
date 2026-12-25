'use strict';
const assert=require('node:assert/strict');
const {compile}=require('../campaign/compiler64/index.cjs');
const {verify,pin}=require('../campaign/compiler64/verify.cjs');
const {open}=require('../campaign/runtime64/index.cjs');
const old=verify(require('../campaign/compiler64/control.json'));
const {sources,revision,...base}=structuredClone(old);
open(old);
const row=base.events[0];
const draft={...base,version:2,rules:{
  facts:{seen:false,tokens:2,small:0,large:5},actors:{keeper:{}},
  events:{
    pulse:{effects:[{event:'stop'}]},
    stop:{once:true,effects:[{fact:'seen',value:true},{witness:['keeper'],fact:'seen'},{event:'pulse'}]}
  }
},gameplay:{version:1,sources:{pulse:'notes:2',stop:'notes:3'},inventory:{tokens:'Tokens'},actions:[
  {id:row.id,actor:'active',repeat:'repeat',cost:{fact:'tokens',amount:1},effects:[{event:'pulse'}]},
  {id:'keeper',actor:'ally',repeat:'once',visible:{fact:'seen',eq:true},
    check:{stat:'dex',tool:'thieves',dc:15},failure:[{damage:[8,6],type:'fire',target:'party',save:{stat:'dex',dc:15}}],
    effects:[{pour:'large',into:'small',capacity:3},{counter:'tokens',add:1}]}
]}};
const build=d=>compile(JSON.stringify(d,null,2));
const pack=build(draft);
assert.equal(build(draft).revision,pack.revision);
assert.throws(()=>open(pack),/version 1 only/);
const core=require('../campaign/consequences/core.cjs').compile(pack.rules);
let world=core.create();
const trace=[];
for(const id of ['first','second']){
  world=core.apply(world,{id,effects:pack.gameplay.actions[0].effects});
  trace.push([id,world.facts.seen,world.knowledge.keeper.seen,Object.keys(world.fired),world.queue.length]);
  assert.deepEqual(trace.at(-1),[id,true,true,['stop'],0]);
}
let count=0;
function refuse(edit,pattern,path){
  const data=structuredClone(draft);
  edit(data.gameplay.actions[0],data);
  assert.throws(()=>build(data),err=>pattern.test(err.message)&&(!path||err.holds?.[0].path===path));
  count++;
}
refuse(a=>a.actor='ghost',/unknown actor/,row.source);
refuse(a=>a.repeat='often',/once or repeat/,row.source);
refuse(a=>a.id='gone',/unknown action target/);
refuse(a=>a.effects=[{event:'missing'}],/trigger/,row.source);
refuse(a=>a.effects=[{script:'anything'}],/unknown/,row.source);
refuse(a=>a.effects=[{fact:'seen',witness:['ghost']}],/invalid/,row.source);
refuse(a=>a.effects=[{pour:'large',into:'large',capacity:3}],/transfer/,row.source);
refuse(a=>a.cost.amount=0,/quantity/,row.source);
refuse(a=>a.visible={fact:'unknown',eq:true},/visibility/,row.source);
refuse((a,d)=>d.rules.events.stop.once=false,/pulse -> stop -> pulse/,'notes:2');
refuse((a,d)=>d.rules.events.stop.effects=[{event:'missing'}],/invalid trigger/,'notes:3');
refuse((a,d)=>d.gameplay.sources.pulse='notes:99999',/out of range/,'notes:99999');
refuse((a,d)=>d.gameplay.version=2,/gameplay version/);
refuse((a,d)=>delete d.gameplay,/record required/);
refuse((a,d)=>d.version=1,/unsupported field/);
const corrupt=structuredClone(pack);
corrupt.gameplay.actions[0].effects=[{counter:'missing',add:1}];
corrupt.revision=pin(corrupt);
assert.throws(()=>verify(corrupt),/invalid counter/);
console.log(JSON.stringify({revision:pack.revision,trace,refusals:count+1,legacy:old.revision}));
