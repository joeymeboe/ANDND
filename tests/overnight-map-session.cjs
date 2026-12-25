'use strict';
// Exercise the released user interface through the ordinary local serializer
// with an empty directory. No phone, provider, enrollment or player records.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const root=process.env.SNAPSHOT?path.resolve(process.env.SNAPSHOT):path.resolve(__dirname,'..');
const load=n=>require(path.join(root,'campaign',n+'.cjs'));
const K=load('game-runtime').Characters.house43.creator;
const d=K.adjust({...K.defaults('wizard'),origin:'Elf'});
for(const list of ['class-book','class-prepared'])d.picks[list][0]='mage-armor';
const draft=K.party(K.adjust(d),{...K.defaults('wizard'),name:'Pip'});
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-view-'));
const html=path.join(dir,'app.html'),play='c'.repeat(32),id='d'.repeat(32);
const open=()=>load('session-desktop40').openPlaytest(path.join(dir,'saves'));
let db=open();
const wire=load('session-zero44').playReply,reader=require('../game/magic-map-wire.js');
let v,serial=0;
const prefs={orbit:1,floor:1,magic:1,magicMap:1};
const send=q=>JSON.parse(wire(db,id,{play,width:320,...prefs,...q})).view;
function choose(a){
  assert(a,'missing choice');
  v=send({op:'choose',stamp:v.stamp,choice:a.id,operation:(++serial).toString(16).padStart(32,'0')});
  if(v.pending)choose(v.actions.find(a=>a.verb==='confirm'));
}
function setup(){
  v=send({op:'new',draft});
  for(let i=0;i<2;i++)choose(v.actions.find(a=>a.verb==='go'));
  assert(v.frame?.walk&&v.frame?.orbit&&v.frame.floor);
  const choices=v.actions.filter(a=>a.label.startsWith('Mage Armor'));
  assert(choices.length);
  choose(choices.find(a=>!a.label.includes('Pip')));
  const current=reader.read(v);
  assert(current&&current.items.some(a=>a.actor===0),'missing committed effect');
  const resume=send({op:'resume'}),first=reader.read(resume);
  assert(resume.magic.active.length&&!resume.magic.events.length&&first?.items.length);
  const {magicMap,...rest}=resume;
  assert.deepEqual(rest,send({op:'resume',magicMap:undefined}));
  assert.equal(reader.read({...v,actor:'ally'}),null);
  const old=structuredClone(v);
  old.frame.orbit.points[0][0]+=.1;
  assert.equal(reader.read(old),null);
  console.log('PASS native confirmation, actor anchor, active-only resume, legacy response and invalidation.');
  const active=resume.magic.active.map(a=>a.id);
  function checkCurrent(){
    assert.equal(v.actor,resume.actor);
    assert.deepEqual(v.magic.active.map(a=>a.id),active);
    assert.equal(v.magic.events.length,0);
    assert(reader.read(v)?.items.some(a=>a.actor===0&&active.includes(a.id)));
    const {magic,magicMap,...ordinary}=v;
    assert.deepEqual(ordinary,send({op:'resume',magicMap:undefined,magic:undefined}));
  }
  const point=()=>v.frame.orbit.points[v.frame.walk.party[0].point].join();
  const start=point();
  choose(v.actions.find(a=>a.verb==='step'));
  assert.notEqual(point(),start);
  checkCurrent();
  const after=point();
  choose(v.actions.find(a=>a.verb==='switch'));
  assert.notEqual(v.actor,resume.actor);
  assert(!v.magic?.active.some(a=>active.includes(a.id)));
  assert(!reader.read(v)?.items.some(a=>active.includes(a.id)));
  choose(v.actions.find(a=>a.verb==='switch'));
  checkCurrent();
  assert.equal(point(),after);
  const now=v;
  db.close();
  db=open();
  v=send({op:'resume'});
  checkCurrent();
  assert.deepEqual(v,now);
  // Cross the final second on a separate public clock fixture. Reuse the
  // actual furnished frame so a stale attachment must also be removed.
  const last={actor:v.actor,buffs:[{target:v.actor,spell:'mage-armor',left:1}]};
  const present=()=>load('magic-map').attach({...v,magic:load('magic-session').project(v,last)},prefs,
    load('reply-limits').zeroTier);
  load('dm-house-lifecycle43').elapsed(last,5);
  assert(reader.read(present())?.items.some(a=>active.includes(a.id)));
  load('dm-house-lifecycle43').elapsed(last,1);
  assert.equal(present().magicMap,undefined);
  assert.throws(()=>wire(db,id,{play,width:320,...prefs,op:'choose',stamp:v.stamp,
     operation:'f'.repeat(32),choice:'0'.repeat(64)}),/Invalid area|unavailable/);
  assert.deepEqual(send({op:'resume'}),now);
  console.log('PASS movement, observer switch and return, cold reopen, expiry, rejected choice and ordinary view parity.');
}
async function check(browser,width){
  const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:800}});
  const errs=[];
  p.on('pageerror',e=>errs.push(e.message.slice(0,100)));
  await p.exposeFunction('paired',(i,q)=>{
    if(q.op==='hello'){
      assert.equal(q.magicMap,1);
      return JSON.stringify({id:i,status:'ready',...prefs,stride:1});
    }
    assert.equal(q.play,play);assert.equal(q.magicMap,1);
    return wire(db,i,q);
  });
  await p.addInitScript(play=>{
    localStorage.setItem('andnd.campaign.bookmarks.1',JSON.stringify([play]));
    window.ZeroLink={ready:()=>true,cancel(){},send(i,json){
      paired(i,JSON.parse(json)).then(raw=>window.andndZeroReply(i,raw));
      return true;
    }};
    window.count=0;
    const gl=WebGLRenderingContext.prototype,draw=gl.drawArrays;
    gl.drawArrays=function(mode,...args){
      if(mode===this.TRIANGLE_FAN&&this.isEnabled(this.DEPTH_TEST))window.count++;
      return draw.call(this,mode,...args);
    };
  },play);
  p.setDefaultTimeout(6000);
  try{
    await p.goto(pathToFileURL(html).href);
    await p.locator('#session-resume-0').click();
    await p.waitForFunction(()=>window.count>0&&document.querySelector('.rv-tools:not([hidden])'));
    const n=await p.evaluate(()=>window.count);
    await p.locator('.rv-overview').click();
    await p.waitForFunction(n=>window.count>n,n);
    assert.deepEqual(errs,[]);
    console.log('PASS '+width+'px client negotiated map, depth draw on restore and camera change.');
  }catch(e){console.error(errs);throw e}finally{await p.close()}
}
(async()=>{
 let browser;
 try{
   setup();
   if(!process.argv.includes('--host')){
     fs.writeFileSync(html,process.env.SNAPSHOT?fs.readFileSync(path.join(root,'ANDND-Play.html')):require('../game/build.cjs').assemble());
     browser=await require('playwright').chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
       args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
     for(const width of [320,390])await check(browser,width);
   }
 }finally{await browser?.close();db.close();fs.rmSync(dir,{recursive:true,force:true})}
})();
