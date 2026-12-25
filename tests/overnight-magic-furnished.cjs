'use strict';
// N16H. Real disposable desktop commands and in-memory assembled phone page.
// No HTTP listener or browser captures. Only redacted aggregates leave the run.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{createRequire}=require('node:module');
const {compileFunction}=require('node:vm'),{createHash}=require('node:crypto');
const {isDeepStrictEqual:eq}=require('node:util'),{chromium}=require('playwright');
const House=require('../campaign/dm-house43.cjs'),World=require('../campaign/room-house43.cjs');
const desktop=require('../campaign/session-desktop40.cjs'),wire=require('../campaign/session-zero44.cjs').playReply;
const read=require('../game/magic-map-wire.js').read;
const hash=s=>createHash('sha256').update(s).digest('hex');
const check=b=>{if(!b)throw Error('Held')};
const caps={orbit:1,floor:1,magic:1,magicMap:1,magicBattle:1,routine:1};
let stage='assembly';
function open(folder){
  const dm=House.open();
  return desktop.open(folder,dm,World.open(dm));
}
function fork(dir,name,seed){
  const folder=path.join(dir,name);
  fs.mkdirSync(folder,{mode:0o700});
  fs.copyFileSync(path.join(seed.base,'sessions.sqlite3'),path.join(folder,'sessions.sqlite3'));
  return folder;
}
function journey(dir){
  // Reuse only N16G's setup through closing the earned fork. Its proposal
  // loader and test runner are excluded. No production module is replaced.
  const file=require.resolve('./overnight-magic-encounter-journey.cjs'),s=fs.readFileSync(file,'utf8');
  check(hash(s)==='fa379cd9f5efd349f4113f83c8f54f926fbf7d9f79e0837a602c86943bb4c4e5');
  const prefix=s.slice(s.indexOf('function run(){'),s.indexOf('  // Fork only the closed disposable history'));
  return compileFunction("'use strict'; let stage,session;"+prefix+
    'return {base,play,clear:clear.id,blocked:blocked.id,decisions:s.revision};}try{return run()}finally{session?.close()}',
    ['require','dir','fs','path','eq','check'],{filename:file})(createRequire(file),dir,fs,path,eq,check);
}
function ward(dir){
  const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
  const d=K.adjust({...K.defaults('wizard'),origin:'Elf'});
  for(const list of ['class-book','class-prepared'])d.picks[list][0]='mage-armor';
  const draft=K.party(K.adjust(d),{...K.defaults('wizard'),name:'Pip'});
  const play='c'.repeat(32),base=path.join(dir,'ward'),db=open(base);
  const send=q=>JSON.parse(wire(db,'e'.repeat(32),{...caps,width:320,play,...q})).view;
  try{
    let v=send({op:'new',draft}),serial=0;
    const choose=a=>{
      v=send({op:'choose',choice:a.id,stamp:v.stamp,operation:(++serial).toString(16).padStart(32,'0')});
      if(v.pending)choose(v.actions.find(c=>c.verb==='confirm'));
    };
    for(let i=0;i<3&&!v.frame?.walk;i++)choose(v.actions.filter(a=>a.verb==='go').at(i===2?-1:0));
    check(v.frame?.walk&&v.frame.orbit&&v.frame.floor);
    return {base,play,ward:v.actions.find(a=>a.label.startsWith('Mage Armor')&&!a.label.includes('Pip')).id};
  }finally{db.close()}
}
// Browser-side passive counters. Compare actual depth-tested vertices, not
// just the presence of an overlay or a successful transport negotiation.
function observe(play){
  if(location.protocol!=='file:')return;
  localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
  window.localAndroid=true;
  const a=window.audit={replies:0,draws:0,turns:0,samples:[],frames:0};
  window.ZeroLink={ready:()=>true,cancel(){},send(id,json){
    fixture(JSON.parse(json)).then(r=>{
      window.andndZeroReply(id,JSON.stringify({id,...r}));
      a.replies++;
    });return true;
  }};
  const proto=WebGLRenderingContext.prototype;
  const {drawArrays,bufferData,getUniformLocation,uniform3fv}=proto;
  const uniforms=new WeakMap(),vertices=new WeakMap();
  let right;
  proto.getUniformLocation=function(program,name){
    const u=getUniformLocation.call(this,program,name);
    if(u)uniforms.set(u,name);
    return u;
  };
  proto.uniform3fv=function(u,v){
    if(uniforms.get(u)==='uRight'){
      const next=v.join();
      if(right&&right!==next)a.turns++;
      right=next;
    }
    return uniform3fv.apply(this,arguments);
  };
  proto.bufferData=function(target,data,usage){
    if(usage===this.STREAM_DRAW&&target===this.ARRAY_BUFFER&&data?.length===20)vertices.set(this,data);
    return bufferData.apply(this,arguments);
  };
  proto.drawArrays=function(mode,first,count){
    if(mode===this.TRIANGLE_FAN&&this.isEnabled(this.DEPTH_TEST)&&this.depthFunc&&
       this.getParameter(this.DEPTH_FUNC)===this.LEQUAL&&!this.getParameter(this.DEPTH_WRITEMASK)){
      a.draws++;
      const v=vertices.get(this);
      if(v&&count===4){
        const mean=(...indexes)=>[0,1,2].map(k=>indexes.reduce((s,i)=>s+v[5*i+k],0)/indexes.length);
        a.samples.push({ends:[mean(0,3),mean(1,2)],center:mean(0,1,2,3),turns:a.turns});
      }
    }
    return drawArrays.apply(this,arguments);
  };
  const tick=()=>{a.frames++;requestAnimationFrame(tick)};
  requestAnimationFrame(tick);
}
const near=(a,b)=>a.every((n,i)=>Math.abs(n-b[i])<0.0001);
const point=v=>v.frame.orbit.points[v.frame.walk.party[0].point].map((x,i)=>i===2?x+.48:x);
const ordinary=v=>[v.stamp,v.actor,v.actions,v.sheet,v.pending,v.encounter];
async function exercise(browser,dir,width,kind,seed){
  const task=kind+' '+width;
  stage=task+' open';
  const folder=fork(dir,kind+width,seed),play=seed.play;
  const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:width===320?568:844}});
  p.setDefaultTimeout(8000);
  let db=open(folder),v,errors=0,refused=0;
  const ops=[],choices=[],result={width,kind};
  p.on('pageerror',()=>errors++);
  const legacy=()=>JSON.parse(wire(db,'e'.repeat(32),{play,width,op:'resume',routine:1})).view;
  async function send(locator){
    const count=await p.evaluate(()=>audit.replies);
    await locator.tap();
    await p.waitForFunction(n=>audit.replies>n,count);
    await p.locator('#session-action-0').waitFor({state:'attached'});
    check(!errors&&!refused);
  }
  async function resume(){
    await p.goto(pathToFileURL(path.join(dir,'app.html')).href);
    await p.waitForFunction(()=>DMConnect.linked());
    await send(p.locator('#session-resume-0'));
  }
  async function action(id){
    const i=v.actions.findIndex(c=>c.id===id);
    check(i>=0);
    const button=p.locator('#session-action-'+i);
    if(await button.evaluate(b=>!!b.closest('details:not([open])')))await p.locator('.cp-powers summary').tap();
    await send(button);
    check(choices.at(-1)===id);
  }
  async function rotate(){
    const before=ops.length,board=p.locator('#session-room .rv-board');
    await board.scrollIntoViewIfNeeded();
    const box=await board.boundingBox(),x=box.x+box.width*.38,y=box.y+box.height*.46;
    const n=await p.evaluate(()=>audit.turns);
    await p.mouse.move(x,y);await p.mouse.down();
    await p.mouse.move(x+62,y+12,{steps:3});await p.mouse.up();
    await p.waitForFunction(n=>audit.turns>n,n);
    check(ops.length===before);
    return n;
  }
  const mounted=()=>p.waitForFunction(()=>audit.draws&&document.querySelector('.magic-on-map:not([hidden])'));
  try{
    await p.exposeFunction('fixture',q=>{
      if(q.op==='hello')return {status:'ready',...caps};
      try{
        check(q.play===play&&q.width===width&&q.magicBattle===1&&q.magicMap===1);
        ops.push(q.op);if(q.op==='choose')choices.push(q.choice);
        const r=JSON.parse(wire(db,'d'.repeat(32),q));
        v=r.view;
        return {status:r.status,view:v};
      }catch{refused++;return {status:'unavailable'}}
    });
    await p.addInitScript(observe,play);
    stage=task+' start';await resume();
    const start=v;
    stage=task+' offer';await action(seed[kind]);
    check(v.pending&&!v.magic?.events?.length&&!v.magicMap&&eq(v.sheet.slots,start.sheet.slots));
    stage=task+' confirm';await action(v.actions.find(c=>c.verb==='confirm').id);
    check(!v.pending&&v.stamp!==start.stamp&&v.magic?.events.length===1);
    check(eq(ops,['resume','choose','choose']));
    if(kind==='ward'){
      stage=task+' active';
      const slots=[...start.sheet.slots];slots[0]--;
      const ids=v.magic.active.map(c=>c.id);
      const attached=()=>ids.length===1&&eq(ids,v.magic.active.map(c=>c.id))&&
        read(v)?.items.some(c=>c.id===ids[0]&&c.actor===0)&&eq(slots,v.sheet.slots);
      check(attached());await mounted();
      const from=point(v);
      stage=task+' rotate';
      const n=await rotate();
      check(await p.evaluate(n=>audit.samples.some(s=>s.turns>n),n));
      stage=task+' motion';
      const old=await p.locator('#session-room .rv-board').elementHandle();
      await p.evaluate(()=>{audit.samples=[]});
      await action(v.actions.find(c=>c.verb==='step').id);
      await old.waitForElementState('hidden');await mounted();
      check(attached()&&!v.magic.events.length&&choices.length===3&&!v.encounter);
      const to=point(v);
      check(!near(from,to));
      const centers=await p.evaluate(()=>audit.samples.map(s=>s.center));
      check(near(centers.at(-1),to));
      const axis=to.findIndex((x,i)=>Math.abs(x-from[i])>.01);
      const moving=centers.filter(c=>{
        const t=(c[axis]-from[axis])/(to[axis]-from[axis]);
        return t>.001&&t<.999&&near(c,from.map((x,i)=>x+(to[i]-x)*t));
      });
      check(moving.length>0);
      Object.assign(result,{slotDebit:1,steps:1,movingFrames:moving.length,rotated:true});
    }else{
      check(v.encounter&&v.magic.events[0].phase==='hit'&&v.magic.events[0].material==='fire'&&
        eq(start.sheet.slots,v.sheet.slots));
      if(kind==='clear'){
        stage=task+' ray';
        check(v.frame.battle&&!v.frame.walk&&!v.frame.portals.length&&eq(read(v).items[0].legs,[[0,1]]));
        await mounted();
        stage=task+' rotate';
        const n=await rotate(),samples=await p.evaluate(()=>audit.samples);
        check(samples.length>1&&samples.some(s=>s.turns>n)&&samples.every(s=>
          s.ends.every((e,i)=>near(e,v.frame.orbit.points[i]))));
        Object.assign(result,{legs:1,rotated:true,depthDraws:samples.length});
      }else{
        stage=task+' compact';
        check(!v.frame&&!v.magicMap);
        await p.locator('.magic-strip:not(.magic-on-map) canvas').waitFor();
        check(await p.evaluate(()=>!audit.draws&&!document.querySelector('.rv-board')&&
          /Hit/.test(document.querySelector('.magic-strip strong').textContent)));
        Object.assign(result,{legs:0,compact:true});
      }
    }
    stage=task+' parity';
    const done=v,fallback=legacy();
    check(!fallback.magicMap&&!fallback.magic&&eq(ordinary(done),ordinary(fallback)));
    check(!errors&&!refused&&choices.length===(kind==='ward'?3:2));
    stage=task+' cold';
    await p.goto('about:blank');db.close();db=open(folder);await resume();
    check(eq(ordinary(done),ordinary(v))&&!v.magic?.events.length);
    if(kind==='ward'){
      check(eq(v.magic.active,done.magic.active)&&eq(read(v),read(done))&&near(point(v),point(done)));
      await mounted();
      check(near(await p.evaluate(()=>audit.samples.at(-1).center),point(done)));
    }else check(!v.magicMap&&!v.frame&&await p.locator('.magic-strip:not([hidden])').count()===0);
    check(!errors&&!refused&&eq(ops,['resume','choose','choose',...(kind==='ward'?['choose']:[]),'resume']));
    console.log(JSON.stringify({...result,legacyParity:true,cold:true,extraChoices:0,repeatedImpacts:0}));
  }finally{await p.close();db.close()}
}
async function run(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-furnished-'));
  let browser;
  try{
    const html=require('../game/build.cjs').assemble();
    fs.writeFileSync(path.join(dir,'app.html'),html);
    stage='browser';
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
      args:['--disable-background-networking','--enable-unsafe-swiftshader']});
    console.log(JSON.stringify({client:hash(html),browser:browser.version()}));
    if(!process.argv[2]||process.argv[2]==='join'){
      stage='public comparison';
      for(const width of [320,390])if(!process.argv[3]||Number(process.argv[3])===width)
        await require('./overnight-magic-furnished-join.cjs')(browser,pathToFileURL(path.join(dir,'app.html')).href,width);
    }
    let pathSeed;
    for(const kind of ['ward','clear','blocked']){
      if(process.argv[2]&&!process.argv[2].split(',').includes(kind))continue;
      stage=kind+' setup';
      const seed=kind==='ward'?ward(dir):(pathSeed??=journey(dir));
      if(seed.decisions&&kind==='clear')console.log(JSON.stringify({prefix:seed.decisions}));
      for(const width of [320,390])if(!process.argv[3]||Number(process.argv[3])===width)
        await exercise(browser,dir,width,kind,seed);
    }
  }finally{try{await browser?.close()}finally{fs.rmSync(dir,{recursive:true,force:true})}}
}
run().catch(e=>{
  if(stage==='public comparison')console.error(e.message.split("\n")[0].slice(0,100));
  const lines=[...String(e.stack).matchAll(/overnight-magic-furnished\.cjs:(\d+):/g)].map(m=>m[1]);
  console.error('Held',stage,lines,e.name);process.exitCode=1;
});
