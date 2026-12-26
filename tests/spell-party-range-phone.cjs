'use strict';
// Reuse the signed-client transport and phone sizes from the counted
// interior rehearsal. This callback only touches ordinary in-game controls.
const A=require('node:assert/strict');
const {journey}=require('./spell-party-range-play.cjs');
async function exercise({page,calls,capture}){
  const read=()=>page.evaluate(()=>[last.revision,last.sheet.slots[0],!!last.pending]);
  const original=await read();
  A.deepEqual(original,[13,2,false]);
  const offer=async()=>{
    const row=page.locator('.oh-panel:visible [data-offer]').filter({hasText:/Sanctuary.*Pip/});
    if(!await row.count())await page.locator('[data-oh=powers]:visible').tap();
    await row.waitFor();A.equal(await row.count(),1);
    await row.scrollIntoViewIfNeeded();
    A.match(await row.innerText(),/slot 1/i);
    return row;
  };
  const confirm=()=>page.getByRole('button',{name:/^Confirm.*Sanctuary.*Pip/}).first();
  const row=await offer();await capture('offer');
  await row.tap();await confirm().waitFor();
  A.deepEqual(await read(),[14,2,true]);await capture('quote');
  await page.getByRole('button',{name:'Cancel',exact:true}).filter({visible:true}).first().tap();
  await page.waitForFunction(()=>last.revision===15&&!last.pending);
  A.deepEqual(await read(),[15,2,false]);
  await (await offer()).tap();await confirm().waitFor();
  A.deepEqual(await read(),[16,2,true]);await confirm().tap();
  await page.waitForFunction(()=>last.revision===17&&!last.pending);
  A.deepEqual(await read(),[17,1,false]);
  const result=await page.evaluate(()=>({
    stale:last.actions.some(a=>/Sanctuary.*Pip/.test(a.label)),
    ward:last.companion.sheet.effects.some(s=>s.includes('Sanctuary')),
    story:last.journal.some(s=>/Sanctuary.*Pip/.test(s))
  }));
  A.deepEqual(result,{stale:false,ward:true,story:true});
  A.deepEqual(calls.map(c=>c.op),['resume','choose','choose','choose','choose']);
  await capture('paid');
}
function main(rehearse){
  const run=journey();
  return rehearse(run,['start'],exercise);
}
module.exports={main};
if(require.main===module)main(require('./map63-interiors-phone.cjs').rehearse)
  .catch(e=>{console.error(e.stack?.slice(0,780));process.exitCode=1});
