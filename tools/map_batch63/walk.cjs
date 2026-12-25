'use strict';
// Offline walk-throughs of the staged graph, never a writer to the game.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base=path.resolve('campaign/mapmaking'),{preview}=require(base+'/atlas63/preview.cjs');
const C=require(base+'/autonomous63/cache.cjs');
const report=require(path.resolve('tools/autonomous63_report.cjs'));
function pilot({floors,entry,actions,occupants,edges,locks,tour}){
  const $=id=>document.getElementById(id);
  const canvas=$('board'),ctx=canvas.getContext('2d');
  const w=canvas.width,h=canvas.height;
  const byCell=new Map(),cells=new Map(),occupied=new Set(occupants.map(o=>String(o.at)));
  for(const e of edges){
    cells.set(String(e.at),e.at);cells.set(String(e.landing),e.landing);
    if(!byCell.has(String(e.at)))byCell.set(String(e.at),[]);
    byCell.get(String(e.at)).push(e);
  }
  let at=entry,layer,room,drag,queue=[],used=new Set(),steps=0,open=new Set(),timer;
  const eq=(a,b)=>String(a)===String(b), point=a=>[.5-a[2],.5+a[1],.035];
  const project=a=>room.project(point(a));
  const label=id=>id.replace(/^l\d+-/,'').replaceAll('-',' ');
  function report(s){$('message').textContent=s}
  function moveTo(next){
    at=next;
    if(layer!==at[0]){
      room?.dispose();layer=at[0];
      const floor=floors.find(f=>f.layer===layer);
      room=RoomOrbit.create(floor.o,w,h);
      room.setTopDown(true);
      $('camera').textContent='3D view';
    }
  }
  function available(a){return !used.has(a.id)&&(!a.rule.revealAfter||used.has(a.rule.revealAfter))&&(!a.rule.requires||used.has(a.rule.requires))}
  function dot(a,s,color,r){
    const [x,y]=project(a);
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fillStyle=color;ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#0a1c27';ctx.stroke();
    if(s){ctx.fillStyle='#0a1c27';ctx.font='bold 15px system-ui';ctx.textAlign='center';ctx.fillText(s,x,y+5)}
  }
  function act(a){
    if(!available(a)||!eq(at,a.at))return;
    used.add(a.id);report('Inspected · '+label(a.id));draw();
  }
  function unlock(e){
    const key=locks[e.gate];
    if(!used.has(key)){report('Locked · Inspect '+label(key)+' first.');return false}
    open.add(e.gate);report('Opened · '+label(e.gate));return true;
  }
  function draw(){
    room.draw(ctx);
    for(const o of occupants)if(o.at[0]===layer)dot(o.at,'','#ef968c',11);
    for(const e of edges)if(e.at[0]===layer&&e.landing[0]!==layer)dot(e.at,'↕','#cfb3f9',14);
    for(const a of actions)if(a.at[0]===layer&&available(a))dot(a.at,'!','#74ebd2',12);
    dot(at,'','#ffd070',16);
    $('readout').textContent='Level '+layer+' · '+steps+' steps'+(actions.length?' · '+used.size+'/'+actions.length+' inspections':'');
    const tools=$('context');tools.replaceChildren();
    const button=(name,fn)=>{const b=document.createElement('button');b.textContent=name;b.onclick=fn;tools.append(b)};
    if(queue.length){button('Stop',()=>{clearTimeout(timer);queue=[];draw()});return}
    for(const a of actions)if(eq(at,a.at)&&available(a))button('Inspect · '+label(a.id),()=>act(a));
    for(const e of byCell.get(String(at))??[]){
      if(e.landing[0]!==at[0])button('Stairs to level '+e.landing[0],()=>walk(e.landing));
      if(locks[e.gate]&&!open.has(e.gate))button('Open · '+label(e.gate),()=>{unlock(e);draw()});
    }
  }
  function valid(e){return !occupied.has(String(e.landing))&&(!locks[e.gate]||open.has(e.gate))}
  function tick(){
    let cmd=queue.shift();
    if(!cmd){draw();return}
    if(cmd.type==='act')act(actions.find(a=>a.id===cmd.id));
    else if(cmd.type==='gate'){
      const e=byCell.get(String(at)).find(e=>e.gate===cmd.id);
      if(!e||!unlock(e))queue=[];
    }else{
      const e=byCell.get(String(at)).find(e=>eq(e.landing,cmd.at)&&valid(e));
      if(e){moveTo(e.landing);steps++}else{queue=[];report('Blocked passage')}
    }
    draw();
    if(queue.length)timer=setTimeout(tick,115);
  }
  function walk(to){
    if(queue.length)return;
    const next=p=>(byCell.get(String(p))??[]).filter(valid).map(e=>({at:e.landing,cost:e.costFeet}));
    const route=RouteTree.search(at,next,{goal:p=>eq(p,to)}).route(to);
    if(!route){report('No open route · Check occupied tiles and locks.');return}
    report('Tap a floor tile to walk.');queue=route;tick();
  }
  function reset(){
    clearTimeout(timer);queue=[];steps=0;used.clear();open.clear();
    layer=null;moveTo(entry);report('Tap a floor tile to walk.');draw();
  }
  $('start').onclick=reset;
  $('tour').onclick=()=>{reset();queue=tour.slice();tick()};
  $('camera').onclick=()=>{
    room.setTopDown(!room.topDown());
    $('camera').textContent=room.topDown()?'3D view':'Top down';draw();
  };
  $('center').onclick=()=>{room.recenter();draw()};
  for(const [name,factor] of [['plus',1.35],['minus',1/1.35]])$(name).onclick=()=>{room.zoom(factor);draw()};
  const coords=e=>{const b=canvas.getBoundingClientRect();return [(e.clientX-b.left)*w/b.width,(e.clientY-b.top)*h/b.height]};
  canvas.onpointerdown=e=>{drag={start:coords(e),p:coords(e),moved:false};canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{
    if(!drag)return;
    const p=coords(e),dx=p[0]-drag.p[0],dy=p[1]-drag.p[1];
    if(!drag.moved&&Math.hypot(p[0]-drag.start[0],p[1]-drag.start[1])<7)return;
    drag.moved=true;drag.p=p;
    if(room.topDown()||e.shiftKey)room.pan(dx,dy);else room.rotate(dx,dy);draw();
  };
  canvas.onpointercancel=()=>drag=null;
  canvas.onpointerup=e=>{
    const tap=drag&&!drag.moved;drag=null;if(!tap)return;
    const [x,y]=coords(e);
    const origin=room.project([0,0,.035]),a=room.project([1,0,.035]),b=room.project([0,1,.035]);
    const u=x-origin[0],v=y-origin[1],ax=a[0]-origin[0],ay=a[1]-origin[1],bx=b[0]-origin[0],by=b[1]-origin[1];
    const det=ax*by-ay*bx;
    const to=[layer,Math.floor((ax*v-ay*u)/det),-Math.floor((u*by-v*bx)/det)];
    if(cells.has(String(to)))walk(to);else report('Tap inside the mapped floor.');
  };
  canvas.onwheel=e=>{e.preventDefault();room.zoom(Math.exp(Math.max(-1,Math.min(1,-e.deltaY*.0015))),...coords(e));draw()};
  reset();
}
const {read}=C;
module.exports=function build(file,root,title){
  const dir=path.dirname(file);
  const batch=read(file),r=batch.results[0];
  const measured=report(file);
  if(!r.staged)return {measured};
  const id=r.id;
  const geo=read(path.join(dir,id,r.runId,'candidate.json'));
  assert.equal(C.hash(geo),r.candidate);
  const event=name=>read(path.join(dir,id,'cache',r.events.find(e=>e.name===name).pin+'.json')).data;
  const j=event('play'),ev=event('check');
  assert(ev.verified&&j.head===r.stage.replayed[0]);
  const {entry,occupants,actions,edges,locks}=geo;
  assert(actions.every(a=>a.verb==='inspect'&&a.at&&!a.prop)&&!geo.placements.length);
  const html=preview(geo,[entry]).html;
  const {floors}=JSON.parse(html.slice(html.lastIndexOf(')({"floors":')+2,html.lastIndexOf(');</script>')));
  const tour=j.trace.flatMap(t=>t.command.type==='move'?t.path.map(at=>({at})):t.command.type==='end'?[]:[t.command]);
  const code=fs.readFileSync('game/room-orbit.js','utf8')+'\n'+fs.readFileSync('game/tactics-map.js','utf8').split('\n})();')[0]+'\n})();\n';
  const data=JSON.stringify({floors,entry,occupants,actions,edges,locks,tour}).replaceAll('<','\\u003c');
  const out='<!doctype html><html lang=en><meta charset=utf-8><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>'+title+' · ANDND</title><style>*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top,#143842,#071621 62%);min-height:100vh;color:#c5dbdd;font:15px system-ui}main{max-width:1120px;margin:auto;padding:18px}header,nav,footer,#context{display:flex;gap:8px;align-items:center;flex-wrap:wrap}header{justify-content:space-between}small{color:#7bdac4;letter-spacing:.15em;font-size:11px}h1{color:#ffe8b7;font:32px Georgia;margin:6px 0 12px}button{font:600 14px system-ui;border-radius:10px;border:1px solid #416170;min-height:43px;padding:6px 14px;background:#112c3c;color:#a2efdf;cursor:pointer}button:hover{background:#275461}#tour,#context button{background:#ffd38b;color:#201914}canvas{display:block;width:100%;margin:10px 0;touch-action:none;border:1px solid #3c5863;border-radius:16px;background:#081921}#readout{color:#fcd88e;margin-right:auto}#context{min-height:50px}p{margin:5px 0;color:#a6c1c9;font-size:13px}#message{font-size:15px;color:#e2eeef}</style>'+
    '<main><header><div><small>ANDND &nbsp; / &nbsp; WALK TEST</small><h1>'+title+'</h1></div><nav><button id=tour>Replay test walk</button><button id=start>Restart</button></nav></header>'+
    '<canvas width=1140 height=820 id=board></canvas><footer><span id=readout></span><button id=camera>3D view</button><button id=center>Fit</button><button id=minus aria-label="Zoom out">−</button><button id=plus aria-label="Zoom in">+</button></footer>'+
    '<div id=context></div><p id=message></p><p>Gold marks your position. Mint marks inspections, coral marks occupants and violet marks stairs. Drag to pan in plan view or orbit in 3D.</p><p>Offline navigation prototype · Assumed scale and entry · No live campaign, combat or rewards</p></main><script>'+code+';('+pilot.toString()+')('+data+');</script></html>';
  fs.writeFileSync(path.join(root,id+'.html'),out);
  return {measured,id,edges:edges.length,actors:occupants.length,landmarks:actions.length,steps:j.steps.length,
    levels:floors.length,reloads:j.recovery.length,doors:Object.values(geo.endpoints).filter(e=>e.mode==='door').length/2,
    stairPairs:Object.values(geo.endpoints).filter(e=>e.mode==='stair').length/2,
    head:r.stage.heads[0],replayed:r.stage.replayed[0]===r.stage.replayed[1],browser:C.disk(path.join(root,id+'.html'))};
}
