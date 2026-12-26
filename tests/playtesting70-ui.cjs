'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {assembleCatalog}=require('../game/build.cjs');
const {root}=require('../campaign/catalog66/index.cjs');
const {model,replay}=require('../campaign/playtesting70/model.cjs');
const {sample}=require('../campaign/playtesting70/run.cjs');
const {battle,seal}=require('./playtesting70-fixtures.cjs');
const pack=battle();
pack.version=2;
pack.encounters[0].foe.hp=22;
pack.rules={facts:{paid:false}};
pack.gameplay={version:1,actions:[{id:pack.items[0].id,actor:'active',repeat:'once',effects:[{fact:'paid',value:true}]}]};
const {draftReview}=require('../campaign/playtesting70/model.cjs');
const {hold,authoring}=draftReview(seal(pack));
if(hold){
  assert.equal(hold.code,'unregistered-draft');
  assert(authoring.inventory.actions.includes(pack.items[0].id));
  assert.throws(()=>model(pack),/Unregistered/);
  assert.throws(()=>assembleCatalog(os.tmpdir()),/Packaging held/);
  console.log('HELD unregistered catalog journey. No UI, combat or restore coverage claimed.');
  process.exitCode=77;
}else{
  // Preserve the historical UI contract until this exact pack has an approved reader.
  historical();
}
function historical(){
const {chromium}=require('playwright');
const m=model(pack),seed=1;
const route=sample(m,{seed,budget:28,linear:true}).endings.goal;
assert.ok(route);
function assemble(dir){
  for(const id of ['mine','death-house'])fs.cpSync(path.join(root,id),path.join(dir,id),{recursive:true});
  const sub=path.join(dir,pack.id);
  fs.mkdirSync(sub);
  fs.writeFileSync(path.join(sub,'pack.json'),JSON.stringify(pack));
  fs.writeFileSync(path.join(sub,'manifest.json'),JSON.stringify({version:1,id:pack.id,reader:'standard-2014',
    summary:pack.title,credits:'Offline control.'}));
  // Standard packs normally use flat inlays. Add one visual-only obstacle
  // to the disposable mesh. Observe the real surface and marker before tap.
  const html=assembleCatalog(dir)
    .replace('return {o,hits};',`if(v.props.some(r=>r.id==='key')){
      owner={kind:'test-pillar'};solid(1.5,2.5,0,.94,.94,2,'b14834');
    }return {o,hits};`)
    .replace('if(hit)markers.push',`if(item.id==='key'&&orbit){
      const h=orbit.surfaceAt(x,y);
      window.marker70={x:x/scale,y:y/scale,z:h?.z,kind:geometry.hits[h?.index]?.kind};
    }if(hit)markers.push`);
  assert.ok(html.includes('test-pillar')&&html.includes('marker70'));
  return html;
}
async function test(dir){
  const html=assemble(dir),url='https://offline.invalid/';
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    for(const width of [320,390]){
      const p=await browser.newPage({viewport:{width,height:width===320?690:844},isMobile:true,hasTouch:true});
      p.setDefaultTimeout(6000);
      const errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
      const tap=sel=>p.locator(sel).first().tap();
      const home=()=>tap('#session-catalog-'+pack.id);
      const prefix='andnd.adventure.1.'+pack.id+'.run.';
      const read=()=>p.evaluate(prefix=>Object.entries(localStorage).find(([k])=>k.startsWith(prefix)&&!k.endsWith('.previous'))[1],prefix);
      await p.goto(url);await home();await tap('#session-expedition-ready');
      await p.evaluate(seed=>{
        const original=crypto.getRandomValues;
        crypto.getRandomValues=function(a){
          if(a instanceof Uint32Array&&a.length===1){crypto.getRandomValues=original;a[0]=seed-1;return a}
          return original.call(this,a);
        };
      },seed);
      await tap('#session-expedition-enter');
      const canvas=p.locator('#mine65 canvas').first();
      await canvas.waitFor();
      const marker=await p.evaluate(()=>window.marker70);
      assert.ok(marker?.kind==='test-pillar'&&marker.z>.3,JSON.stringify(marker));
      let resumed=false,actions=0;
      for(const id of route.ids){
        if(id===pack.items[0].id)await canvas.tap({position:{x:marker.x,y:marker.y}});
        else await tap('[data-ui="actions"]:visible');
        const cmd='[data-command="'+id+'"]';
        if(!await p.locator(cmd).first().isVisible()&&id.includes(':'))
          await tap('details[data-ability="'+id.split(':')[0]+'"] summary');
        await tap(cmd+':visible');
        await p.waitForFunction(({prefix,actions})=>Object.entries(localStorage).some(([k,v])=>
          k.startsWith(prefix)&&!k.endsWith('.previous')&&JSON.parse(v).world.commands.length>actions),{prefix,actions});
        const bytes=await read(),world=JSON.parse(bytes).world;
        const ids=route.ids.slice(0,++actions);
        assert.deepEqual(world.commands,ids);
        const {s}=replay(m,{seed,ids});
        assert.deepEqual(m.reader.restore(world),s);
        if(!resumed&&s.mode==='combat'&&route.checkpoints[actions-1].mode==='combat'){
          assert.ok(s.actors.find(a=>a.id===s.active).hp>0);
          await p.reload();await home();await tap('[id^="session-expedition-resume-"]');
          await canvas.waitFor();assert.equal(await read(),bytes);
          resumed=true;
        }
      }
      assert.ok(resumed);assert.deepEqual(errors,[]);
      console.log({width,marker,actions,resumed,ending:route.checkpoints.at(-1).mode});
      await p.close();
    }
  }finally{await browser.close()}
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd70-'));
test(dir).finally(()=>fs.rmSync(dir,{recursive:true,force:true})).catch(e=>{console.error(e);process.exitCode=1});
}
