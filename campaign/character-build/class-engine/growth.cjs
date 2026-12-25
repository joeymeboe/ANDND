'use strict';
// Desktop authoring only. All approvals and advancement receipts are
// disposable fixtures. This module neither reads nor writes campaign state.
const {isDeepStrictEqual:equal}=require('node:util');
const {Characters:C}=require('../../game-runtime.cjs');
const {check,fields,keyOf,level:validLevel,object,plain}=require('../validate.cjs');
const mystic=require('../mystic/index.cjs');

function select(registry,id,parent){
  const matches=registry.rows.filter(r=>r.kind==='class'&&r.id===id&&r.parent===parent);
  check(matches.length===1&&['native','custom'].includes(matches[0].route),
    parent===null?'Unknown, ambiguous or held class':'Unknown, ambiguous, held or mismatched path');
  return matches[0];
}

function native(base,path,actor,level,sheet,spent,submitted){
  const cls=base.id,entry=base.data.pathEntry,acquisition=actor+'-'+cls+'-'+level;
  const approved=[...new Set([base.source.digest,path.source.digest])];
  const context={actor,seat:actor,cls,level,pin:base.revision,acquisition,spent,approved};
  if(level===1){
    const creator=C.house43.creator,draft=creator.defaults(cls);
    if(entry===1)draft.picks['class-subclass']=[path.id];
    context.draft=creator.adjust(draft);
    return {context,picks:submitted??context.draft.picks};
  }
  context.sheet=sheet;
  context.award={actor,level,id:acquisition,kind:'level',verified:true,source:'fixture'};
  const seed=level===entry?{'growth-subclass':[path.id]}:{};
  return {context,picks:submitted??C.house43.level(sheet,level,seed).picks};
}

/**
 * build(registry, {cls, path, actor, level, picks?}) -> a JSON preview.
 * Use open() from ../index.cjs and exact parent and child IDs (e.g. mystic,
 * mystic-avatar). The path takes effect at its entry level. actor is hero or
 * ally. picks maps level numbers to complete choices, as returned in steps.
 * Omitted levels use the author's sample. Native creation uses the full
 * default draft's picks with origin, background and notes fixed. Mystic
 * takes the learning reader's picks. Submitted levels are never repaired.
 */
function build(registry,request){
  plain(request);
  fields(request,['cls','path','actor','level',...(Object.hasOwn(request,'picks')?['picks']:[])]);
  const {cls,path,actor,level:target,picks:choices={}}=structuredClone(request);
  check(['hero','ally'].includes(actor)&&validLevel(target),'Invalid seat or target level');
  check(object(choices)&&Object.entries(choices).every(([n,p])=>
    String(+n)===n&&validLevel(+n)&&+n<=target&&object(p)),'Expected a map of picks by level');
  const base=select(registry,cls,null),child=select(registry,path,cls);
  const psi=base.handler==='mystic.preview',entry=psi?1:base.data.pathEntry;
  check(child.revision===base.revision&&validLevel(entry)&&child.data.levels[0]===entry,
    'Mismatched path entry or revision');
  check(base.data.levels.includes(target)&&(target<entry||child.data.levels.includes(target)),
    'Unsupported class or path level');
  const rules=[base,child].map(row=>({...keyOf(row),digest:row.source.digest}));
  const steps=[];
  let sheet;
  for(let level=1;level<=target;level++){
    const provider=keyOf(level<entry?base:child);
    const spent=steps.map(s=>s.acquisition);
    const sample=psi?mystic.sample(child.data.order,actor,sheet?.history):
      native(base,child,actor,level,sheet,spent,choices[level]);
    const {context}=sample,{acquisition}=context,picks=choices[level]??sample.picks;
    check(equal(context.spent,spent)&&!spent.includes(acquisition),'Invalid acquisition history');
    const result=registry.evaluate(provider,context,picks);
    check(result.eligible&&result.grants.length,provider.id+' level '+level+' '+result.reasons.join(', '));
    const grants=result.grants.map(g=>{
      check(g.actor===actor&&g.acquisition===acquisition&&equal(g.provider,provider),'Mismatched grant');
      return g.effect;
    });
    if(psi){
      const grant=grants.find(g=>g.type==='mystic-sheet');
      check(grant?.order===child.data.order&&grant.level===level,'Mismatched Mystic Order or level');
      sheet=mystic.rebuild({...context,history:grant.history});
    }else{
      sheet=level===1?C.creator2.review({...context.draft,picks},actor).actor:
        C.growth.apply(sheet,{level,picks});
      const grant=grants.find(g=>g.type==='level');
      check(grant?.level===level&&grant.cls===cls&&grant.subclass===sheet.subclass&&
        (level<entry?!sheet.subclass:sheet.subclass===path),'Mismatched class progression');
    }
    steps.push({level,provider,acquisition,picks,options:result.options,grants});
  }
  return {cls,path,actor,level:target,rules,steps,sheet};
}

/**
 * replay(registry, preview) -> fresh build or throw. Re-evaluate all picks
 * from creation and compare the entire result, including pins, acquisition
 * order, menus and effects. This checks consistency, not campaign authority.
 */
function replay(registry,preview){
  plain(preview);
  const {cls,path,actor,level,steps}=preview;
  check(validLevel(level)&&Array.isArray(steps)&&steps.length===level,'Incomplete level history');
  const spent=new Set(),picks={};
  for(const [i,step] of steps.entries()){
    check(step?.level===i+1&&object(step.picks)&&!spent.has(step.acquisition),'Invalid or reused level entry');
    spent.add(step.acquisition);
    picks[step.level]=step.picks;
  }
  const rebuilt=build(registry,{cls,path,actor,level,picks});
  check(equal(rebuilt,preview),'Preview differs from replay');
  return rebuilt;
}
module.exports={build,replay};
