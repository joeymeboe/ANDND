// A radial shock front and a ballistic crown share a clock. All particles are
// computed from age and an occurrence seed so a preview can scrub either way.
const MagicBurst=(()=>{
  'use strict';
  const tau=Math.PI*2;
  const clamp=n=>Math.min(1,Math.max(0,n));
  function draw(c,{cue,t,to,scale,reduced,detail,seed}){
    if(cue.phase==='miss'||cue.phase==='block')return;
    const ink=MagicMaterials.get(cue.material);
    const wet=cue.kind==='splash'||['water','acid','poison'].includes(cue.material);
    const frost=cue.material==='ice',fire=cue.material==='fire';
    const u=reduced?.36:clamp(t),expand=1-(1-u)**4,fade=1-u**2;
    if(!fade)return;
    let s=seed>>>0;
    function rand(){
      s=(Math.imul(s,1664525)+1013904223)>>>0;
      return s/4294967296;
    }
    const r=(wet?43:47)*scale;
    const alpha=c.globalAlpha;
    c.save();
    c.translate(to.x,to.y);c.scale(r,r);
    function oval(x,y,w,h,color,a,line=0){
      c.globalAlpha=alpha*clamp(a);
      c.beginPath();c.ellipse(x,y,w,h,0,0,tau);
      if(line){c.strokeStyle=color;c.lineWidth=line;c.stroke()}
      else{c.fillStyle=color;c.fill()}
    }
    // A fading reflected ring on the floor anchors the blast.
    const front=.11+.92*expand;
    oval(0,.10,front,.24*front,ink.dark,.41*fade);
    oval(0,.08,front,.24*front,ink.light,.87*fade,.015+.022*(1-u));
    if(detail>0)oval(0,.08,front*.83,.20*front,ink.core,.46*fade,.012);
    const glow=c.createRadialGradient(0,-.07,0,0,-.07,front);
    glow.addColorStop(0,ink.core);glow.addColorStop(.14,ink.light);
    glow.addColorStop(.4,ink.base+'ce');glow.addColorStop(1,ink.base+'00');
    oval(0,-.07,front,front*(wet?.78:1),glow,.74*fade);
    // Curved sheets rise from a splash. Dry impacts throw pointed filaments.
    const petals=wet?9:13;
    for(let i=0;i<petals;i++){
      const a=wet?Math.PI*(.06+.88*i/(petals-1)):tau*(i+.22*rand())/petals;
      const reach=(.63+.48*rand())*expand;
      const x=Math.cos(a)*reach,y=-Math.sin(a)*reach*(wet?1:.88);
      const l=wet?.13:.055,dx=-y*l,dy=x*l;
      c.globalAlpha=alpha*fade*(wet?.83:.66);
      c.beginPath();c.moveTo(0,.05);
      if(wet){
        c.quadraticCurveTo(x*.64-dx*1.6,y*.27,x,y+.4*u*u);
        c.quadraticCurveTo(x*.69+dx,y*.68,x*.25,0);
      }else{
        c.lineTo(.52*x+dx,.52*y+dy);c.lineTo(x,y);
        c.lineTo(.4*x-dx,.4*y-dy);
      }
      c.closePath();c.fillStyle=i%3?ink.base:ink.light;c.fill();
      if(i%2===0){
        c.strokeStyle=ink.core;c.lineWidth=.013;c.stroke();
      }
    }
    if(fire){
      for(let i=0;i<12;i++){
        const a=tau*i/12,x=Math.cos(a)*.43*expand,y=Math.sin(a)*.29*expand-.28*u;
        const size=(.14+.19*rand())*expand;
        oval(x,y,size,size*1.17,ink.base,.68*fade);
        oval(x*.87,y+.04,size*.74,size*.81,ink.light,.85*fade);
      }
    }
    const n=reduced?0:[0,14,32][detail]||0;
    for(let i=0;i<n;i++){
      const a=rand()*tau,launch=rand()*.14,velocity=.72+rand()*.85;
      const k=clamp((u-launch)/(1-launch)),size=.017+.036*rand();
      if(!k)continue;
      const x=Math.cos(a)*velocity*k,y=-(wet?.72+.71*Math.abs(Math.sin(a)):.46+Math.sin(a)*.89)*k*velocity+1.21*k*k;
      const intensity=clamp(k*9)*fade;
      if(wet){
        oval(x,y,size,size*1.29,ink.base,intensity);
        oval(x-size*.24,y-size*.45,size*.5,size*.63,ink.core,intensity);
      }else{
        c.save();c.translate(x,y);c.rotate(a+k*3);
        c.fillStyle=i%3?ink.light:ink.core;c.globalAlpha=alpha*intensity;
        c.beginPath();c.moveTo(0,-size*(frost?4:2));c.lineTo(size,0);
        c.lineTo(0,size*1.2);c.lineTo(-size,0);c.closePath();c.fill();
        if(frost){c.fillStyle=ink.base;c.beginPath();c.moveTo(0,-size*4);
          c.lineTo(size,0);c.lineTo(0,size);c.fill()}
        c.restore();
      }
    }
    // Localized core only. Never flash the entire screen.
    oval(0,-.04,.08+.30*(1-u),.07+.25*(1-u),ink.core,fade);
    c.restore();
  }
  return Object.freeze({draw});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MagicBurst;
