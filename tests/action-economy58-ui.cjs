'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const get=n=>require(path.resolve('campaign',n+'.cjs'));
const {Characters:C,DMLink:L}=get('game-runtime');
const {approach}=require('./action-economy58-replay.cjs');
function frames(){
 const {f,offer}=approach(),dm=f.dm,world=get('room-house43').open(dm);
 const samples={};
 function save(name){
  const state=f.state,s=state.play;
  samples[name]=width=>{
   const v=dm.view(state),room=world.present(state,{width,orbit:true},get('reply-limits').zeroTier);
   const {play,revision,actor}=s;
   const sheet=id=>({creator:2,level:s.sheets[id].level,hp:s.sheets[id].hp,max:C.profile(s.sheets[id]).maxHp});
   const result={revision,actor,stamp:L.digest([play,revision,v.head]),place:v.place,text:v.text,encounter:true,
    pending:v.pending,paused:false,name:v.name,role:v.role,together:v.together,other:v.other,actions:v.actions,
    sheet:sheet(actor),companion:sheet(actor==='hero'?'ally':'hero'),journal:[],chart:room.chart};
   result.frame=world.furnished(state,room,result,width,2);
   assert(result.frame?.orbit,'need furnished room');
   result.combat=get('session-desktop40').combatProjection(s,dm.scene(state),result,v.head);
   delete result.chart;
   return result;
  };
 }
 const take=(name,extra=false)=>f.act(f.offers().find(c=>c.target?.action===name&&!!c.target.granted===extra));
 save('before'); f.act(offer);save('giver');
 take('end');
 for(let i=0;i<4&&f.state.play.fight?.reaction;i++)take('decline');
 assert.equal(f.state.play.actor,'ally');
 save('recipient');
 return {samples,take,save,f};
}
module.exports={frames};
async function run(){
 const {chromium}=require('playwright'),html=require(path.resolve('game/build.cjs')).assemble();
 const {samples,take,save,f}=frames();
 // This is a real field turn, from a generated level 5 party. Change the
 // movement resource last so the reader can still quote it at first attack.
 take('strike');save('normal');
 take('dash',true);save('spent');
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/andnd157/browser',args:[
   '--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const url='https://appassets.androidplatform.net/ANDND-Play.html',errors=[],summary={};
  const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:640}});
  page.setDefaultTimeout(4500);
  await page.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort());
  page.on('pageerror',e=>errors.push(e.name+': '+e.message.slice(0,100)));
  await page.addInitScript(()=>{
   localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify(['e'.repeat(32)]));
   window.DMFolder={forget(){}};
  });
  await page.addInitScript(require(path.resolve('tests/room-journey.cjs')).install);
  const tap=s=>page.tap(s),ids=()=>page.evaluate(()=>window.chosen);
  const shot=async name=>{
   if(!process.env.ECONOMY_SHOTS)return;
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   await page.screenshot({path:path.join(process.env.ECONOMY_SHOTS,name+'.png')});
  };
  async function render(v,counts){
   await page.goto(url);
   await page.evaluate(view=>{
    window.chosen=[];
    DMConnect.playable=()=>true;
    DMConnect.play=async q=>{
     if(q.op==='resume'){roomJourney.received({proof:true,value:view});return view}
     if(q.op!=='choose'||q.stamp!==view.stamp)throw Error('unexpected command');
     chosen.push(q.choice);return new Promise(()=>{});
    };
   },v);
   await tap('#session-resume-0');
   await page.waitForFunction(()=>!!document.querySelector('.ch-main')&&roomJourney.lens());
   assert.deepEqual(errors,[]);
   const measured=await page.evaluate(()=>{
    const q=s=>Array.from(document.querySelectorAll(s));
    return {counts:q('.ch-resource b').map(b=>Number(b.textContent)),
     visible:q('.ch-main,.ch-end,.ch-resource').every(n=>{
      const r=n.getBoundingClientRect();return r.top>0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&r.height>0;
     }),fits:q('.ch-resource,.ch-sheet,.ch-economy,.ch-hud').every(n=>n.scrollWidth<=n.clientWidth+1),
     rows:new Set(q('.ch-resource').map(n=>n.offsetTop)).size};
   });
   assert.deepEqual(measured.counts,counts);
   assert(measured.visible&&measured.fits);return measured.rows;
  }
  const pick=name=>page.locator('.ch-pick:visible').filter({hasText:name});
  const variants=name=>page.locator('.ch-specific button:visible').filter({hasText:name});
  for(const [width,height] of [[320,640],[390,844]]){
   await page.setViewportSize({width,height});
   const v=samples.recipient(width);
   const summaryAt=summary[width]={};
   if(width===320){
    await render(samples.before(width),[1,1,0,0]);
    await render(samples.giver(width),[1,0,0,0]);
   }
   summaryAt.rows=await render(v,[1,1,0,1]);
   await shot('grant'+width);
   await tap('.ch-main');
   for(const kind of [/^Dash/,/^Disengage/,/^Attack/])assert.equal(await pick(kind).count(),1,String(kind));
   await pick(/^Dash/).tap();
   assert.equal(await variants(/^Action/).count(),1);
   assert.equal(await variants(/^Haste action/).count(),1);
   assert.deepEqual(await ids(),[]);
   if(width===320){
    await variants(/^Back to actions/).tap();
    await pick(/^Attack/).tap();
    await variants(/^Haste action/).tap();
    assert.deepEqual(await ids(),[]);
    const id=v.actions.find(o=>/^Attack · .* · Haste action$/.test(o.label)).id;
    const who=v.combat.targets.find(o=>o.id===id).unit;
    await tap('.ct-card.ch-legal[data-unit="'+who+'"]');
    assert.deepEqual(await ids(),[id]);
   }else{
    await variants(/^Haste action/).tap();
    assert.deepEqual(await ids(),[v.actions.find(o=>o.label.startsWith('Dash · Haste action')).id]);
   }
   summaryAt.commands=(await ids()).length;
   await render(samples.normal(width),[0,1,1,1]);
   if(width===320)await shot('attack'+width);
   await render(samples.spent(width),[0,1,1,0]);
   await shot('spent'+width);
   if(width===320){
    // Synthetic transport variant of the same committed, visible counts.
    // An old-board view must match the seat, revision and actual end ID.
    const legacy=structuredClone(v);
    const budget=legacy.combat.economy;
    delete legacy.combat.economy;
    const turn={actor:v.actor,revision:v.revision,end:v.combat.end,economy:budget};
    await render({...legacy,turn},[1,1,0,1]);
    for(const patch of [{actor:'hero'},{revision:v.revision-1},{end:'unrelated'}])
     await render({...legacy,turn:{...turn,...patch}},[]);
    summaryAt.turn={accepted:1,rejected:3};
   }
   if(width===320)delete v.combat.economy;
   else v.combat.economy.granted=-1;
   await render(v,[]);
   await tap('.ch-main');assert.equal(await pick(/^Attack/).count(),1);
   summaryAt.fallback=width===320?'absent':'invalid';
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify(summary));
 }finally{await browser.close()}
}
if(require.main===module)run().catch(e=>{console.error(e.message,e.stack.split('\n').slice(1,6).join('\n'));process.exitCode=1});
