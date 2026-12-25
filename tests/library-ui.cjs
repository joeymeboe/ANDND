'use strict';
// LIBRARY_UI=1 node tests/local-first-journey.cjs
const assert=require('node:assert/strict');
module.exports=async function({page,loaded,ready,errors}){
  const capture=async id=>{
    if(process.env.HUD_SHOTS)await page.screenshot({path:process.env.HUD_SHOTS+'/'+id+'.png'});
  };
  async function checkRoom(place){
    await page.locator('.oh-play .oh-hud .rv-stop').waitFor({state:'attached'});
    const data=await page.evaluate(()=>{
      const {place,frame:f,revision,stamp}=fixture.view;
      const {width,height}=document.querySelector('.rv-board').getBoundingClientRect();
      return {place,revision,stamp,full:width===innerWidth&&height===innerHeight,
        live:!!(f.orbit&&f.floor&&f.walk),party:f.actors.length,faces:f.orbit?.tri.length};
    });
    assert.equal(data.place,place);
    assert(data.full&&data.live&&data.party===2&&data.faces>500,JSON.stringify(data));
    return data;
  }
  const map=async (name,down=false)=>{
    await page.tap('.cm-trigger');
    const btn=page.locator('button.cm-route[title$="'+name+'"]');
    if(down){assert.match(await btn.innerText(),/Stairs down/);await capture('stairs')}
    await btn.tap();
  };
  await page.evaluate(()=>fixture.signal(false));
  const entry=await checkRoom('Library');
  assert.equal(entry.revision,loaded.revision);
  const inspectStack=async name=>{
    const info=await page.evaluate(()=>{
      const {levels,joins}=fixture.view.frame.floor;
      return [levels?.length,joins?.length,joins?.[0].kind,Math.sign(levels?.[0].offset[2])];
    });
    assert.deepEqual(info,[1,1,'stairs',name==='above'?1:-1]);
    await page.tap('[data-oh=menu]');
    await page.tap('.oh-panel .rv-levels');
    await capture(name);
    await page.tap('[data-oh=menu]');
    await page.tap('.oh-panel .rv-overview');
  };
  await capture('entry');
  await page.tap('[data-oh=all]');
  await page.locator('.oh-row').filter({hasText:'Examine the desk'}).tap();
  await page.waitForFunction(n=>fixture.view.revision>n,entry.revision);
  if(await page.evaluate(()=>fixture.view.pending)){
    await page.locator('#session-inline button').filter({hasText:'Confirm'}).tap();
  }
  await page.waitForFunction(()=>!fixture.view.pending&&fixture.view.journal.at(-1).includes('sit on the desk'));
  const inspected=await checkRoom('Library');
  assert.equal(inspected.faces,entry.faces);
  await capture('library');
  // The west shelf is on an unstepped square. The two armchairs sit in
  // non-walkable bays. Track the actual rendered vertices, not a room ID.
  const furniture=()=>page.evaluate(()=>{
    const {xyz}=fixture.view.frame.orbit;
    const inBox=(x,y,w,d)=>xyz.filter(([a,b,z])=>a>x&&a<x+w&&b>y&&b<y+d&&z>.1).length>20;
    return [inBox(1.3,3.7,.6,.3),inBox(1.2,.2,.6,.6),inBox(3.2,.2,.6,.6),inBox(2,3.7,1,.3)];
  });
  const move=async square=>{
    const target=await page.evaluate(p=>{
      const t=roomJourney.candidates(false,p)[0];
      return t&&{x:t.x,y:t.y,end:fixture.view.revision+t.points.length};
    },square);
    assert(target,'Missing aisle '+square);
    await page.touchscreen.tap(target.x,target.y);
    await ready(target.end);
    assert.deepEqual(await page.evaluate(()=>{
      const f=fixture.view.frame;return f.orbit.points[f.actors[0]].slice(0,2);
    }),square);
    return checkRoom('Library');
  };
  assert.deepEqual(await furniture(),[true,true,true,true]);
  assert.equal((await move([1.5,2.5])).faces,entry.faces);
  assert.deepEqual(await furniture(),[true,true,true,true]);
  await capture('west');
  const opposite=await move([3.5,2.5]);
  assert.deepEqual(await furniture(),[true,true,true,true]);
  assert.equal(opposite.faces,entry.faces);
  await capture('east');
  await page.reload();
  await page.waitForFunction(()=>DMConnect.phase==='offline'&&DMConnect.local.local(fixture.play));
  await page.tap('#session-resume-0');
  await ready(opposite.revision);
  assert.deepEqual(await checkRoom('Library'),opposite);
  assert.deepEqual(await furniture(),[true,true,true,true]);
  const returned=await move([1.5,2.5]);
  assert.deepEqual(await furniture(),[true,true,true,true]);
  await capture('west-return');
  await map('Upper hall');await ready(returned.revision+2);
  await checkRoom('Upper hall');
  await page.tap('[data-oh=eye]');await capture('upper');
  await inspectStack('below');
  await map('Main hall',true);await ready(returned.revision+4);
  assert.equal(await page.evaluate(()=>fixture.view.place),'Main hall');
  await checkRoom('Main hall');await capture('ground');
  await inspectStack('above');
  await page.tap('[data-oh=view]');
  await page.tap('[data-oh=menu]');
  assert(await page.locator('.oh-panel .rv-levels').isHidden());
  await page.tap('.oh-panel .rv-overview');
  await capture('plan');
  assert.equal(await page.evaluate(()=>fixture.view.revision),returned.revision+4);
  await page.tap('[data-oh=view]');
  await map('Upper hall');await ready(returned.revision+6);
  await checkRoom('Upper hall');
  await inspectStack('below');
  assert.equal(await page.evaluate(()=>fixture.view.revision),returned.revision+6);
  assert(!errors.length&&!await page.evaluate(()=>fixture.forbidden));
  console.log('Library aisle, offline resume, aligned levels from both stair landings, top-down and return trip OK');
};
