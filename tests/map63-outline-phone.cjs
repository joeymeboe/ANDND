'use strict';
// Same client and same earned actions. Only the local geometry module differs.
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const {journey,outline}=require('./map63-outline-play.cjs');
const {rehearse}=require('./map63-interiors-phone.cjs');
const {exercise:actions}=require('./map63-actions-phone.cjs');
function prepare(released){
  const html=released.toString(),source=fs.readFileSync(path.join(__dirname,'../game/world72-geometry.js'),'utf8');
  const head='const WorldGeometry=(()=>',tail="if(typeof module!=='undefined')module.exports=WorldGeometry;\n";
  const offset=html.indexOf(head)-source.indexOf(head),end=html.indexOf(tail,offset)+tail.length;
  A(offset>0&&end>offset);A.equal(html.split(head).length,2);
  A.equal(sha(html.slice(offset,end)),'243f5d220cf3c9b9c2bd9a75a9b067a58a829081f9d8cd19aeecc1e07d638230');
  return Buffer.from(html.slice(0,offset)+source+html.slice(end));
}
async function exercise(context){
  const {page,run,phase,width,calls,capture}=context;
  const snapshot=await page.evaluate(()=>{
    const {floor,orbit,walk,worldId}=last.frame;
    const cells=new Set(floor.cells.map(String));
    const valid=walk.routes.every(({path})=>path.every((k,i)=>{
      const [x,y]=orbit.points[k],[a,b]=orbit.points[i?path[i-1]:walk.party[0].point];
      return cells.has([x-.5,y-.5].join())&&Math.abs(a-x)+Math.abs(b-y)===1;
    }));
    return {shape:orbit.terrain.area.interior.outline,cells:floor.cells,
      revision:worldId,walkable:!!walk.routes.length&&valid};
  });
  A(snapshot.walkable);
  A.deepEqual(snapshot.shape,outline.rows);
  A.deepEqual(snapshot.cells,run.env.cells);
  A.equal(snapshot.revision,run.result.world);
  if(phase!=='arrival')return actions(context);
  await page.locator('[data-oh=menu]:visible').tap();
  await page.locator('.oh-panel .rv-overview:visible').tap();
  await capture('outline');
  const x=width*.67,y=page.viewportSize().height*.53;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x-width*.47,y-76,{steps:8});await page.mouse.up();
  await capture('recess');
  A.deepEqual(calls.map(c=>c.op),['resume']);
}
async function main(){
  await rehearse(journey(),['arrival','atTarget','atCrest'],exercise,prepare);
}
module.exports={main,prepare};
if(require.main===module)main().catch(e=>{console.error(e.stack?.slice(0,900));process.exitCode=1});
