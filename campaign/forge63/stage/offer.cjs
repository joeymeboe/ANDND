'use strict';
// Exercise actual buttons for the currently offered command. This module is
// a desktop playtest driver only. It never submits a command to a reducer.
async function choose(page,cmd){
  const tap=selector=>page.locator(selector).first().tap();
  await page.locator('#session-room[data-renderer=orbit] .rv-board').first().waitFor();
  const direct='[data-command='+JSON.stringify(cmd)+']:visible';
  if(await page.locator(direct).count())return tap(direct);
  const combat=await page.locator('.ch-hud:visible').count();
  if(combat)await tap('.ch-main:visible');
  else await tap('[data-oh=all]:visible');
  if(!combat&&!(await page.locator(direct).count())){
    const candidate=cmd.startsWith('lead:')?'[data-oh=party0]':cmd.startsWith('rest')?'[data-oh=rest]':'[data-oh=bag]';
    await tap('[data-oh=close]:visible');
    await tap(candidate);
  }
  for(let i=0;i<2&&!await page.locator(direct).count();i++){
    const options=page.locator('[data-world-offers]:visible');
    const index=await options.evaluateAll((rows,cmd)=>rows.findIndex(b=>JSON.parse(b.dataset.worldOffers).includes(cmd)),cmd);
    if(index===-1)break;
    await options.nth(index).tap();
  }
  await tap(direct);
}
module.exports={choose};
