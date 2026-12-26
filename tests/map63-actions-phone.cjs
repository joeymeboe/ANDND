'use strict';
// Actual client, menu and shared session. Opposite orders at the two widths
// prevent a preferred first portal from making this fixture look correct.
const A=require('node:assert/strict');
const {description,journey,id}=require('./map63-actions-play.cjs');
const {rehearse}=require('./map63-interiors-phone.cjs');
const rows=Object.fromEntries(description.inspect.map(v=>[v.key,v]));
const label=k=>rows[k].name;
async function exercise({page,run,phase,width,calls,capture}){
  const all=Object.keys(rows);
  async function check(keys){
    const active=keys.map(label).sort();
    const observation=await page.evaluate(names=>{
      const {portals,picks=[]}=last.frame;
      const keep=label=>names.includes(label);
      return {actions:last.actions.map(a=>a.label).filter(keep).sort(),
        picks:picks.map(g=>g.portals.map(i=>portals[i].label).sort()).filter(ls=>ls.some(keep))};
    },all.map(label));
    A.deepEqual(observation.actions,active);
    A.deepEqual(observation.picks,keys.length?[active]:[]);
  }
  const overlay=page.locator('.oh-panel:visible');
  const menu=async()=>overlay.locator('.oh-row span').evaluateAll(rows=>rows.map(r=>r.firstChild.textContent));
  async function hit(key,expected){
    const a=run.env.anchors[id(key)],o=run.env.objects[a.fittings[0]];
    const point=await page.evaluate(p=>roomJourney.project(p),[o.x+o.w/2,o.y+o.h/2,key==='crest'?.7:.4]);
    A(await page.evaluate(p=>document.elementFromPoint(...p)?.matches('.rv-board'),point));
    await page.touchscreen.tap(...point);
    await overlay.locator('[data-offer]').first().waitFor({state:'visible'});
    A.deepEqual((await menu()).sort(),expected.map(label).sort());
  }
  async function commit(k,expected,proof){
    const rev=calls.at(-1).revision;
    const q=overlay.locator('[data-offer]').filter({hasText:label(k)});
    A.equal(await q.count(),1);
    await q.tap();
    const confirm=page.getByRole('button',{name:'Confirm · '+label(k),exact:true}).filter({visible:true}).first();
    await confirm.waitFor();
    A.equal(calls.at(-1).revision,rev+1);
    A(await page.evaluate(text=>last.pending&&!JSON.stringify(last).includes(text),rows[k].text));
    if(proof)await capture('pending');
    await confirm.tap();
    await page.waitForFunction(r=>last.revision===r+2&&!last.pending,rev);
    A(await page.evaluate(text=>last.journal.some(s=>s.includes(text)),rows[k].text));
    await check(expected);
  }
  if(phase==='atTarget'){
    await check(['marks']);
    for(const k of ['lid','lining','crest']){
      A(!await page.evaluate(q=>JSON.stringify(last).includes(q),label(k)));
    }
    await hit('marks',['marks']);
    await commit('marks',['lid','lining']);
    await page.locator('[data-oh=all]:visible').tap();
    await overlay.waitFor();
    A.deepEqual((await menu()).filter(t=>all.map(label).includes(t)).sort(),['lid','lining'].map(label).sort());
    await capture('all');
    await page.evaluate(()=>window.briarBack());
    await overlay.waitFor({state:'hidden'});
    const [first,other]=width===320?['lid','lining']:['lining','lid'];
    await hit(first,[first,other]);await capture('shared');
    await commit(first,[other],true);
    await hit(other,[other]);await capture('remaining');
    await commit(other,['crest']);
    A.equal(calls.length,7);
    await capture('completed');
  }else{
    await check(['crest']);
    await hit('crest',['crest']);await capture('elsewhere');
    await commit('crest',[]);await capture('spent');
    A.equal(calls.length,3);
  }
}
module.exports={exercise};
if(require.main===module)rehearse(journey(),['atTarget','atCrest'],exercise)
  .catch(e=>{console.error(e.stack?.slice(0,900));process.exitCode=1});
