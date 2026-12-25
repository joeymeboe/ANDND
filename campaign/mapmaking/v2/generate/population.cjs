'use strict';
// Desktop-only draft compiler. No item here creates an offer, a movement
// endpoint, a discovery, or a reviewed binding. Only the reader can do so.
const {isDeepStrictEqual:equal}=require('node:util');
const {typesFromCatalog}=require('../../../room-build/authoring/schema/indicators.cjs');
const {normalize}=require('../../runner/brief/index.cjs');
const {read,pin,check}=require('./contents/source.cjs');
const {requests,plan}=require('./contents/plan.cjs');
const stock=require('./contents/stock.cjs');

function compile(room,lib,source,choices){
  const {width,depth}=room.outline,objects=[],items=[],actions=[],roles={},fixed={};
  const sources=[
    {id:'registration',role:'map',digest:pin([room.registration,room.outline,room.contacts])},
    {id:'description',role:'description',digest:source.description??source.sourcePin},
    {id:'adaptation',role:'adaptation',digest:source.adaptation??pin(room.actions)},
    {id:'population-study',role:'style',digest:pin([source.sourcePin,lib.catalog.revision])}
  ];
  for(const [r,p] of choices){
    const {id,kind}=p,model=lib.get(p.model);
    const support=p.parent?{parent:p.parent,surface:'top'}:model.support;
    const region=p.rect.map((v,i)=>i<2?Math.floor(v):Math.ceil(v+p.rect[i-2])-Math.floor(p.rect[i-2]));
    const layout={region,support,facing:p.face,...p.wall?{wall:p.wall}:{}};
    const claims=[{source:'population-study',...layout},{source:'description'}];
    if(r.action){
      actions.push({id,kind,action:r.action,...p.wall?{wall:p.wall}:{}});
      claims.push({source:'adaptation'});
    }
    objects.push({id,kind,...layout,required:r.required,clearance:r.clearance,
      source:r.action?'adaptation':'population-study',certainty:r.action?'reviewed':'artistic',
      visibility:r.visibility,action:r.action});
    items.push({id,kind,required:r.required,claims});
    fixed[id]=model.id;
    (roles[model.id]??=[]).push(id);
  }
  // The local action reference backs its identity only. All geometry is a
  // proposed style claim. The entire output remains subject to review.
  const context={room:room.id,outline:room.outline,reference:{width,depth},
    sources:sources.map(s=>s.id),types:typesFromCatalog(lib.catalog),actions};
  const file={version:1,room:room.id,units:'half-foot',objects};
  const recipe={version:1,room:room.id,style:'house-cold',groups:[]};
  const brief={version:1,room:room.id,sources,items,contacts:[]};
  const entry={room,packet:{version:1,file,context,recipe},brief,roles};
  const validation=normalize(entry,entry);
  check(validation.value,'invalid-population-'+validation.findings[0]?.code);
  return {entry,fixed};
}
function populate(input,register,geometry,context={}){
  const holds=new Set(),evidence={version:1,previewOnly:true,source:'unknown',
    requested:0,objects:0,missing:0,structural:0,actions:0,unbound:0,diagnostics:[]};
  function report(code,index){
    holds.add(code);
    if(index!==undefined)evidence.diagnostics.push({index,code});
  }
  try{
    const room=geometry?.room;
    check(room?.id===input.id&&room.outline&&register.rooms[input.id]?.id===input.id&&
      equal(room.actions,register.rooms[input.id].actions),'foreign-room');
    const lib=context.lib?.catalog?.models.some(v=>v.id==='study-open-shelf')?context.lib:stock.open();
    const source=read(input,room,context);
    evidence.source=source.source;
    evidence.sourcePin=source.sourcePin;
    const rows=requests(source,room,lib,report,evidence);
    const choices=plan(room,rows,lib,report);
    const {entry,fixed}=compile(room,lib,source,choices);
    evidence.objects=choices.size;
    evidence.furnishings=evidence.requested-evidence.structural;
    evidence.missing+=rows.length-choices.size;
    evidence.unfurnished=evidence.furnishings===0&&!evidence.missing;
    evidence.actions=room.actions.filter(a=>a.visual).length;
    evidence.bound=entry.packet.context.actions.length;
    evidence.unbound=evidence.actions-evidence.bound;
    evidence.readerOnly=room.actions.length-evidence.actions;
    evidence.removable=[...choices.keys()].filter(r=>r.take).length;
    evidence.supported=[...choices.keys()].filter(r=>r.on).length;
    if(evidence.unbound)report('unbound-action');
    if(evidence.missing)report('partial-inventory');
    if(evidence.objects)report('population-review');
    return {entry,fixed,providers:{stock},evidence,holds:[...holds]};
  }catch(error){
    const code=error.finding??'inventory-unavailable';
    report(code);evidence.failure=code;
    return {entry:null,holds:[...holds],evidence};
  }
}
module.exports={populate,stock};
