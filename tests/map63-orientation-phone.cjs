'use strict';
// Reuse the same disposable local transport and replace the one reviewed
// presentation script in the current client. The server draws live props.
const A=require('node:assert/strict'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {rehearse}=require('./map63-interiors-phone.cjs');
const {prepare}=require('./map63-outline-phone.cjs');
const {journey,west}=require('./map63-orientation-play.cjs');
function candidate(){
  const html=execFileSync('unzip',['-p',path.join(__dirname,'../ANDND-0.171.apk'),'assets/ANDND-Play.html'],{maxBuffer:8*1024*1024});
  A.equal(require('node:crypto').createHash('sha256').update(html).digest('hex'),
    'fcc3bc5c337974f147314bdca057d6eead486a870184ff8097ecb748e1f62134');
  return prepare(html);
}
async function exercise({page,run,width,calls,capture}){
  const view=await page.evaluate(()=>{
    const {floor,orbit,worldId}=last.frame;
    return {opening:orbit.terrain.area.openings,rows:orbit.terrain.area.interior.outline,
      cells:floor.cells,worldId};
  });
  A.deepEqual(view,{opening:[[0,7,-1,0]],rows:west.outline.rows,cells:run.env.cells,worldId:run.result.world});
  await page.locator('[data-oh=menu]:visible').tap();
  await page.locator('.oh-panel .rv-overview:visible').tap();
  await capture('west');
  const x=width*.67,y=page.viewportSize().height*.53;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x-width*.47,y-76,{steps:8});await page.mouse.up();
  await capture('return');
  A.deepEqual(calls.map(c=>c.op),['resume']);
}
async function main(){await rehearse(journey(),['arrival'],exercise,candidate)}
module.exports={main};
if(require.main===module)main().catch(e=>{console.error(e.stack?.slice(0,600));process.exitCode=1});
