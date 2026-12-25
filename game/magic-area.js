// Area illustrations in local Canvas units. No scene lookup, time source,
// gameplay RNG or persistent particle state. Features use the supplied anchors.
const MagicArea=(()=>{
  'use strict';
  const materials=typeof MagicMaterials!=='undefined'?MagicMaterials:require('./magic-materials.js');
  const {PI,sin,cos,abs,min,max,hypot}=Math,TAU=2*PI;
  const clamp=t=>max(0,min(1,t)),smooth=t=>(t=clamp(t),t*t*(3-2*t));
  function random(seed,n){
    let a=Math.imul(seed^(n+1),0x9e3779b1);
    a=Math.imul(a^(a>>>16),0x85ebca6b);
    return ((a^(a>>>13))>>>0)/4294967296;
  }
  function path(c,points,close=false){
    c.beginPath();
    c.moveTo(...points[0]);
    for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
    if(close)c.closePath();
  }
  function fill(c,color,opacity=1){
    const a=c.globalAlpha;c.globalAlpha=a*clamp(opacity);
    c.fillStyle=color;c.fill();c.globalAlpha=a;
  }
  function stroke(c,color,width=1,opacity=1){
    const a=c.globalAlpha;c.globalAlpha=a*clamp(opacity);
    c.strokeStyle=color;c.lineWidth=width;c.stroke();c.globalAlpha=a;
  }
  function poly(c,points,color,opacity){path(c,points,true);fill(c,color,opacity)}
  function line(c,points,color,width,opacity){path(c,points);stroke(c,color,width,opacity)}
  function arc(c,x,y,rx,ry,start=0,end=TAU){
    c.beginPath();c.ellipse(x,y,rx,ry,0,start,end);
  }
  function light(c,p,x,y,r,alpha){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,p.light);g.addColorStop(.33,p.base+'90');g.addColorStop(1,p.base+'00');
    arc(c,x,y,r,r);fill(c,g,alpha);
  }
  function jewel(c,x,y,r,color,alpha=1){
    poly(c,[[x-r*.57,y],[x,y-r],[x+r*.57,y],[x,y+r]],color,alpha);
  }
  function star(c,x,y,r,p,alpha=1){
    const a=r*.18;
    poly(c,[[x-r*.72,y],[x-a,y-a],[x,y-r],[x+a,y-a],[x+r*.72,y],[x+a,y+a],[x,y+r],[x-a,y+a]],p.core,alpha);
  }
  function ramp(c,x,y,x2,y2,...stops){
    const gradient=c.createLinearGradient(x,y,x2,y2);
    stops.forEach((v,i)=>gradient.addColorStop(i/(stops.length-1),v));
    return gradient;
  }
  function points(f,minPoints){
    const a=f.cue.segments;
    if(!Array.isArray(a)||a.length<minPoints||a.length>32)return null;
    const out=[];
    for(const pt of a){
      if(!Array.isArray(pt)||pt.length!==2||!pt.every(n=>Number.isFinite(n)&&n>=0&&n<=1))return null;
      out.push([pt[0]*f.w/f.scale,pt[1]*f.h/f.scale]);
    }
    return out;
  }
  // A missing path is a small emblem at the named spot, never a line
  // between actors or an inferred tile boundary. Geometry is palette-free.
  function wallGeometry(f){
    const {cue,t,reduced,seed,scale}=f;
    let a=points(f,2);
    const icon=cue.segments===undefined;
    if(!a&&!icon)return [];
    if(icon){
      const x=f.to.x/scale,y=f.to.y/scale;
      a=[[x-21,y+9],[x-7,y+13],[x+7,y+9],[x+21,y+5]];
    }
    const gap=icon?-1:cue.gap??-1,panels=[];
    if(!Number.isInteger(gap)||gap< -1||gap>=a.length-1)return panels;
    const size=icon?.58:1;
    for(let i=0;i<a.length-1;i++){
      if(i===gap)continue;
      const [x,y]=a[i],[u,v]=a[i+1],len=hypot(u-x,v-y);
      if(len<.1)continue;
      const progress=reduced||cue.phase==='hold'?1:cue.phase==='end'?1-smooth(t):
        smooth((t-i*.15/(a.length-1))/.48);
      const h=(40+5*random(seed,i+27))*size*progress;
      if(h>.05)panels.push({i,x,y,u,v,len,h,size,progress});
    }
    return panels;
  }
  // All blocks have a front, a cut end and a top. Coordinates on the
  // face are affine, so veins and seams follow each turn in the footprint.
  function block(c,p,b,r,seed){
    const {x,y,u,v,len,h,size:s,i}=b;
    const ax=(u-x)/len,ay=(v-y)/len;
    const face=(a,z)=>[x+(u-x)*a,y+(v-y)*a-h*z];
    const A=face(0,0),B=face(1,0),C=face(1,1),D=face(0,1);
    const back=([px,py])=>[px+5*s,py-6*s];
    const E=back(D),F=back(C),G=back(B);
    const left=ay>=0;
    poly(c,[A,B,G,back(A)],p.dark,.65);
    poly(c,[B,G,F,C],ramp(c,u,v-h,u+4*s,v,p.base,p.dark,p.dark));
    poly(c,[A,B,C,D],ramp(c,x,y-h,x-ay*h,y+abs(ax)*h*.06,p.light,p.base,p.dark));
    const kink=.26+.36*random(seed,i+9);
    poly(c,[A,face(kink,.45),face(.73,.18),C,B],p.dark,left?.27:.41);
    poly(c,[D,face(kink,.45),face(.61,.92),C],p.light,.29);
    poly(c,[D,face(.14,.89),face(.08,.31),A],p.core,.2);
    poly(c,[C,face(.86,.82),face(.71,.36),B],p.base,.49);
    if(r){
      // Chiseled bevels and joints, with the same cuts in stone and ice.
      poly(c,[D,C,face(.92,.91),face(.14,.89)],p.core,.45);
      poly(c,[face(.01,.36),face(.54,.54),face(.48,.78),face(.05,.47)],p.light,.2);
      line(c,[face(0,.32),face(.26,.35),face(.55,.32),face(1,.32)],p.dark,1.5*s,.74);
      line(c,[face(.05,.30),face(.25,.33),face(.54,.30)],p.light,.7*s,.8);
      line(c,[face(.35,.34),face(.39,.15),face(.36,0)],p.dark,1.35*s,.84);
      const cut=.16+.44*random(seed,i+13);
      line(c,[face(cut,1),face(cut+.1,.82),face(cut-.06,.63),face(cut+.09,.49)],p.dark,1.05*s,.74);
      line(c,[face(cut+.11,.8),face(cut+.31,.76),face(cut+.34,.66)],p.dark,.8*s,.6);
      line(c,[face(.95,.88),face(.94,.33),face(.97,.1)],p.dark,1.7*s,.52);
      if(r>1){
        for(let n=0;n<5;n++){
          const j=i*15+n*2,fx=.12+.65*random(seed,j),z=.12+.64*random(seed,j+1);
          poly(c,[face(fx,z),face(fx+.09,z+.07),face(fx+.06,z)],n%2?p.core:p.dark,.28);
        }
        line(c,[face(.09,.87),face(.05,.66),face(.06,.42)],p.core,.67*s,.9);
      }
    }
    poly(c,[D,C,F,E],ramp(c,x,y-h-6*s,x,y-h,p.light,p.core,p.light));
    poly(c,[E,face(.45,1),C,F],p.base,.43);
    line(c,[D,C,F],p.core,1.12*s);
    line(c,[E,D,A,B,C],p.dark,1.3*s,.88);
    line(c,[E,F],p.light,.72*s,.9);
  }
  function crest(c,p,b,f,age,detail){
    const {x,y,u,v,h,size:s,i}=b;
    const n=detail===2?3:1;
    for(let j=0;j<n;j++){
      const k=23*i+3*j,part=.14+.72*random(f.seed,k);
      const px=x+(u-x)*part,py=y+(v-y)*part-h;
      const d=(4+9*random(f.seed,k+1))*s;
      poly(c,[[px-2*s,py-2*s],[px+s,py-4*s],[px+3*s,py],[px,py+d]],p.light,.85);
      line(c,[[px+s,py-2*s],[px,py+d]],p.core,.9*s);
      if(detail&&!f.reduced){
        const t=(age*.49+random(f.seed,k+2))%1;
        star(c,px+s*sin(5*t+k)*4,py-s*(5+17*t),s*(1.7+1.3*sin(PI*t)),p,sin(PI*t));
      }
    }
    line(c,[[x,y-h],[u,v-h]],p.core,1.7*s);
  }
  function sheet(c,p,b,fire,age,detail){
    const {x,y,u,v,h,size:s,i}=b;
    const point=(a,z)=>[x+(u-x)*a,y+(v-y)*a-z];
    const profile=(a,k)=>{
      const q=(i+a)*TAU;
      return h*(k+(fire?.21:.06)*sin(q*2-age*3)*sin(a*PI)+.045*sin(q+age*2));
    };
    const top=[];
    for(let j=0;j<=10;j++)top.push(point(j/10,profile(j/10,1)));
    const bottom=point(0,0),end=point(1,0);
    poly(c,[bottom,...top,end],ramp(c,x,y-h,x,y,fire?p.light:p.core,p.base,fire?p.light:p.dark),fire?.92:.79);
    line(c,top,p.core,1.35*s,.91);
    if(fire){
      for(let n=0;n<(detail?4:2);n++){
        const a=(n+.25)/(detail?4:2),k=i*4+n;
        const m=h*(.53+.12*sin(age*5+k)+random(9,k)*.29);
        c.beginPath();c.moveTo(...point(a,0));
        c.bezierCurveTo(...point(a-.12,m*.5),...point(a+.24,m*.7),...point(a+.12,m));
        c.quadraticCurveTo(...point(a+.46,m*.46),...point(a+.19,0));
        fill(c,n%2?p.light:p.core,.6);
        if(detail)jewel(c,...point(a,h*(1.02+.36*((age*.75+k*.31)%1))),1.9*s,p.light,.86);
      }
    }else{
      for(let k=0;k<(detail?4:2);k++){
        const wave=[];
        for(let j=0;j<=10;j++)wave.push(point(j/10,profile(j/10,.11+.2*k)));
        line(c,wave,k%2?p.light:p.core,(k%2?2.4:.78)*s,.6);
      }
      if(detail)for(let j=1;j<=4;j++){
        const a=j*.2;
        arc(c,...point(a,h*(.95+.12*cos(8*a+age*2))),1.2*s,1.8*s);fill(c,p.core,.9);
      }
    }
    line(c,[bottom,end],p.light,1.2*s);
  }
  function wall(c,p,f,age,detail){
    const blocks=wallGeometry(f),m=f.cue.material;
    const fluid=m==='water'||m==='fire';
    for(const b of blocks){
      if(fluid)sheet(c,p,b,m==='fire',age,detail);
      else block(c,p,b,detail,f.seed);
    }
    if(m==='ice'&&f.cue.frost!==false)
      for(const b of blocks)crest(c,p,b,f,age,detail);
  }
  // Three intertwined arcs share a foot ring. The center stays transparent
  // around an actor. A one-shot healing bloom travels up, a held aura rests.
  function halo(c,p,age,t,detail,heal){
    const radius=(heal?19+12*smooth(t):29)+sin(age*2)*.7,y=15;
    const r=radius;
    light(c,p,0,y-4,r*1.32,heal?.66:.33);
    arc(c,0,y,r,.32*r);stroke(c,p.dark,3,.78);stroke(c,p.light,1.45);
    arc(c,0,y,r*.78,.25*r);stroke(c,p.core,.67,.86);
    for(let i=0;i<3;i++){
      const a=age*.64+i*TAU/3;
      arc(c,0,y,r+4,.32*r+2,a,a+1.33);stroke(c,p.core,.93);
      jewel(c,(r+4)*cos(a),y+(.32*r+2)*sin(a),3.3,p.core);
    }
    if(detail){
      const n=detail===1?6:12;
      for(let i=0;i<n;i++){
        const a=i*TAU/n+age*.31,dx=cos(a)*r,dy=y+sin(a)*r*.32;
        const height=(heal?26:12)+5*sin(3*a+age);
        c.beginPath();c.moveTo(dx-2,dy);
        c.quadraticCurveTo(dx*.9,dy-height*.7,dx*1.07,dy-height);
        c.quadraticCurveTo(dx,dy-height*.2,dx+2,dy);
        fill(c,ramp(c,dx,dy,dx,dy-height,p.light,p.base+'00'),.67);
        if(i%2===0)star(c,dx,dy-height,2.9,p,.75);
      }
    }
    if(heal){
      c.translate(0,6-27*smooth(t));
      light(c,p,0,0,22,.8);
      for(let i=0;i<4;i++){
        c.rotate(PI/2);
        poly(c,[[-1,0],[-4,-7],[0,-14],[4,-7],[1,0]],p.core);
        poly(c,[[0,-2],[0,-13],[3,-7]],p.light);
      }
      star(c,0,0,7,p);
    }else{
      for(const dir of [-1,1]){
        c.save();c.scale(dir,1);
        c.beginPath();c.moveTo(16,20);
        c.bezierCurveTo(34,12,28,-18,15,-25);
        stroke(c,p.base,3,.5);stroke(c,p.core,.87);
        jewel(c,15,-25,3,p.light);c.restore();
      }
      star(c,0,-29,4.3,p);
    }
  }
  function ward(c,p,age,detail,block){
    const r=29+sin(age*2.1);
    light(c,p,0,0,r*1.4,.48);
    // High shoulders, translucent interior and a central keystone.
    for(const dir of [1,-1]){
      c.save();c.scale(dir,1);
      const edge=[[0,-r],[12,-23],[25,-21],[22,2],[16,14],[0,27]];
      poly(c,edge,ramp(c,0,0,25,0,p.dark+'48',p.base+'87',p.light),.91);
      line(c,edge,p.dark,3.2);line(c,edge,p.core,1.6);
      line(c,[[0,-23],[10,-18],[19,-17],[17,2],[11,12],[0,21]],p.light,.95);
      if(detail){
        line(c,[[19,-17],[9,-3],[0,1],[11,12]],p.light,.73,.75);
        arc(c,0,-1,31,31,-1.07,.91);stroke(c,p.light,.9);
        jewel(c,29,0,3.5,p.core);
      }
      c.restore();
    }
    line(c,[[0,-22],[0,20]],p.core,.7);
    jewel(c,0,-2,12,p.light);jewel(c,0,-2,8,p.dark);star(c,0,-2,6,p);
    if(block)for(let i=0;i<7;i++){
      const a=i*.39-.91;
      star(c,27*cos(a),27*sin(a)-6,3.2,p);
    }
  }
  function glyph(c,p,age,t,detail,trigger){
    c.scale(1,.69);
    const r=33;
    arc(c,0,0,r,r);fill(c,p.dark,.64);stroke(c,p.base,4,.75);stroke(c,p.core,1.2);
    arc(c,0,0,r-6,r-6);stroke(c,p.light,.86);
    light(c,p,0,0,41,trigger?.83:.44);
    for(let i=0;i<8;i++){
      c.rotate(PI/4);
      line(c,[[-8,-19],[0,-26],[8,-19],[0,-10],[-8,-19]],i%2?p.core:p.light,1.2);
      jewel(c,0,-30,i%2?1.75:3.35,p.core);
      if(detail)line(c,[[-4,-29],[-6,-28.5]],p.light,1.4);
    }
    // A hand-drawn, asymmetric seal stays fixed during activation.
    const seal=[[-10,4],[0,-14],[8,0],[-6,0],[0,13],[11,-5]];
    line(c,seal,p.dark,4);line(c,seal,p.core,1.73);
    if(trigger){
      arc(c,0,0,33+t*24,33+t*24);stroke(c,p.core,2,1-t);
      star(c,0,0,22*sin(PI*t),p,.95);
    }
  }
  // Ring-shaped portal with a dark center. A cast shows only its departure,
  // a hit only its arrival. There is no implied route between the endpoints.
  function portal(c,p,age,t,detail){
    const w=18+3*sin(PI*t),h=34;
    light(c,p,0,0,44,.58);
    arc(c,0,26,31,8);stroke(c,p.light,1,.86);
    arc(c,0,0,w,h);fill(c,ramp(c,-w,-h,w,h,p.base,p.dark,p.dark,p.base),.96);
    stroke(c,p.light,2);stroke(c,p.core,.85);
    for(let j=0;j<(detail?7:3);j++){
      const a=age*2+j*1.39,rx=w+j*.9,ry=h+j*.9;
      arc(c,0,0,rx,ry,a,a+1.32);stroke(c,j%2?p.core:p.light,1.2,.92);
      star(c,rx*cos(a),ry*sin(a),j%2?2.3:3.9,p);
      arc(c,0,0,w*(.2+j/11),h*(.18+j/11),-a,-a+PI);
      stroke(c,p.light,.8,.65);
    }
    star(c,0,0,9,p);
  }
  function leaf(c,p,x,y,a,s){
    c.save();c.translate(x,y);c.rotate(a);c.scale(s,s);
    c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(0,-6,10,-3);
    c.quadraticCurveTo(6,3,0,0);fill(c,p.light);stroke(c,p.dark,.5);
    line(c,[[0,0],[7,-2]],p.core,.57);c.restore();
  }
  function vine(c,p,x,y,angle,length,progress,detail,seed){
    c.save();c.translate(x,y);c.rotate(angle);
    const n=16,vertices=[],l=length*progress;
    for(let i=0;i<=n;i++){
      const d=i/n*l;
      vertices.push([d,sin(d*.14+seed)*min(5,d*.28)]);
    }
    line(c,vertices,p.dark,4.2);line(c,vertices,p.base,2.7);
    if(detail)line(c,vertices,p.light,.75,.69);
    for(let i=3;i<=n;i+=detail===2?3:6){
      const [a,b]=vertices[i],sign=i%2?1:-1;
      const k=sin(i*.3+seed),scale=progress*(.68+.23*k);
      const twig=[[a,b],[a+3*scale,b+sign*6*scale],[a+8*scale,b+sign*8*scale]];
      line(c,twig,p.dark,1.53);line(c,twig,p.light,.83);
      leaf(c,p,...twig[2],sign*(.41+.36*k),scale);
      if(detail)leaf(c,p,a,b,-sign*(.7+k*.3),scale*.82);
    }
    jewel(c,...vertices[n],2.2*progress,p.core);c.restore();
  }
  function ground(c,p,f,t,age,detail){
    const {cue,scale}=f,x=f.to.x/scale,y=f.to.y/scale;
    const mask=points(f,3);
    if(!mask&&cue.segments!==undefined)return;
    if(mask)path(c,mask,true);
    else arc(c,x,y+5,39,19);
    c.clip();
    // Restraint is a separate foreground pass with its own lifetime.
    // Terrain never implies that an occupant failed a save.
    if(cue.kind==='vines'&&Array.isArray(f.wraps)){
      if(mask)for(const pt of f.wraps.slice(0,12)){
        if(!Number.isFinite(pt?.x)||!Number.isFinite(pt?.y))continue;
        const a=pt.x/scale,b=pt.y/scale;
        for(let j=0;j<3;j++){
          arc(c,a,b+9-j*4,10+j,4,.31,TAU+.25);
          stroke(c,p.dark,3.7);stroke(c,p.light,1.8);
          leaf(c,p,a+10+j,b+9-j*4,-.72,.75);
        }
      }
      return;
    }
    fill(c,p.dark,.46);stroke(c,p.light,2.1,.72);
    const xs=mask?.map(v=>v[0]),ys=mask?.map(v=>v[1]);
    const l=mask?min(...xs):x-39,r=mask?max(...xs):x+39;
    const top=mask?min(...ys):y-14,base=mask?max(...ys):y+24;
    if(r<=l||base<=top)return;
    const dx=r-l,dy=base-top;
    c.fillStyle=ramp(c,0,top,0,base,p.base+'30',p.light+'67',p.dark+'65');
    c.fillRect(l,top,dx,dy);
    if(cue.kind==='vines'){
      const spread=cue.phase==='hold'?1:smooth(t*1.7);
      const n=mask?5:3;
      for(let i=0;i<n;i++){
        const xx=l+dx*(i+.5)/n,yy=top+dy*(.3+.4*random(f.seed,i));
        for(let j=0;j<(detail?4:2);j++){
          const a=(j%2)*PI+(j<2?-.68:.7)+.28*random(f.seed,4*i+j);
          vine(c,p,xx,yy,a,min(46,max(dx/n,dy)*.81),spread,detail,4*i+j);
        }
      }
    }else{
      // Slow strata curl across a clipped sheet. A reduced frame freezes
      // the same bands and contour without relying on color or particles.
      for(let i=0;i<(detail?7:3);i++){
        const yy=base-(.22+.11*i)*dy;
        const a=age*.68+1.3*i;
        c.beginPath();c.moveTo(l,yy);
        c.bezierCurveTo(l+dx*.39,yy+sin(a)*dy*.31,r-dx*.31,yy+cos(a)*dy*.28,r,yy);
        stroke(c,p.light,dy*.095,.23);stroke(c,p.core,.67,.57);
      }
      if(detail)for(let i=0;i<10;i++){
        const a=random(f.seed,i)*TAU;
        const px=l+random(f.seed,i+10)*dx,py=top+dy*(.5+.38*sin(age*.47+a));
        arc(c,px,py,2.1,1.3);stroke(c,p.core,.6,.68);
      }
    }
  }
  function draw(c,f){
    const {cue,reduced,detail,scale}=f;
    const p=materials.get(cue.material);
    if(!p||!(scale>0)||!Number.isFinite(scale)||cue.phase==='miss'||
      (cue.phase==='block'&&cue.kind!=='ward')||cue.phase!=='hold'&&f.t>=1)return;
    const held=cue.phase==='hold',end=cue.phase==='end';
    if(reduced&&end)return;
    const t=held?1:reduced?.56:clamp(f.t),age=reduced?0:f.age;
    const a=cue.kind==='teleport'&&cue.phase==='cast'?f.from:f.to;
    c.save();
    try{
      c.lineJoin='round';c.lineCap='round';c.scale(scale,scale);
      if(!held&&!reduced)c.globalAlpha*=end?1-smooth(t):smooth(t/.1)*(1-smooth((t-.73)/.27));
      if(cue.kind==='wall')return wall(c,p,f,age,detail);
      if(cue.kind==='vines'||cue.kind==='field')return ground(c,p,f,end?1:t,age,detail);
      c.translate(a.x/scale,a.y/scale);
      if(!held&&!reduced){
        const r=end?1-.5*smooth(t):.54+.46*smooth(t/.38);
        c.scale(r,r);
      }
      switch(cue.kind){
        case 'aura':case 'heal':return halo(c,p,age,t,detail,cue.kind==='heal');
        case 'ward':return ward(c,p,age,detail,cue.phase==='block');
        case 'glyph':return glyph(c,p,age,t,detail,cue.phase==='hit');
        case 'teleport':return portal(c,p,age,t,detail);
      }
    }finally{c.restore()}
  }
  return Object.freeze({draw,wallGeometry});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MagicArea;
