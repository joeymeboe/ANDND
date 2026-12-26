'use strict';
const A=require('node:assert/strict');
const {register}=require('./map63-interiors-play.cjs');
const {journey:ordered,id}=require('./map63-actions-play.cjs');
const {example}=require('./map63-outline-play.cjs');
// Independent grid rotation for a controlled survey. Use native columns as
// the next rows, preserving the original door and measured void.
function turn({rows,door,face='S'}){
  return {rows:Array.from(rows[0],(_,i)=>rows.map(r=>r[i]).reverse().join('')),
    door:[rows.length-1-door[1],door[0]],face:{S:'W',W:'N',N:'E',E:'S'}[face]};
}
const west={...example,outline:turn(example.outline)};
function journey(){
  const run=ordered(register(west));
  const node=require('../campaign/shared-world/index.cjs').catalog().nodes['interior-e1'];
  const {fixture}=require('../tools/architecture_audit/code/journey53.cjs');
  const arrival=fixture(run.dm,run.arrival),remaining=fixture(run.dm,run.oneLeft);
  const {env}=run;
  A.deepEqual(env.interior.outline,west.outline.rows);
  A.deepEqual(env.openings,[[0,7,-1,0]]);
  A.deepEqual(node.xy(arrival.scene().position),[0,7]);
  A.deepEqual(node.xy(remaining.scene().position),env.anchors[id('lining')].at);
  for(const xy of env.cells){
    A.deepEqual(node.xy(node.at(xy)),xy);A(node.byAt.has(String(node.at(xy))));
  }
  for(const actor of Object.values(arrival.state.play.members))A(node.byAt.has(String(actor.position)));
  A.deepEqual(remaining.offers().filter(a=>a.op==='subject'&&a.target.startsWith(id(''))).map(a=>a.target),[id('lining')]);
  return {...run,result:{...run.result,face:'W',lookup:env.cells.length,restoredOne:true}};
}
module.exports={journey,turn,west};
if(require.main===module)console.log(JSON.stringify(journey().result,null,2));
