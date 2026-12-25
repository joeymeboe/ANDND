'use strict';
// Use the actual bundled WebGL renderer, replay-validated public states and
// trusted touchscreen taps. No production storage or injected app commands.
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {doc,quay}=require('./lockhouse-geometry-state.cjs');
const file=path.resolve(process.env.SQUARE_HTML||process.env.DM_HTML||'ANDND-Play.html');
const digest=()=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const shots=process.env.BELL_SHOTS;
async function exercise(browser,width,height,model){
  const p=await browser.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width,height}});
  const errors=[];
  p.setDefaultTimeout(7000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())});
  const frames=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const snapshot=()=>p.evaluate(()=>SquareUI.current.state);
  const action=id=>p.locator('[data-sq="'+id+'"]').tap();
  const shot=async name=>{
    if(!shots||!model)return;
    fs.mkdirSync(shots,{recursive:true});
    await p.screenshot({path:path.join(shots,name+'.png')});
  };
  const mount=async state=>{
    await p.evaluate(([map,state])=>{
      let host=document.getElementById('lockFixture');
      if(!host){
        host=document.createElement('div');host.id='lockFixture';
        host.style.cssText='position:fixed;inset:0;z-index:99';document.body.append(host);
      }
      SquareUI.mount(host,{map,state,save:()=>true,close(){}});
    },[doc,state]);
    await frames();
  };
  const point=target=>p.evaluate(t=>{
    const sf=SquareUI.current.surface,b=document.querySelector('.sq-board').getBoundingClientRect();
    const a=typeof t==='string'?sf.targets.find(a=>a.id===t):sf.xy({q:t[0],r:t[1]});
    const pt=sf.cam.xy(a,a.height*.46||0);
    return {x:b.x+pt.x,y:b.y+pt.y};
  },target);
  const tap=async target=>{
    const {x,y}=await point(target);
    await p.touchscreen.tap(x,y);
  };
  const cross=(id,physical=model)=>physical?tap(id):action('go-'+id);
  const arrive=async(floor,n)=>{
    await p.waitForFunction(([f,n])=>{
      const s=SquareUI.current.state;
      return s.floor===f&&s.arrivals===n&&!s.walk;
    },[floor,n]);
    await frames();
    const s=await snapshot();
    assert.equal(s.selected,'hero');assert.equal(s.members.length,2);
    assert.notDeepEqual(s.positions.hero,s.positions.ally);
    assert.deepEqual(errors,[]);
  };
  const inspect=async floor=>{
    const result=await p.evaluate(()=>{
      const sf=SquareUI.current.surface,b=document.querySelector('.sq-board').getBoundingClientRect();
      const missed=[];
      for(const c of sf.grid.cells.filter(c=>!c.block)){
        const pt=sf.cam.xy(sf.xy(c));
        const t=document.elementFromPoint(b.x+pt.x,b.y+pt.y);
        if(t?.dataset.q!==String(c.q)||t?.dataset.r!==String(c.r))missed.push([c.q,c.r]);
      }
      const clipped=sf.targets.filter(t=>{
        const pt=sf.cam.xy(t,t.height*.46);
        return pt.x<0||pt.y<0||pt.x>=b.width||pt.y>=b.height;
      }).map(t=>t.id);
      const gl=document.querySelector('.sq-board canvas').getContext('webgl');
      return {missed,clipped,depth:gl.getParameter(gl.DEPTH_BITS),origin:sf.origin};
    });
    assert.deepEqual(result.missed,[],floor+' missed squares');
    assert.deepEqual(result.clipped,[],floor+' clipped targets');
    assert(result.depth>0);
    assert.deepEqual(result.origin,[floor==='quay'?0:40,0,floor==='loft'?10:0]);
    assert.equal(await p.locator('.sq-pad,[data-sq=stick]').count(),0);
    await shot(floor);
  };
  await p.goto(pathToFileURL(file).href);
  assert.deepEqual(await p.evaluate(()=>LockhouseMap),doc,'The public map must be in the app');
  for(const selector of ['#beginQuest','#pause','#adventures','#floodgate','#areaBoard']){
    await p.locator(selector).tap();await frames();assert.deepEqual(errors,[]);
  }
  const fresh=await snapshot();
  assert.equal(fresh.floor,'quay');
  assert.equal(fresh.map,'lockhouse');
  await inspect('quay');
  await cross('enter');
  await frames();
  assert.deepEqual(await snapshot(),fresh);
  // Run the repeatable traversal on a validated post-fight checkpoint.
  // The player-facing launch and the pre-fight gate above use the app vault.
  await mount(quay);
  await cross('enter');
  await action('stop');await arrive('quay',0);
  await cross('enter');await arrive('works',1);
  await inspect('works');
  const before=await point('leave');
  await tap([3,3]);
  await p.waitForFunction(()=>!!SquareUI.current.state.walk);
  const moving=await point('leave');
  await arrive('works',1);
  const after=await point('leave');
  assert.deepEqual((await snapshot()).positions.hero,{q:3,r:3});
  const drift=Math.max(...[moving,after].map(pt=>Math.hypot(pt.x-before.x,pt.y-before.y)));
  assert(drift<=.5,'Camera drift '+drift);
  if(model)await tap('@take');else await action('take');
  await p.waitForFunction(()=>SquareUI.current.state.itemOwner==='hero');
  await frames();
  assert(!await p.evaluate(()=>SquareUI.current.surface.targets.some(t=>t.id==='@take')));
  await cross('ascend');await arrive('loft',2);
  await inspect('loft');
  if(model){
    await tap([3,1]);await arrive('loft',2);
    assert.deepEqual((await snapshot()).positions.hero,{q:3,r:1});
    await tap([5,0]);await arrive('loft',2);
    assert.deepEqual((await snapshot()).positions.hero,{q:5,r:0});
  }
  await cross('descend');await arrive('works',3);
  await cross('leave');await arrive('quay',4);
  assert.deepEqual((await snapshot()).positions.hero,{q:6,r:2});
  assert.deepEqual(errors,[]);
  console.log('PASS 3 ·',width+'×'+height,model?'objects':'labels','on 3 floors. Entry gate, Stop, 4 crossings, crank, pair and return. Drift',drift,'CSS px.');
  await p.close();
}
(async()=>{
  const hash=digest(),browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    await exercise(browser,390,844,true);
    await exercise(browser,320,568,false);
    assert.equal(hash,digest());
    console.log('HTML SHA-256',hash);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
