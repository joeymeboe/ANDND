'use strict';
// Build the inspection mesh from the compiler's actual cells and edges. Missing
// edges between neighboring squares remain walls even within the same floor.
const fs=require('node:fs');
function mesh(geo,layer,isolated){
  const o={v:1,xyz:[],tri:[],points:[],cuts:[],lights:[],
    rgb:[[71,109,126],[75,115,132],[147,111,82],[112,85,71],[222,189,145],[255,179,74],[162,136,234],[194,101,90]]};
  const v=new Map(),lines=new Map(),links=new Set(),stairs=new Set();
  function index(p){
    if(!v.has(String(p)))v.set(String(p),o.xyz.push(p)-1);
    return v.get(String(p));
  }
  function quad(points,col){
    const [a,b,c,d]=points.map(index);
    o.tri.push([a,b,c,col,-1],[a,c,d,col,-1]);
  }
  function strip(x,y,w,h,z,col){quad([[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]],col)}
  const cells=Object.values(geo.places).filter(p=>p.layer===layer).flatMap(p=>p.cells);
  for(const {at,landing} of geo.edges)if(at[0]===layer){
    if(landing[0]===layer)links.add(at+'/'+landing);
    else stairs.add(String(at));
  }
  const spans=new Map();
  for(const {at} of cells){
    const [,y,w]=at,x=-w;
    if(!spans.has(y))spans.set(y,[]);
    spans.get(y).push(x);
    for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]){
      const b=[layer,y+dy,w-dx];
      if(links.has(at+'/'+b)||links.has(b+'/'+at))continue;
      const id=dx?'x'+(x+(dx>0)):'y'+(y+(dy>0));
      if(!lines.has(id))lines.set(id,new Set());
      lines.get(id).add(dx?y:x);
    }
    if(stairs.has(String(at)))strip(x+.1,y+.1,.8,.8,.02,6);
    if(isolated.has(String(at)))strip(x,y,1,1,.01,7);
  }
  function runs(values,fn){
    const sorted=[...values].sort((a,b)=>a-b);
    for(let i=0,j;i<sorted.length;i=j){
      j=i+1;
      while(sorted[j]===sorted[j-1]+1)j++;
      fn(sorted[i],sorted[j-1]+1);
    }
  }
  for(const [y,xs] of spans)runs(xs,(x,end)=>{
    if(cells.length<2200)for(let t=x;t<end;t++)strip(t,y,1,1,0,(t+y)&1);
    else strip(x,y,end-x,1,0,y&1);
  });
  let walls=0;
  for(const [id,vs] of lines)runs(vs,(a,b)=>{
    const vertical=id[0]==='x',t=Number(id.slice(1));
    const pt=(s,h,z)=>vertical?[t+h,s,z]:[s,t+h,z];
    const r=.075,H=.64;
    for(const side of [-r,r])
      quad([pt(a,side,0),pt(b,side,0),pt(b,side,H),pt(a,side,H)],vertical?2:3);
    quad([pt(a,-r,H),pt(b,-r,H),pt(b,r,H),pt(a,r,H)],4);
    walls+=b-a;
  });
  for(const {at,landing,mode} of Object.values(geo.endpoints)){
    if(mode!=='door'||at[0]!==layer||String(at)>String(landing))continue;
    const x=.5-(at[2]+landing[2])/2,y=.5+(at[1]+landing[1])/2;
    const w=at[1]===landing[1]?.13:.5,h=w===.5?.13:.5;
    strip(x-w,y-h,w*2,h*2,.025,5);
  }
  if(o.xyz.length>12000||o.tri.length>20000||o.xyz.some(p=>p.some(n=>Math.abs(n)>512)))
    throw Error('Draft exceeds a single orbit mesh. Geometry retained.');
  return {layer,o,cells:cells.length,walls};
}
function viewer({floors,path,inspection}){
  const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
  const select=document.querySelector('select'),status=document.querySelector('output');
  const replay=document.querySelector('#walk'),view=document.querySelector('#view');
  let room,floor,frame,step=path.length-1,drag;
  for(const {layer} of floors)select.add(new Option('Layer '+layer,layer));
  function draw(){
    room.draw(ctx);
    ctx.lineJoin='round';ctx.lineCap='round';
    ctx.beginPath();
    let point=null;
    for(let i=0;i<=step;i++){
      const [l,y,w]=path[i];
      if(l!==floor.layer){point=null;continue}
      const p=room.project([.5-w,y+.5,.08]);
      if(!point)ctx.moveTo(...p);else ctx.lineTo(...p);
      point=p;
    }
    ctx.lineWidth=6;ctx.strokeStyle='#09242bba';ctx.stroke();
    ctx.lineWidth=3;ctx.strokeStyle='#74f8cf';ctx.stroke();
    if(point){
      ctx.fillStyle='#ffda86';ctx.beginPath();ctx.arc(...point,7,0,Math.PI*2);ctx.fill();
      ctx.lineWidth=2;ctx.strokeStyle='#152c3a';ctx.stroke();
    }
    status.textContent=(inspection?'Disconnected draft':'Draft')+'  ·  '+floor.cells+' squares  ·  '+step+' / '+(path.length-1)+' steps';
  }
  function load(layer){
    room?.dispose();
    floor=floors.find(f=>f.layer===layer);
    select.value=layer;
    room=RoomOrbit.create(floor.o,canvas.width,canvas.height);
    view.textContent='Plan view';
    draw();
  }
  select.onchange=()=>{cancelAnimationFrame(frame);load(+select.value)};
  document.querySelector('#reset').onclick=()=>{room.recenter();draw()};
  view.onclick=()=>{room.setTopDown(!room.topDown());view.textContent=room.topDown()?'3D view':'Plan view';draw()};
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,e.button===2||e.shiftKey];canvas.setPointerCapture(e.pointerId)};
  canvas.onlostpointercapture=()=>drag=null;
  canvas.onpointermove=e=>{
    if(!drag)return;
    const dx=e.clientX-drag[0],dy=e.clientY-drag[1];
    if(drag[2]||room.topDown())room.pan(dx,dy);else room.rotate(dx,dy);
    drag[0]=e.clientX;drag[1]=e.clientY;draw();
  };
  canvas.onwheel=e=>{e.preventDefault();room.zoom(Math.exp(Math.max(-1,Math.min(1,-e.deltaY*.0015))));draw()};
  replay.disabled=path.length<2;
  replay.onclick=()=>{
    cancelAnimationFrame(frame);
    let prev=-Infinity;step=-1;
    function next(t){
      if(t-prev>65){
        prev=t;step++;
        if(path[step][0]!==floor.layer)load(path[step][0]);else draw();
      }
      if(step<path.length-1)frame=requestAnimationFrame(next);
    }
    frame=requestAnimationFrame(next);
  };
  load(path[0][0]);
  document.documentElement.dataset.ready='yes';
}
function preview(geo,path,inspection=false,unreachable=[]){
  const isolated=new Set(unreachable.map(String));
  const floors=Object.values(geo.floors).sort((a,b)=>a.height-b.height).map(f=>mesh(geo,f.layer,isolated));
  const stats=floors.map(({o,...f})=>({...f,vertices:o.xyz.length,triangles:o.tri.length}));
  const source=fs.readFileSync(require.resolve('../../../game/room-orbit.js'),'utf8');
  const html='<!doctype html><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>ANDND · Map workshop</title><style>body{background:#091822;color:#aecbd2;font:15px system-ui;margin:auto;max-width:1380px;padding:2vw}'+
    'header,footer{display:flex;gap:12px;align-items:center;flex-wrap:wrap}b{font:23px Georgia;color:#ffe0a2;margin-right:auto}'+
    'button,select{background:#15303e;border:1px solid #446575;border-radius:9px;font:inherit;color:#99efd8;cursor:pointer;padding:8px 14px}'+
    'canvas{width:100%;touch-action:none;display:block;margin:16px auto;border-radius:12px}output{color:#9cebd5;margin-right:auto}'+
    'small{color:#f2cf92}</style><header><b>ANDND &nbsp; / &nbsp; Map workshop</b><select aria-label="Map layer"></select>'+
    '<button id=view>Plan view</button><button id=reset>Reset</button><button id=walk>Replay walk</button></header>'+
    '<canvas width=1380 height=820></canvas><footer><output></output><small>Gold thresholds · Violet stairs'+
    (isolated.size?' · Coral isolates '+isolated.size+' squares':'')+'</small>'+
    '<span>Drag to orbit · Shift-drag to pan · Scroll to zoom</span></footer><script>'+source+
    '\n;('+viewer.toString()+')('+JSON.stringify({floors,path,inspection})+');</script>';
  return {html,stats};
}
module.exports={preview};
