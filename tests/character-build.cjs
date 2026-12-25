'use strict';
// One joined build. No game state, private actors or stored acquisitions.
const {run}=require('../campaign/character-build/run.cjs');
const assert=require('node:assert/strict');
const {create}=require('../campaign/character-build/engine.cjs');
const {authored}=require('../campaign/character-build/index.cjs');
const {keyOf}=require('../campaign/character-build/validate.cjs');
const {wood}=require('../campaign/character-build/feats/fixtures.cjs');
const {Characters}=require('../campaign/game-runtime.cjs');
const examples=[require('../campaign/character-build/classes/example.cjs'),
  require('../campaign/character-build/races/example.cjs'),
  require('../campaign/character-build/feats/example.cjs')];
function accepted(result){
  assert.equal(result.eligible,true,result.reasons.join(', '));
  assert.deepEqual(result.reasons,[]);
  return result.grants.map(g=>g.effect);
}
function denied(result){
  assert(!result.eligible&&result.reasons.length);
  assert.deepEqual(result.grants,[]);
}
function sampleBranch(rows){
  return authored(rows.map(row=>({...keyOf(row),source:row.source})),rows);
}
function checkExamples(){
  const rows=examples.map(x=>x.row);
  const {evaluate}=create([sampleBranch(rows)]);
  const receipts=examples.map(({row,context,picks})=>{
    const key=keyOf(row),preview=(changes={},choices=picks)=>evaluate(key,{...context,...changes},choices);
    const result=preview(),[effect]=accepted(result);
    assert.deepEqual(result.grants,[{provider:key,actor:context.actor,acquisition:context.acquisition,effect}]);
    denied(preview({spent:[context.acquisition]}));
    if(key.kind==='class'){
      assert.deepEqual(effect,{type:'proficiency',id:'calligrapher'});
      denied(preview({level:2}));
    }else if(key.kind==='race'){
      assert.deepEqual(effect,{type:'trait',id:'trail-signs'});
      denied(preview({lineage:{...context.lineage,subrace:'High'}}));
    }else{
      assert.equal(effect.after,20);
      denied(preview({scores:{int:20,wis:14}}));
      denied(preview({switches:{feats:false}}));
      denied(preview({owned:[key.id]}));
      denied(preview({award:{...context.award,id:'another-award'}}));
      denied(preview({seat:'hero'}));
      denied(preview({},{increase:['int','wis']}));
    }
    return result.grants[0];
  });
  // Small malformed definitions exercise compiler boundaries without
  // another load of the game's character tables.
  const first=rows[0],second={...first,id:'child',parent:first.id};
  const bad=list=>assert.throws(()=>create([sampleBranch(list)]));
  bad([first,first]);
  bad([second]);
  bad([{...first,parent:second.id},second]);
  bad([{...first,script:'unrecognized'}]);
  bad([{...first,refs:[{group:'class-wizard',index:99999}]}]);
  bad([{...first,requires:[{allow:true}]}]);
  bad([{...first,grants:[{type:'execute',id:'unrecognized'}]}]);
  let accessed=false;
  bad([{...first,data:{get unexpected(){accessed=true;return 1}}}]);
  assert.equal(accessed,false);
  const duplicate={...first,grants:[...first.grants,...first.grants]};
  denied(create([sampleBranch([duplicate])]).evaluate(keyOf(first),examples[0].context));
  return receipts;
}
function verify({rows,evaluate},report){
  const get=(kind,id)=>rows.find(r=>r.kind===kind&&r.id===id);
  const context=(r,actor)=>({actor,seat:actor,pin:r.revision,approved:[r.source.digest],level:1,
    acquisition:'start-'+r.kind+'-'+actor,spent:[]});
  assert.equal(rows.length,report.total);
  assert(!rows.some(r=>r.data.synthetic));
  const fighter=get('class','fighter'),draft=Characters.house43.creator.defaults('fighter');
  const first={...context(fighter,'hero'),draft};
  const starter=accepted(evaluate(keyOf(fighter),first,draft.picks));
  assert(starter.some(e=>e.type==='equipment'));
  denied(evaluate(keyOf(fighter),{...first,approved:[]},draft.picks));
  denied(evaluate(keyOf(fighter),{...first,pin:'unknown'},draft.picks));
  function lineage(actor,id,picks){
    const r=get('race',id);
    const grants=accepted(evaluate(keyOf(r),context(r,actor),picks));
    const {type,...facts}=grants.find(g=>g.type==='lineage');
    assert.equal(facts.actor,actor);
    return facts;
  }
  const hero=lineage('hero','Wood',{}),ally=lineage('ally','High',
    {'origin-cantrip':['mage-hand'],'origin-language':['Giant']});
  const offer=wood('hero'),prior=structuredClone(offer);
  const checkFeat=(f,lineage,changes={})=>evaluate(f.key,{...f.context,lineage,...changes},f.picks);
  const magic=accepted(checkFeat(offer,hero));
  assert(magic.some(g=>g.id==='produce-flame'&&g.type==='spell'));
  denied(checkFeat(offer,ally));
  denied(checkFeat(wood('ally'),ally));
  denied(checkFeat(offer,hero,{spent:[offer.context.acquisition]}));
  assert.deepEqual(offer,prior);
  const revisions=rows.filter(r=>r.id==='feat-phb-durable');
  assert.deepEqual(revisions.map(r=>r.revision).sort(),['2014','nieb']);
  for(const r of revisions)denied(evaluate(keyOf(r),context(r,'hero')));
  return {examples:checkExamples(),mixedSeats:{class:starter.map(g=>g.type),
    hero:hero.subrace,ally:ally.subrace,spellRights:magic.map(g=>({id:g.id,mode:g.mode})),
    foreignOwnerDenied:true,wrongLineageDenied:true,reusedAwardDenied:true},
    rejected:'unknown fields, getters, cycles, missing parent, duplicate rows and grants, bad options, caps, unknown spells and unapproved sources'};
}
if(require.main===module){
  const r=run(process.argv[2],verify);
  console.log(JSON.stringify({total:r.total,counts:r.routes,kinds:Object.fromEntries(
    Object.entries(r.kinds).map(([k,v])=>[k,v.routes])),timesMs:r.timesMs,spells:r.spells.totals,
    partial:r.restricted.length,checks:'passed'},null,2));
}
module.exports={verify};
