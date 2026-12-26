'use strict';
// One original measured ground floor in the previously verified control.
// The party, all placements and every action come from the regular pipeline.
const A=require('node:assert/strict');
const {register}=require('./map63-interiors-play.cjs');
const {description,journey:ordered,id}=require('./map63-actions-play.cjs');
const outline={rows:[
 '#####......',
 '#####......',
 '#####......',
 '#####......',
 '...........',
 '...........',
 '...........',
 '...........'
],door:[7,7]};
const example={...description,outline};
function journey(){
  const run=ordered(register(example));
  const {fixture}=require('../tools/architecture_audit/code/journey53.cjs');
  const {route}=require('./open-world-journey.cjs');
  const node=require('../campaign/shared-world/index.cjs').catalog().nodes['interior-e1'];
  const {at,xy,byAt}=node,allowed=new Set(run.env.cells.map(String));
  A.deepEqual(run.env.interior.outline,outline.rows);
  A.equal(byAt.size,allowed.size);
  for(const cell of byAt.values()){
    const [x,y]=xy(cell.at);
    A.equal(outline.rows[y][x],'.');
    const edges=[[x-1,y],[x+1,y],[x,y-1],[x,y+1]].map(String).filter(k=>allowed.has(k));
    A.deepEqual(cell.neighbors.map(q=>String(xy(q))).sort(),edges.sort());
  }
  // Traverse both arms from the earned arrival, including a cold restore
  // beside the cut. Every step must be offered by the active shared game.
  const f=fixture(run.dm,run.arrival);
  A.deepEqual(xy(f.scene().position),outline.door);
  function check(){
    const seats=Object.values(f.state.play.members).map(m=>{
      A.equal(m.place,'interior-e1');return String(xy(m.position));
    });
    A.equal(new Set(seats).size,2);A(seats.every(q=>allowed.has(q)));
  }
  function reach(to){
    const path=route(node,f.scene().position,at(to));
    for(const cell of path){
      A(allowed.has(String(cell)));
      f.choose(a=>a.op==='step'&&String(a.target)===String(at(cell)));
      A.deepEqual(xy(f.scene().position),cell);check();
    }
    return path.length;
  }
  check();
  const left=reach([1,4]);
  f.resume();check();
  const around=reach([5,1]);
  A(around>7);
  const returned=reach(outline.door);
  f.resume();check();
  const saved=fixture(run.dm,run.oneLeft);
  A.deepEqual(saved.offers().filter(a=>a.op==='subject'&&a.target.startsWith(id(''))).map(a=>a.target),[id('lining')]);
  A.deepEqual(saved.scene().position,fixture(run.dm,run.atTarget).scene().position);
  return {...run,result:{...run.result,open:byAt.size,left,around,returnedSteps:returned,
    skipped:20,coldRestore:true}};
}
module.exports={outline,example,journey};
if(require.main===module)console.log(JSON.stringify(journey().result,null,2));
