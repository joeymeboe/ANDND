'use strict';
// Apply exactly the candidate concentration prompt to a checksum-verified
// copy of the released client. Do not replace its transport or other code.
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const {journey}=require('./spell-party-armor-play.cjs');
function prepare(released){
  const html=released.toString(),source=fs.readFileSync(path.join(__dirname,'../game/session-ui.js'),'utf8');
  const start='function focusChoice(',end='function carryNote(';
  const candidate=source.slice(source.indexOf(start),source.indexOf(end));
  const prior=candidate.replace('|Shield of Faith|Barkskin|','|');
  A.notEqual(prior,candidate);A.equal(html.split(prior).length,2);
  return Buffer.from(html.replace(prior,()=>candidate));
}
async function exercise({page,calls,capture,run}){
  const initial=run.result.before.revision;
  const get=async(revision,pending,paid=false)=>{
    await page.waitForFunction(r=>last.revision===r,initial+revision);
    const value=await page.evaluate(()=>[!!last.pending,last.sheet.slots[0],last.companion.sheet.ac]);
    A.deepEqual(value,[pending,paid?1:2,paid?run.result.protected:run.result.base]);
  };
  const offer=async pattern=>{
    const row=page.locator('.oh-panel:visible [data-offer]').filter({hasText:pattern});
    if(!await row.count())await page.locator('[data-oh=powers]:visible').tap();
    await row.waitFor();A.equal(await row.count(),1);
    await row.scrollIntoViewIfNeeded();
    return row;
  };
  const button=name=>page.getByRole('button',{name}).filter({visible:true}).first();
  const replace=()=>button(/^Replace Guidance · Cast Shield of Faith · Pip/);
  const keep=()=>button(/^Keep Guidance$/);
  const ward=/Shield of Faith.*Pip/;
  await get(0,false);
  const row=await offer(ward);
  A.match(await row.innerText(),/\+2 AC.*Slot 1.*Ends current concentration/);
  await capture('armor-choice');
  await row.tap();await replace().waitFor();await keep().waitFor();
  await get(1,true);
  A.match(await replace().innerText(),/Slot 1.*Concentration.*10 min/);
  await capture('armor-confirm');
  await keep().tap();await get(2,false);
  A.equal(await page.locator('.oh-panel:visible [data-offer]').filter({hasText:ward}).count(),1);
  await (await offer(ward)).tap();await replace().waitFor();await get(3,true);
  await replace().tap();await get(4,false,true);
  A(await page.evaluate(()=>last.companion.sheet.effects.some(s=>s.includes('Shield of Faith'))&&
    last.sheet.effects.some(s=>s.includes('Shield of Faith · concentrating'))&&
    last.journal.some(s=>s.includes('Shield of Faith · Pip'))));
  await capture('armor-paid');
  await (await offer(/^Guidance · Next check/)).tap();await get(5,true,true);
  const reverse=button(/^Replace Shield of Faith · Cast Guidance/),retain=button(/^Keep Shield of Faith$/);
  await reverse.waitFor();await retain.waitFor();
  await capture('armor-reverse');
  await retain.tap();await get(6,false,true);
  A.deepEqual(calls.map(c=>c.op),['resume',...Array(6).fill('choose')]);
}
function main(rehearse){return rehearse(journey(),['start'],exercise,prepare)}
module.exports={main};
if(require.main===module)main(require('./map63-interiors-phone.cjs').rehearse)
  .catch(e=>{console.error(e.stack?.slice(0,780));process.exitCode=1});
