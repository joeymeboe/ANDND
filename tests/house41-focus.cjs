'use strict';
// #41, supplemental offline checks. No Android, live service, player save,
// credentials or provider. Only --capture writes images, in the private review.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {isDeepStrictEqual:equal}=require('node:util'),{chromium}=require('playwright');
const F=require('./overnight-magic-map-fixtures.cjs');
const root=path.join(__dirname,'..'),source=n=>fs.readFileSync(path.join(root,'game',n),'utf8');
const folder=path.join(root,'private/death-house-playthrough/r1/review');
const load=n=>require('../campaign/'+n+'.cjs');
const check=(value,where)=>{if(!value)throw Error(where)};
const styles=['campaign','creator','minimap','magic'].map(k=>source(k+'.css')).join('\n');
const scripts=[require('../game/hero-pack.cjs').script(),...['area','room-travel','room-hero','room-orbit','minimap',
  'magic-materials','magic-directed','magic-area','magic-burst','magic-draw','magic-map-wire','magic-map-render',
  'magic-player'].map(k=>source(k+'.js'))].join('\n;\n');
async function cameras(p,width){
  const v=F.view(),f=v.frame;f.width=width;
  f.portals=[{point:2,at:null,label:'Inspect shelf',choice:'inspect',available:true,steps:[]},
    {point:5,at:null,label:'Closed cabinet',available:false,steps:[]}];
  await p.evaluate(async v=>{
    const f=v.frame,c=document.createElement('canvas');c.width=f.width;c.height=f.height;
    for(const q of f.views)q.image=c.toDataURL();
    const key=f.floor.key,prior={key,width:c.width,yaw:.63,tilt:.70,scale:45,target:[21,9,0]};
    const cameras=new Map([[key,prior]]),host=document.querySelector('#session-room');
    const a=window.audit={sent:[],camera:()=>cameras.get(key)};
    a.mount=async()=>{
      a.room?.dispose();
      a.room=RoomView.mount(host,f,id=>a.sent.push(id),{view:v,cameras});
      if(!await a.room.ready)throw Error('room');
    };
    a.point=i=>{
      const camera=a.camera(),[x,y,z]=f.orbit.points[i],{yaw,tilt,scale,target}=camera;
      const dx=x+f.floor.offset[0]-target[0],dy=y+f.floor.offset[1]-target[1];
      const u=f.width/2+(dx*Math.cos(yaw)+dy*Math.sin(yaw))*scale;
      const w=f.height/2-((dx*Math.sin(yaw)-dy*Math.cos(yaw))*Math.sin(tilt)+(z-target[2])*Math.cos(tilt))*scale;
      const r=a.room.board.getBoundingClientRect();
      return {x:r.x+u/f.width*r.width,y:r.y+w/f.height*r.height,visible:u>=0&&u<c.width&&w>=0&&w<c.height};
    };
    await a.mount();
  },v);
  const point=i=>p.evaluate(i=>audit.point(i),i),camera=()=>p.evaluate(()=>audit.camera());
  const tap=async i=>{const {x,y,visible}=await point(i);check(visible,'point');await p.touchscreen.tap(x,y)};
  check(!(await point(0)).visible,'offscreen');
  const locate=p.locator('.rv-locate');
  await locate.tap();const focus=await camera();
  check(equal(focus.target,[7.5,-2.5,0])&&(await point(0)).visible,'Find me');
  const session=await p.context().newCDPSession(p),{x,y}=await point(0);
  for(const n of [1,2]){
    const start=await camera();
    for(const [type,d] of [['touchStart',0],['touchMove',20],['touchMove',36],['touchEnd',0]]){
      const touchPoints=type==='touchEnd'?[]:Array.from({length:n},(_,i)=>({x:x+(i?-1:1)*(24+d),y:y+d/2,id:i+1}));
      await session.send('Input.dispatchTouchEvent',{type,touchPoints});
    }
    const end=await camera();
    check(n===1?start.yaw!==end.yaw:start.scale!==end.scale&&!equal(start.target,end.target),'gesture '+n);
  }
  await p.locator('.rv-overview').click();
  check(equal((await camera()).target,[9,-1,1]),'floor');
  await locate.click();
  const centered=async()=>{
    const now=await camera();
    return equal(now.target,focus.target)&&['scale','yaw','tilt'].every(k=>Math.abs(now[k]-focus[k])<1e-7);
  };
  check(await centered(),'restore');
  await tap(5);
  check(await p.locator('.rv-action').nth(1).isDisabled()&&await p.evaluate(()=>!audit.sent.length),'unavailable');
  await tap(2);check(equal(await p.evaluate(()=>audit.sent),['inspect']),'object');
  await p.evaluate(()=>audit.mount());
  check(await centered(),'remount');
  await p.locator('.rv-action').first().tap();
  check(equal(await p.evaluate(()=>audit.sent),['inspect','inspect']),'label');
  await p.evaluate(()=>audit.room.dispose());
  console.log('PASS',width,'offscreen, Find me, rotation, zoom, pan, Floor, remount, disabled, object and label');
}
function effects(width,saves){
  const K=load('game-runtime').Characters.house43.creator,mage=K.defaults('wizard');
  Object.assign(mage.picks,{'class-book':['mage-armor','identify','shield','detect-magic','magic-missile','feather-fall'],
    'class-prepared':['mage-armor','shield','detect-magic','magic-missile']});
  const draft=K.party(K.adjust({...K.defaults('bard'),origin:'Elf'}),{...K.adjust({...mage,origin:'Elf'}),name:'Mira'});
  const play='e'.repeat(32),id='a'.repeat(32),wire=load('session-zero44').playReply;
  const journal=load('session-journal40').open(saves),db=load('session-desktop40').openPlaytest(saves);
  const send=q=>JSON.parse(wire(db,id,{play,width,orbit:1,floor:1,magic:1,magicMap:1,...q})).view;
  const state=()=>journal.read(play).snapshot.state.play;
  const cost=({clock,sheets,inspirations,buffs})=>({clock,sheets,inspirations,buffs});
  let v,seq=0;
  const find=(verb,prefix='')=>v.actions.find(a=>a.verb===verb&&a.label.startsWith(prefix));
  function pick(verb,prefix=''){
    const a=find(verb,prefix);check(a,'offer '+verb+' '+prefix);
    const q={op:'choose',choice:a.id,stamp:v.stamp,operation:(++seq).toString(16).padStart(32,'0')};
    v=send(q);return q;
  }
  function exercise(name,price,spell){
    const before=state(),actor=spell?'ally':'hero',target='ally';
    const offer=find('ability',name);check(offer?.label.includes(price)&&v.actor===actor,name+' price');
    pick('ability',name);
    const pending=state().pending;
    check(v.pending&&pending?.key?.target===target&&equal(cost(before),cost(state())),name+' preview');
    const text=v.text;
    pick('cancel');
    check(!v.pending&&equal(cost(before),cost(state()))&&find('ability',name)?.label===offer.label,name+' cancel');
    pick('ability',name);check(v.pending&&v.text===text,name+' repeat');
    const q=pick('confirm'),after=state();
    check(after.clock===before.clock+6&&!v.pending,name+' clock');
    const payment=s=>[s.sheets.hero.resources['bardic-inspiration'],s.sheets.ally.slots[0]];
    const due=payment(before);due[spell?1:0]--;
    check(equal(payment(after),due)&&equal(before.sheets[spell?'hero':'ally'],after.sheets[spell?'hero':'ally']),name+' debit');
    const rows=spell?after.buffs.filter(b=>b.spell==='mage-armor'):after.inspirations;
    check(rows.length===1&&rows[0].caster===actor&&rows[0].target===target,name+' target');
    let rejected=false;try{send(q)}catch{rejected=true}
    check(rejected&&equal(state(),after),name+' replay');
    const eventIds=v.magic?.events?.map(e=>e.id)||[];
    const cue=v.magicMap?.items.find(i=>eventIds.includes(i.id));
    check(cue?.actor===(spell?0:1),name+' map');
    console.log('PASS',width,name,'price, preview, cancel, confirmation, cost, target, stale refusal');
    return {name,id:cue.id,v};
  }
  try{
    v=send({op:'new',draft});
    for(let i=0;i<=4;i++){
      const offer=find('ability','Bardic Inspiration');
      if(i===4||v.frame?.walk?.party?.length===2&&offer)break;
      if(!v.grouped&&find('group','Travel together'))pick('group');
      else pick('go','Go');
      if(v.pending)pick('confirm');
    }
    const grant=exercise('Bardic Inspiration','1 use',false);
    pick('switch');
    return [grant,exercise('Mage Armor','slot 1',true)];
  }finally{journal.close();db.close()}
}
async function render(p,width,effect){
  const result=await p.evaluate(async ({id,v})=>{
    const host=document.querySelector('#session-room'),slot=document.querySelector('#slot');
    const room=RoomView.mount(host,v.frame,()=>{}, {view:v});
    if(!await room.ready)throw Error('host room');
    const original=room.effects,seen=new Set();
    room.effects=draw=>{
      const tap=(pen,frame)=>{for(const key of frame.mapShown||[])seen.add(key);return draw(pen,frame)};
      tap.worldFrames=draw.worldFrames;
      return original(tap);
    };
    slot.innerHTML=MagicPlayer.html(v);
    const player=MagicPlayer.mount(slot,v,{room,fresh:true,still:true});
    window.clearPass=()=>{player?.dispose();room.dispose()};
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    const bounds=room.board.getBoundingClientRect();
    return {shown:seen.has(id),fits:bounds.width>0&&bounds.left>=0&&bounds.right<=innerWidth&&bounds.bottom<=innerHeight};
  },effect);
  check(result.shown&&result.fits,effect.name+' rendering');
  if(process.argv.includes('--capture'))await p.locator('.rv-board').screenshot({path:path.join(folder,
    'effect-'+width+'-'+effect.name.split(' ')[0]+'.png')});
  await p.evaluate(()=>window.clearPass());
  console.log('PASS',width,effect.name,'registered map pass and visible board bounds');
}
(async()=>{
  process.umask(0o077);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'house41-focus-'));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
      args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
    for(const width of [320,390]){
      const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width,height:width===320?568:844}});
      const errors=[];p.on('pageerror',()=>errors.push(1));p.setDefaultTimeout(3500);
      await p.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+
        styles+'</style><main id="areaRoot"><div class="ar-page"><div class="ar-inner"><div id="session-room"></div>'+
        '<div id="slot"></div></div></div></main>');
      await p.addScriptTag({content:scripts});
      await cameras(p,width);
      for(const item of effects(width,path.join(dir,String(width))))await render(p,width,item);
      check(!errors.length,'page error');await p.close();
    }
  }finally{await browser?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error('HOLD',e.name,e.stack.match(/house41-focus.cjs:\d+/g)?.slice(0,4));process.exitCode=1});
