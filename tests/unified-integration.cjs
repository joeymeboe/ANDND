'use strict';
// Run against the frozen, privately held independent plan. Neither this
// harness nor its expected answers are available to the compiler.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {compile}=require('../campaign/mapmaking/v2/unified/index.cjs');
const {create,replay}=require('../campaign/mapmaking/v2/unified/reader.cjs');
const {index}=require('../campaign/continuous-space.cjs');
const {frame}=require('../campaign/mapmaking/v2/unified/preview.cjs');
const root=path.resolve(__dirname,'../private/unified-dungeon/r2');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p+'.json')));
const source=read('inputs/unseen'),expected=read('inputs/expected'),prior=read('first-unseen/receipt');
const bad=compile(read('inputs/damaged'));
A(!bad.ok&&!bad.geo);A.equal(bad.report.errors.length,1);
A(bad.report.errors[0].includes(expected.damaged));
A.equal(bad.report.placements.generated,1,'continue independent floor after a bad stair');
const {geo,report:r,ok}=compile(source);
A(ok);A(prior.ok);A.equal(r.gameplay,prior.report.gameplay);A.equal(r.scenery,prior.report.scenery);
const atlas=index(geo),pair=Object.values(geo.endpoints).filter(e=>e.route==='turn');
A.equal(atlas.cellCount,expected.opens.reduce((a,b)=>a+b));
A.equal(pair.length,2);A.equal(geo.edges.filter(e=>e.token).length,expected.stairs+expected.doors);
A.deepEqual(atlas.offset(pair[0].at,pair[0].landing),expected.alignment);
A.equal(r.bindings.generated,expected.events);A.equal(r.placements.generated,expected.props);
const change=structuredClone(source);for(const f of change.floors)delete f.regions;
const one=compile(change);
A(one.ok);A.equal(one.report.gameplay,r.gameplay);
const wall=structuredClone(change);wall.floors[0].rows[3]='#...#...###';
const closed=compile(wall);
A(!closed.ok||closed.report.gameplay!==r.gameplay);
function exercise(g){
 const reader=create(g);
 const chest=g.actions.find(a=>a.prop),trigger=g.actions.find(a=>a.encounter),start=reader.head;
 const move=to=>reader.dispatch({type:'move',to});
 A.equal(reader.query(trigger.at).path.filter(p=>p.edge?.vertical).length,1);
 let arrive=move(trigger.at);
 for(let i=0;i<4&&arrive.reason==='budget';i++){
   reader.dispatch({type:'end'});arrive=move(trigger.at);
 }
 A.equal(arrive.reason,'trigger');A.equal(reader.state.active.length,1);
 A.throws(()=>reader.dispatch({type:'end'},start),/stale/);
 if(!reader.query(chest.approach).prefix.length)reader.dispatch({type:'end'});
 move(chest.approach);
 A.deepEqual(reader.state.at,chest.approach);
 const save=reader.save(),end=reader.dispatch({type:'act',id:chest.id});
 A.equal(end.events[0].id,chest.id);
 const pursued=reader.dispatch({type:'end'});
 A(pursued.events.some(e=>e.cost>0));
 const retreat=move(g.entry);A(retreat.cost>0);
 const cold=replay(g,JSON.parse(JSON.stringify(reader.save())));
 A.equal(cold.head,reader.head);A.deepEqual(cold.state,reader.state);
 A.throws(()=>replay(g,{...save,map:'other'}));
 return {save,head:end.head,at:chest.approach,trace:[arrive.cost,arrive.path,pursued.events,retreat.path,reader.state]};
}
const trip=exercise(geo);
A.deepEqual(exercise(one.geo).trace,trip.trace);
console.log('PASS independent cold build, corrected stair, repartition, wall, trigger, action, pursuit, retreat and replay');
module.exports={getFrame:width=>frame(geo,trip.at,width),apply(id){
 const s=replay(geo,trip.save);
 const result=s.dispatch({type:'act',id});A.equal(result.head,trip.head);
}};
