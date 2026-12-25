'use strict';
const fs=require('node:fs'),path=require('node:path');
const {isDeepStrictEqual:equal}=require('node:util');
const {interpret}=require('../interpretation68/index.cjs');
const {match,hash}=require('./match.cjs');
const {review}=require('./decisions/index.cjs');
const {reconcile}=require('../reconciliation69/index.cjs');
const {bridge}=require('../reconciliation69/bridge/index.cjs');
const {benchmark,reproduce}=require('../playtesting70/index.cjs');

const rules=hash([__filename,...['./match.cjs','./decisions/index.cjs','../reconciliation69/index.cjs',
  '../reconciliation69/measure.cjs','../reconciliation69/bridge/index.cjs','../compiler64/verify.cjs',
  '../playtesting70/model.cjs','../playtesting70/run.cjs','../playtesting70/index.cjs','../playtesting70/registered.cjs'].map(p=>require.resolve(p))].map(p=>fs.readFileSync(p,'utf8')));
const xy=([,y,x])=>[x,y];
function sheetFor(joint,sheet,holds){
  const {plan,routes}=joint,rooms=Object.create(null),points={...sheet.points};
  for(const f of plan.floors){
    const at=f.id===plan.entry[0]?plan.entry:plan.stairs?.find(a=>a.at[0]===f.id&&a.direction!=='out')?.at;
    const spawn=sheet.spawns?.[f.id]??(at&&xy(at));
    if(!spawn||f.id===plan.entry[0]&&!equal(spawn,xy(plan.entry)))
      holds.push({reason:'Missing or inconsistent spawn',floor:f.id});
    rooms[f.id]={grid:f.rows,spawn};
  }
  for(const r of routes)if(r.support?.kind==='stair'){
    const line=r.citations[0].raw,at=xy(r.support.a);
    if(Object.hasOwn(points,line)&&!equal(points[line],at))
      holds.push({reason:'Source placement differs from crossing',candidate:r.candidate});
    points[line]=at;
  }
  if(sheet.start&&sheet.start!==plan.entry[0]||sheet.rooms&&!equal({...rooms},sheet.rooms))
    holds.push({reason:'Supplied sheet conflicts with measured geometry'});
  return {id:sheet.id,title:sheet.title,start:plan.entry[0],rooms,points};
}
function stage(input,{answers=[],ledger=[]}={}){
  const {source,sheet,play={budget:300,seeds:[1]}}=input;
  const text=interpret(source);
  const choose=questions=>{
    const keys=review({questions}).packets.map(p=>p.key);
    return review({questions,ledger,answers:answers.filter(a=>keys.includes(a.key))}).accepted;
  };
  const joint=match(input,text,choose);
  const result={status:'held',publication:false,joint,text,holds:[...joint.holds]};
  const {holds}=result,questions=[...joint.questions];
  const add=(stage,rows)=>holds.push(...rows.map(h=>({stage,...h})));
  const fail=(stage,e)=>add(stage,e.holds??[{reason:e.message}]);
  if(joint.plan){
    try{
      const geometry=reconcile(joint.plan,joint.options);
      result.geometry=geometry;
      add('69',geometry.holds);
      if(sheet&&!holds.length){
        result.sheet=sheetFor(joint,sheet,holds);
        result.text=interpret(source,{sheet:result.sheet});
      }
    }catch(e){fail('survey',e)}
  }
  add('68',result.text.questions.filter(q=>q.id!=='approval'));
  if(!holds.length&&result.text.questions.some(q=>q.id==='approval')){
    questions.push({id:'batch',floor:joint.plan.entry[0],cause:'review-source-and-measurements',
      citations:result.text.spans.map(({id,raw,document})=>({id,raw,document})),
      candidates:[{id:'approve',revision:result.text.revision}],
      dependencies:{rules,revision:result.text.revision,geometry:joint.geometry,
        associations:hash([joint.areas,joint.routes,joint.inferences]),plan:result.geometry.after},
      checks:['interpret68','verify67','reconcile69','bridge66','play70']});
  }
  function record(){
    const blocked=holds.filter(h=>!joint.questions.some(q=>h.id===q.id)).map((h,i)=>({
      id:'hold-'+i,floor:h.floor||joint.plan?.entry?.[0]||'source',cause:hash([h.reason,h.stage,h.id,h.path,h.candidate,h.refs,h.at]),
      citations:[...(h.refs??[]).map(id=>({id})),{observation:hash(h)}],
      candidates:[],checks:[h.stage??'cross-reference'],protected:true,
      dependencies:{rules,source:result.text.revision,geometry:joint.geometry??hash(input.atlas)}}));
    return review({questions:[...questions,...blocked],ledger,answers});
  }
  result.decisions=record();
  if(!result.decisions.accepted.some(a=>a.id==='batch')){
    if(!holds.length)holds.push({reason:'Batch approval required'});
    return result;
  }
  try{
    const approved=interpret(source,{sheet:result.sheet,review:{revision:result.text.revision,approve:true}});
    if(!approved.loadable)throw Error('Full source review failed');
    result.approval={revision:approved.revision,pack:approved.pack.revision};
    result.geometry=reconcile(joint.plan,{...joint.options,placement:approved.placement});
    if(result.geometry.holds.length)add('69',result.geometry.holds);
    else{
      const {pack,...binding}=bridge(result.geometry,approved);
      result.binding=binding;
      const report=benchmark(pack,play);
      result.coverage=report;
      result.inspectionPack=pack;
      for(const regression of report.regressions){
        reproduce(pack,{...report,regression});
        holds.push({stage:'70',reason:regression.code,id:regression.faultId});
      }
      result.unexplored=report.runs[0].unknown;
      for(const link of pack.links)if(report.missing.actions.includes(link.id))
        holds.push({stage:'70',reason:'Unwitnessed crossing',id:link.id});
      if(report.missing.endings.length)holds.push({stage:'70',reason:'Unwitnessed ending'});
      if(!holds.length){result.status='staged';result.pack=pack;delete result.inspectionPack}
    }
  }catch(e){fail('compile-play',e)}
  if(holds.length)result.decisions=record();
  return result;
}
module.exports={stage};
if(require.main===module)require('./cli.cjs').main(stage);
