'use strict';
// A standalone developer cutaway of the public Saltworks fixture.
const {build}=require('./world3d.cjs');
const sample=require('./world3d-sample.json');

function states(){
  return [false,true].map(closed=>{
    const scene=build(sample,{closed}),a=scene.steps.bottom,b=scene.steps.top;
    const distance=n=>Number.isFinite(n)?n+' ft':'Blocked';
    return {
      plates:scene.solids.filter(s=>s.kind==='hatch'),
      values:[distance(scene.move(a,b)),scene.visible(a,b)?'Clear':'Blocked',
              scene.audible(a,b,20)?'Audible':'Silent']
    };
  });
}

function inspect(model){
  const el=id=>document.getElementById(id),canvas=el('view'),ctx=canvas.getContext('2d');
  const choices=[el('open'),el('closed')];
  let closed=0,whole=false,angle=0.39,start=null;
  const palette={
    step:['#eda868','#be7140','#874f33'],
    slab:['#dfdbce','#8d948c','#b8b5a9'],
    wall:['#90a8ad','#547580','#365969'],
    hatch:['#de6043','#ab412c','#863524']
  };
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1;
    canvas.width=w*dpr;canvas.height=h*dpr;
    ctx.scale(dpr,dpr);
    const ca=Math.cos(angle),sa=Math.sin(angle),pitch=whole?0.72:0.43;
    const cp=Math.cos(pitch),sp=Math.sin(pitch);
    const [low,high]=model.landings,cut=low[1]+2.5;
    const boxes=model.solids.concat(model.states[closed].plates).filter(b=>whole||b.max[1]<=cut);
    const raw=([x,y,z])=>[ca*x-sa*y,sp*(sa*x+ca*y)-cp*z];
    const corners=({min:[x,y,z],max:[X,Y,Z]})=>[
      [x,y,z],[X,y,z],[X,Y,z],[x,Y,z],[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]
    ];
    const bounds=boxes.flatMap(corners).map(raw);
    const range=d=>[Math.min(...bounds.map(p=>p[d])),Math.max(...bounds.map(p=>p[d]))];
    const [x0,x1]=range(0),[y0,y1]=range(1);
    const scale=Math.min((w-38)/(x1-x0),(h-50)/(y1-y0));
    function project(p){
      const [x,y]=raw(p);
      return [w/2+scale*(x-(x0+x1)/2),h/2+scale*(y-(y0+y1)/2)];
    }
    function path(points,stroke,width,fill){
      ctx.beginPath();
      points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));
      if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
      ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.lineJoin='round';ctx.stroke();
    }
    // The sample's solids are disjoint by height band, then by grid row,
    // then by x. Draw away-facing rows first within each band.
    boxes.sort((a,b)=>a.min[2]-b.min[2]||
        Math.sign(ca)*(a.min[1]-b.min[1])||Math.sign(sa)*(a.min[0]-b.min[0]));
    for(const b of boxes){
      const pts=corners(b).map(project),paint=palette[b.kind];
      const face=(idx,color)=>path(idx.map(i=>pts[i]),'#293d4380',0.7,color);
      if(Math.abs(sa)>1e-7)face(sa>0?[1,2,6,5]:[0,3,7,4],paint[2]);
      if(Math.abs(ca)>1e-7)face(ca>0?[2,3,7,6]:[0,1,5,4],paint[1]);
      face([4,5,6,7],paint[0]);
      if(b.kind==='hatch'){
        path([pts[4],pts[6]],'#853121',1.3);
        path([pts[5],pts[7]],'#853121',1.3);
      }
    }
    // Section overlays show both viewpoints. Hide them in the full model.
    if(!whole){
      const eyes=[low,high].map(([x,y,z])=>project([x,y,z+4]));
      const color=closed?'#ac311b':'#066252';
      path(eyes,'#fffbed',4);
      ctx.setLineDash(closed?[5,4]:[]);
      path(eyes,color,2);
      ctx.setLineDash([]);
      eyes.forEach(([x,y],i)=>{
        path([[x,y],project(model.landings[i])],color,1.7);
        ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
        ctx.strokeStyle='#fffbed';ctx.lineWidth=1.5;ctx.stroke();
        ctx.font='bold 12px sans-serif';ctx.textAlign='center';
        const label=i?'+10 ft':'0 ft';
        ctx.lineWidth=4;ctx.strokeStyle='#f8f6f0';ctx.strokeText(label,x,y-10);
        ctx.fillStyle='#183740';ctx.fillText(label,x,y-10);
      });
    }
  }
  function show(){
    choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===closed)));
    [...document.querySelectorAll('dd')].forEach((v,i)=>v.textContent=model.states[closed].values[i]);
    el('mode').textContent=whole?'Show section':'Show full model';
    canvas.setAttribute('aria-label',(whole?'Full model':'Cutaway')+' of two floors joined by a flight with the hatch '+(closed?'closed':'open'));
    draw();
  }
  choices.forEach((b,i)=>b.onclick=()=>{closed=i;show()});
  el('mode').onclick=()=>{whole=!whole;show()};
  el('left').onclick=()=>{angle-=Math.PI/8;draw()};
  el('right').onclick=()=>{angle+=Math.PI/8;draw()};
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);start={id:e.pointerId,x:e.clientX,angle};
  };
  canvas.onpointermove=e=>{
    if(start&&e.pointerId===start.id){
      angle=start.angle-(e.clientX-start.x)*Math.PI*2/canvas.clientWidth;draw();
    }
  };
  canvas.onlostpointercapture=()=>{start=null};
  window.addEventListener('resize',draw);
  show();
}

function render(){
  const scene=build(sample);
  const data={solids:scene.solids,states:states(),landings:[scene.steps.bottom,scene.steps.top].map(scene.center)};
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Saltworks · Stairwell study</title>
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{background:#f8f6f0;color:#19373e;font:15px system-ui,sans-serif;margin:0}
main{margin:auto;max-width:760px;padding:clamp(16px,4vw,30px)}
header,nav,section,div,dl{display:flex;align-items:center;justify-content:space-between}
header{font-size:11px;font-weight:650;text-transform:uppercase;letter-spacing:1.5px;color:#406169}
h1{font:normal clamp(31px,6vw,46px) Georgia,serif;letter-spacing:-1px;margin:8px 0 0}
p{font-size:14px;margin:7px 0;color:#446069;line-height:1.4}
canvas{display:block;touch-action:none;width:100%;height:clamp(240px,78vw,410px);cursor:grab}
canvas:active{cursor:grabbing}
button{background:transparent;color:inherit;font:600 14px system-ui;cursor:pointer;border-radius:6px;border:1px solid #b6c0ba;min-height:44px;min-width:44px;padding:0 12px}
button:focus-visible{outline:3px solid #ae6827}
nav div button{font-size:22px;font-weight:400;margin-left:6px}
section{border-block:1px solid #c6cbc6;padding:14px 0;margin-top:18px;font-weight:600}
section div{gap:3px}
section button{min-width:75px;border-color:transparent}
button[aria-pressed=true]{background:#1a4448;color:#fff}
dl{font-size:13px;margin:18px 0}
dl div{align-items:flex-start;flex-direction:column;flex:1}
dt{color:#446069}dd{margin:3px 0;font-size:clamp(17px,4vw,22px);font-weight:600}
</style>
<main>
<header><span>Saltworks</span><span>5 ft grid</span></header>
<h1>Stairwell study</h1><p>12 steps · 10 ft rise · 10 ft run</p>
<canvas id="view" role="img"></canvas>
<nav aria-label="Model view"><button id="mode"></button><div>
<button id="left" aria-label="Turn left">↶</button><button id="right" aria-label="Turn right">↷</button></div></nav>
<section><span>Hatch</span><div role="group" aria-label="Hatch">
<button id="open">Open</button><button id="closed">Closed</button></div></section>
<dl aria-live="polite"><div><dt>Move cost</dt><dd></dd></div><div><dt>Sight</dt><dd></dd></div><div><dt>Sound</dt><dd></dd></div></dl>
<p>Between landings, with eyes 4 ft above each floor and a hearing range of 20 ft.</p>
</main>
<script>(${inspect})(${JSON.stringify(data)})</script>
</html>\n`;
}

module.exports={render};
if(require.main===module)process.stdout.write(render());
