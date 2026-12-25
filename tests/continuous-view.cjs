'use strict';
// Disposable current observers on the measured connectors. No player data.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright'),{assemble}=require('../game/build.cjs');
const T=require('../campaign/dm-house-crossings43.cjs'),F=require('../campaign/connected-floors.cjs');
function connectors(){
  const {geo:g}=require('../campaign/combat-space.cjs').read();
  const space=require('../campaign/continuous-space.cjs').index(g);
  const play='7'.repeat(32),actor='hero';
  let count=0;
  for(const [token,e] of Object.entries(g.endpoints)){
    if(!space.edge(token)?.vertical||!e.at||!e.landing)continue;
    const {at,landing,origin:place,route}=e,floor=g.places[place].floor;
    const o={play,actor,place,floor,position:at,cells:[at],known:[token],exits:[{token,id:'go'}]};
    const s={play,actor,members:{hero:{...o,status:'alive',discoveries:[route]},
      ally:{status:'alive',position:landing}},doors:{[route]:{open:true}}};
    const live=new Set(['0,0']),before=structuredClone(s);
    const f=F.levels(o,g,undefined,s,live);
    f.key=createHash('sha256').update(JSON.stringify([play,actor,floor,at])).digest('hex').slice(0,24);
    assert.deepEqual(f.crossings,[{id:'go',near:[.5,.5,0],far:space.point(landing,at)}]);
    assert.equal(f.levels.length,1);
    assert(f.levels[0].preview&&f.levels[0].cells.length===1&&f.joins.length===1);
    assert.deepEqual(F.companionPoint(s,f),f.crossings[0].far);
    assert.deepEqual(s,before);
    assert(!F.levels({...o,known:[]},g,undefined,s,live).levels);
    assert(!F.levels(o,g,undefined,s,new Set()).levels);
    s.members.ally.hiddenFrom=[actor];assert.equal(F.companionPoint(s,f),undefined);
    if(e.mode==='hatch'){
      s.doors[route].open=false;
      assert(!F.levels(o,g,undefined,s,live).levels);
    }
    count++;
  }
  assert.equal(count,12);
}
async function phone(width){
  const check=(v,label)=>{if(!v)throw Error(label)};
  const root=document.querySelector('#areaRoot');
  root.innerHTML='<div class="ar-page"><div class="ar-inner"><main id="session-room"></main></div></div>';
  const host=root.querySelector('main');
  const cameras=new Map(),orders=[],hud={blocked:()=>false,dismiss:()=>false};
  let rv,receipt,target;
  const point=[.5,.5,0];
  async function mount(up,handoff=null,enabled=true,still=true,remembered=false){
    const id=up?'up':'down',key=(up?'a':'b').repeat(24),z=up?2.5:-2.5;
    const far=[.5,.5,z],world=[80,80,up?6:8.5];
    const floor={v:1,key,world,offset:[0,0],cells:[],walls:[],
      levels:[{v:1,key:'f'.repeat(24),preview:true,cells:[[0,0]],walls:[],offset:[0,0,z]}],
      joins:[{kind:'stairs',from:up?point:far,to:up?far:point}],
      passages:enabled?[{id,path:[[0,0,z]]}]:[],crossings:[{id,near:point,far}]};
    if(remembered){
      floor.levels[0].preview=false;
      floor.crossings=[];
      floor.waypoints=[{deck:floor.levels[0].key,via:id,room:'e'.repeat(16),path:[[0,0,z]],cell:[0,0]}];
    }
    const frame={width,height:276,actors:[0],vector:1,floor,
      orbit:{v:1,points:[point],xyz:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],
        tri:[[0,1,2,0,-1],[0,2,3,0,-1]],rgb:[[111,64,53]],cuts:[],lights:[]},
      portals:enabled?[{label:id,choice:id,available:true,point:0,at:0}]:[],
      walk:{v:1,key:'c'.repeat(16),party:[{point:0,slot:'hero'}],routes:[]}};
    const view={actor:'hero',place:id,frame,actions:enabled?[{id,verb:'go',label:id}]:[]};
    let settle;
    receipt=new Promise(resolve=>settle=resolve);
    rv=RoomView.mount(host,frame,()=>{throw Error('unexpected direct choice')},
      {hud,view,cameras,handoff,hints:false,still,settled:settle,
       submitRoute(route){
         orders.push(route.choice);target=route.target;
         let finish;
         const reply=new Promise(resolve=>finish=resolve);
         return {reply,reach(n,end){if(end)finish({count:n})}};
       }});
    check(await rv.ready,'mount');rv.board.setPointerCapture=()=>{};
    return cameras.get(key);
  }
  async function finish(){
    const travel=rv.sample().travel;
    check(travel?.points.length>2&&travel.landings.length===2,'one measured flight');
    const result=await receipt;
    check(result?.count===1&&travel.distance===travel.total,'full distance before receipt');
    return rv.handoff();
  }
  function pixel(camera,z){
    const h=rv.board.height;
    return [rv.board.width/2,h/2-(z*1.55-camera.target[2])*Math.cos(camera.tilt)*camera.scale];
  }
  function tap([x,y],drag=false){
    const c=rv.board,b=c.getBoundingClientRect();
    check(x>0&&x<c.width&&y>0&&y<c.height,'in viewport');
    for(const name of drag?['down','move','up']:['down','up']){
      c.dispatchEvent(new PointerEvent('pointer'+name,{pointerId:1,button:0,isPrimary:true,
        clientX:b.x+x*b.width/c.width+(drag&&name!=='down'?18:0),clientY:b.y+y*b.height/c.height}));
    }
  }
  await mount(true);
  if(rv.cameraMode==='sticky')rv.cycleCamera();
  const before=cameras.get('a'.repeat(24)),canvas=rv.board,far=pixel(before,2.5);
  tap(far);tap(far);
  check(orders.join()==='up'&&target?.passage,'far tap and duplicate guard');
  const after=await mount(false,await finish());
  check(rv.board===canvas&&['scale','yaw','tilt'].every(k=>after[k]===before[k]),'lens');
  check(Math.abs(pixel(after,0)[1]-far[1])<1,'landing drift');
  tap(pixel(after,0));
  check(orders.join()==='up,down','return');
  const again=await mount(true,await finish());
  tap(pixel(again,0),true);
  check(orders.length===2,'drag');
  rv.setTopDown(true);tap([canvas.width/2,canvas.height/2]);
  check(orders.join()==='up,down,up','overhead');
  await finish();
  const closed=await mount(true,null,false);
  tap(pixel(closed,0));check(orders.length===3,'disabled');
  await mount(true,null,true,false);
  rv.setTopDown(false);
  rv.cycleCamera();
  check(cameras.get('a'.repeat(24)).follow,'follow enabled');
  check(rv.travelToChoice('up'),'up intent');
  const tracked=await mount(false,await finish());
  check(tracked.follow&&Math.abs(tracked.target[2]-.68)<.2,'continuous follow reaches landing');
  const lens=tracked.scale;
  check(rv.travelToChoice('down'),'down intent');
  const reduced=await mount(true,await finish(),true,true);
  check(reduced.follow&&reduced.scale===lens&&Math.abs(reduced.target[2]-.68)<.001,'reduced motion');
  rv.cycleCamera();rv.cycleCamera();
  rv.dispose();
  cameras.clear();target=null;
  const known=await mount(true,null,true,false,true);
  const dest=pixel(known,2.5);
  tap(dest,true);
  check(!target,'drag cannot commit a waypoint');
  tap(dest);
  check(target?.deck==='f'.repeat(24)&&target.room==='e'.repeat(16)&&target.cell.join()==='0,0','remembered deck tap');
  rv.dispose();
}
async function verify(extra){
  connectors();
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
  try{
    const page=await browser.newPage({offline:true,isMobile:true,hasTouch:true});
    await page.route('https://example.test/',r=>r.fulfill({contentType:'text/html',body:assemble()}));
    await page.goto('https://example.test/');
    for(const width of [320,390]){
      await page.setViewportSize({width,height:760});
      await page.evaluate(phone,width);
      if(extra)await extra(page,width);
    }
    console.log('Continuous view passed: 12 directions, 320 and 390, near/far, camera, drag, disabled, overhead');
  }finally{await browser.close()}
}
module.exports=verify;
if(require.main===module)verify().catch(e=>{console.error(e);process.exitCode=1});
