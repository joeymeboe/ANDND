'use strict';
// Desktop authoring only. The complete creator2 draft and campaign facts
// come from the host. Client picks may contain only origin choice arrays.
const {isDeepStrictEqual:equal}=require('node:util');
const K=require('../../game-runtime.cjs').Characters.creator2;
const {inventory,families,creator,key,innate,refs,held}=require('./sources.cjs');
const {describe,compose}=require('./traits.cjs');
const sub='origin-subrace';
const isOrigin=id=>id.startsWith('origin-');
const options=o=>o.fields.filter(f=>isOrigin(f.id));
const originPicks=draft=>Object.fromEntries(Object.entries(draft.picks).filter(([id])=>isOrigin(id)));
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
const gaps=[
  'The PHB creator roster is available. Expansion ancestry spell sources do not supply full creator traits or a complete list of noncasting races.'
];
function facts({actor,origin}){
  return {actor:actor.id,race:actor.origin,subrace:origin.subrace,since:1,verified:true};
}
function lineage({actor,draft}){
  check(actor==='hero'||actor==='ally','Unknown ancestry owner.');
  return facts(K.review(draft,actor));
}
function readerRows(){
  const rows=new Map();
  function add(id,parent,choices,grants,children=[]){
    check(!rows.has(id),'Repeated creator origin '+id);
    rows.set(id,{...key(id,creator),parent,route:'native',handler:'creator2.origin',
      requires:[{creator:2,book:'phb'}],choices,grants,holds:[],refs:refs(innate.get(id)),
      data:{book:'phb',children,levels:Array.from({length:20},(_,i)=>i+1)}});
  }
  const d=K.defaults('fighter');
  for(const race of Object.keys(K.origins)){
    const draft={...d,origin:race,picks:{}};
    const selector=K.options(draft).fields.find(f=>f.id===sub);
    const children=Object.keys(selector?.options??{});
    check(Object.hasOwn(families,race)&&equal(children,families[race]),'Wrong ancestry family '+race);
    for(const child of children.length?children:[null]){
      const chosen=K.adjust({...draft,picks:child?{[sub]:[child]}:{}});
      const review=K.review(chosen,'hero'),fields=options(review.origin),rules=describe(review);
      check(review.origin.subrace===child,'Invalid child '+child);
      const parentRules=rules.filter(g=>g.owner===race);
      // Keep shared training on the base. Direct child previews still
      // require its inherited choices.
      const belongsToBase=f=>!child||f.id===sub||parentRules.some(g=>g.pick===f.id);
      const parentFields=fields.filter(belongsToBase);
      if(!rows.has(race))add(race,null,parentFields,parentRules,children);
      else check(equal(rows.get(race).grants,parentRules)&&equal(rows.get(race).choices,parentFields),
        'Conflicting inheritance for '+race);
      if(child)add(child,race,fields.filter(f=>!belongsToBase(f)),rules.filter(g=>g.owner===child));
    }
  }
  return rows;
}
let compiled;
function core(){
  if(!compiled)compiled=readerRows();
  return compiled;
}
function compile(){
  return structuredClone([...core().values(),...held()]);
}
function preview({row,context,picks}){
  let fields=[];
  try{
    const {actor,level}=context;
    check(core().has(row.id)&&equal(core().get(row.id),row),'Unknown or modified creator form.');
    check(['hero','ally'].includes(actor)&&actor===context.seat&&Number.isInteger(level)&&level>=1&&level<=20,
      'Unknown origin seat or level.');
    const base=context.draft??K.defaults('fighter');
    if(context.draft!==undefined)K.review(base,actor);
    const race=row.parent??row.id,chosen={...picks};
    if(row.parent){
      if(!Object.hasOwn(chosen,sub))chosen[sub]=[row.id];
      check(equal(chosen[sub],[row.id]),'Subrace does not match its parent or selected form.');
    }
    const preserved=Object.fromEntries(Object.entries(base.picks).filter(([id])=>!isOrigin(id)));
    check(picks&&typeof picks==='object'&&!Array.isArray(picks)&&Object.keys(picks).every(isOrigin),
      'Use origin choices only.');
    // The editor may repair stale picks. Never accept those repairs as a
    // user's choices. Compare the complete submitted set before projecting.
    const draft=K.adjust({...base,origin:race,picks:{...preserved,...chosen}});
    const review=K.review(draft,actor);
    fields=options(review.origin).filter(f=>!row.parent||f.id!==sub);
    check(equal(originPicks(draft),chosen),'Supply every applicable origin choice exactly once.');
    const origin=facts(review);
    if(context.lineage!==undefined)check(equal(origin,context.lineage),'Conflicting origin or owner.');
    const grants=[{type:'lineage',...origin},...compose(review,level)];
    return {eligible:true,options:fields,grants,reasons:[]};
  }catch(error){
    return {eligible:false,options:fields,grants:[],reasons:[error.message]};
  }
}
module.exports={inventory,compile,bindings:{'creator2.origin':preview},lineage,gaps};
