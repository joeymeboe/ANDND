'use strict';
// Desktop authoring registration only. Existing saves and live readers
// continue using the original creator, class approvals and House awards.
const {check}=require('../validate.cjs');
const {denial}=require('../templates.cjs');
const {revision,orderIds,sourceFor,next,starter,table,rebuild}=require('./learning.cjs');
const core=require('./ua-class/index.cjs');
const expansion=require('./expansion/index.cjs');
const powers=require('./powers.cjs');
const {ledger}=require('./ledger.cjs');
const key=id=>({kind:'class',id:id?'mystic-'+id:'mystic',revision});
const identity=id=>({...key(id),source:id?sourceFor(id):core.source});
const inventory=()=>[identity(null),...orderIds.map(identity)];
const gaps=['Desktop builds stop at 5. Death House awards stop at 3. The compact reader has a smaller power menu and excludes Clairvoyant from level 4 and 5 fixtures.',
  ...(expansion.gaps??[])];
const levels=[1,2,3,4,5];
function definition(order){
  const id=order?.id??null,held=order?.bonus===null;
  const holds=['Desktop rules preview only. Encounter, device and save acceptance remain open.',
    ...order?.holds??[]];
  const data={levels:held?[]:levels,book:id&&sourceFor(id)===expansion.source?'mystic-expansion':'ua-mystic-2017',
    houseAwards:[2,3],maxLevel:5};
  if(order)Object.assign(data,{order:id,bonus:order.bonus,family:order.family,fixed:order.fixed??[]});
  else Object.assign(data,{progression:core.levels,orders:orderIds,skills:core.skills,
    psiPowers:{talents:powers.talents,disciplines:powers.disciplines},spellDependencies:powers.links});
  return {...identity(id),parent:order?'mystic':null,route:held?'held':'custom',
    handler:held?null:'mystic.preview',requires:[{maxLevel:5,verifiedAdvance:true}],
    choices:order?[{id:'bonus',count:order.bonus,family:order.family}]:
      [{id:'order',count:1,options:orderIds},{id:'skills',count:2,options:core.skills},
        {id:'talents',counts:core.levels.map(t=>t.talents)},{id:'disciplines',counts:core.levels.map(t=>t.disciplines)}],
    grants:order?order.features:core.common,holds,data,refs:[]};
}
function compile(){
  check(core.levels.length===5&&powers.orderById.size===12,'Mystic scope changed');
  return structuredClone([definition(null),...[...powers.orderById.values()].map(definition)]);
}
function preview({row,context,picks}){
  const options=[];
  try{
    if(row.parent)check(row.id==='mystic-'+picks.order,'Wrong Order');
    const sheet=next(context,picks,options);
    const {actor,profile,learning,history,maxPsi,limit,level,order}=sheet;
    return {eligible:true,options,grants:[
      {type:'mystic-sheet',actor,level,order,profile,history},
      {type:'learning',...learning},
      {type:'psi-capacity',maxPsi,limit,reset:'long-rest'}
    ],reasons:[]};
  }catch(e){return denial(e.message??'Invalid Mystic choices',options)}
}
const bindings={'mystic.preview':preview};
// Synthetic starter for a developer fixture. New levels require the actual
// ordered history and a corresponding host-owned award at the evaluator.
function sample(order,actor='hero',history=[]){
  const level=history.length+1;
  table(level);
  const acquisition=actor+'-mystic-'+level;
  const context={actor,seat:actor,cls:'mystic',pin:revision,level,history:structuredClone(history),
    approved:[core.source.digest,expansion.source.digest],acquisition,spent:history.map(t=>t.acquisition),
    award:level===1?null:{actor,level,kind:'level',source:'fixture',id:acquisition,verified:true}};
  return {key:key(order),context,picks:starter(order,level,rebuild(context),context.approved)};
}
module.exports={inventory,compile,bindings,gaps,ledger,key,sample,rebuild,powers,revision,orderIds};
