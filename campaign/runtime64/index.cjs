'use strict';
const {isDeepStrictEqual:same}=require('node:util');
const {verify,sha}=require('../compiler64/verify.cjs');
const {compile}=require('../consequences/core.cjs');
const copy=structuredClone;
const verbs={item:'Take',npc:'Talk to',event:'Inspect',encounter:'Fight',link:'Enter',objective:'Complete'};
const near=([x,y],[a,b])=>Math.abs(x-a)+Math.abs(y-b)<=1;
const fact=id=>'mark.'+id;
const condition=row=>!row.requires.length||({all:row.requires.map(id=>({fact:fact(id),eq:true}))});

function open(input,seed=1,partyBuild){
  const p=verify(copy(input));
  if(p.version!==1)throw Error('runtime64 supports version 1 only.');
  if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff||Object.is(seed,-0))throw Error('Invalid session');
  const areas=new Map(p.areas.map(a=>[a.id,a]));
  const records=Object.keys(verbs).flatMap(kind=>(kind==='objective'?[p.objective]:p[kind+'s']).map(row=>({...row,kind})));
  const entries=new Map(records.map(row=>[row.id,row]));
  const facts=Object.fromEntries(records.map(r=>[fact(r.id),false]));
  const core=compile({events:p.rules?.events??{},facts:{...p.rules?.facts,...facts,awarded:false},goals:{mission:{
    routes:[{when:{all:[condition(p.objective),{fact:fact(p.objective.id),eq:true}]}}],
    reward:[{fact:'awarded',value:true},{witness:['player'],fact:'awarded'}]}}});
  const initial={version:1,pack:p.revision,seed};
  if(partyBuild!==undefined){
    if(!partyBuild)throw Error('Invalid party');
    initial.partyBuild=copy(partyBuild);
  }
  throw Error('Historical campaign unavailable.');
}
function restore(pack,snapshot){
  if(snapshot?.version!==1||snapshot.pack!==pack.revision||!Array.isArray(snapshot.history))throw Error('Incompatible save');
  throw Error('Historical campaign unavailable.');
}
module.exports={open,restore};
