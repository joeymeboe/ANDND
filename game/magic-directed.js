// One deterministic drawing per witnessed sample. No timeline or scene state.
// Coordinates and widths are CSS pixels. The optional polygon belongs to the
// local preview. Public compact cues contain only named anchors.
const MagicDirected=(()=>{
  'use strict';
  const M=typeof MagicMaterials==='undefined'?require('./magic-materials.js'):MagicMaterials;
  const {sin,cos,PI,min,max,hypot}=Math,TAU=2*PI;
  const clamp=t=>max(0,min(1,t));
  const ease=t=>t*t*(3-2*t);
  const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
  const arrive=.70;
  function noise(seed,i){
    let x=Math.imul((seed^Math.imul(i+1,0x9e3779b1))>>>0,0x85ebca6b);
    x=Math.imul(x^(x>>>16),0xc2b2ae35);
    return ((x^(x>>>13))>>>0)/4294967296;
  }

  // The shape determines how many *visible* endpoints are required. Missing
  // ordered anchors invalidate the group rather than retargeting a projectile.
  function paths(frame){
    const {cue,from,to,w,h}=frame;
    const {kind,phase}=cue,n=cue.count??1;
    if(!point(from)||!point(to)||!Number.isInteger(n)||n<1||n>12||phase==='end'||
       !['ray','missile','beam','arc','spray','wave'].includes(kind))return [];
    let targets=frame.targets;
    if(targets===undefined&&cue.targets!==undefined){
      // Only explicit normalized pairs on local gallery cues. The player
      // resolves each named anchor to a point before drawing live frames.
      if(!Array.isArray(cue.targets)||cue.targets.length>12||
        !Array.from(cue.targets).every(p=>Array.isArray(p)&&p.length===2&&
          Array.from(p).every(v=>Number.isFinite(v)&&v>=0&&v<=1)))return [];
      targets=cue.targets.map(p=>({x:p[0]*w,y:p[1]*h}));
    }
    if(targets!==undefined&&(!Array.isArray(targets)||targets.length>12||
      Array.from(targets).some(p=>!point(p))))return [];
    if(kind==='arc'){
      // A live ordered list includes the primary. A local fork list may
      // instead start after frame.to. Never generate random extra branches.
      const full=targets?.length===n&&targets[0].x===to.x&&targets[0].y===to.y;
      const forks=full?targets.slice(1):(targets??[]);
      if(forks.length>11||n>1&&forks.length!==n-1)return [];
      return [{from,to,lane:0,start:0,stop:forks.length ? .39 : arrive},
        ...forks.map((p,i)=>({from:to,to:p,lane:0,start:.39+.23*i/forks.length,stop:arrive}))];
    }
    if(targets&&targets.length!==n)return [];
    const out=[];
    for(let i=0;i<n;i++){
      const lane=n===1?0:2*i/(n-1)-1;
      out.push({from,to:targets?targets[i]:to,lane,start:0,stop:arrive});
    }
    return out;
  }

  // Paint in a local basis along the authorized segment. Width is independent
  // of range, and even the bright edge of a moving tip stops at the far plane.
  function draw(c,frame){
    const {cue,scale:s,seed=0,reduced=false,detail=1,clip}=frame;
    const {kind,phase}=cue,P=M.get(cue.material);
    const held=phase==='hold',t=held ? 1 : reduced ? .75 : frame.t;
    if(!P||!(s>0)||!Number.isFinite(s)||!Number.isFinite(t)||t<0||(!held&&t>=1)||
       !['cast','hit','miss','block','hold'].includes(phase))return;
    const segments=paths(frame);
    if(!segments.length)return;
    if(clip!==undefined&&(!Array.isArray(clip)||clip.length<3||clip.length>128||
       Array.from(clip).some(p=>!point(p))))return;
    const opacity=c.globalAlpha;
    const still=held||reduced;
    const fade=still?1:1-ease(clamp((t-.76)/.24));
    function alpha(a){c.globalAlpha=opacity*fade*clamp(a)}
    function fill(col,a=1){alpha(a);c.fillStyle=col;c.fill()}
    function stroke(col,w,a=1){alpha(a);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
    function jewel(x,y,r,h,col,a=1){
      c.beginPath();c.moveTo(x+r,y);c.lineTo(x,y-h);c.lineTo(x-r,y);c.lineTo(x,y+h);
      c.closePath();fill(col,a);
    }
    function halo(x,y,r,a){
      if(!detail||!(r>0))return;
      const g=c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,P.core);g.addColorStop(.24,P.light+'bf');
      g.addColorStop(.55,P.base+'6a');g.addColorStop(1,P.base+'00');
      c.beginPath();c.arc(x,y,r,0,TAU);fill(g,a);
    }
    function edge(x,y,r,aspect,col,w,a){
      c.beginPath();c.ellipse(x,y,r*aspect,r,0,0,TAU);stroke(col,w,a);
    }
    function pulse(){
      const a=still ? .68 : 1-.74*ease(clamp(t/.5)),r=still?8:6+7*sin(PI*clamp(t/.48));
      halo(0,0,r*2.5,a);
      edge(0,0,r,.4,P.dark,3,a);edge(0,0,r,.4,P.light,1.2,a);
      if(detail)edge(-2,0,r*1.35,.4,P.base,.95,a*.74);
      jewel(0,0,r*.65,r*.83,P.core,a);
    }
    function impact(d,at){
      if(held||t<at||!(phase==='hit'||phase==='block'))return;
      const u=reduced ? .36 : clamp((t-at)/(1-at));
      if(phase==='block'){
        // A transverse double rim signals interception even in grayscale.
        for(let i=0;i<2;i++){
          const r=14+6*u;
          c.beginPath();c.moveTo(d-3-i*4,-r);c.quadraticCurveTo(d-16-i*4,0,d-3-i*4,r);
          stroke(P.dark,4);stroke(i?P.light:P.core,1.8);
        }
        return;
      }
      const r=10+15*(1-(1-u)**2);
      halo(d,0,r*1.45,.92);
      edge(d,0,r,.58,P.light,1.2,.8*(1-u));
      const k=detail?7:3;
      for(let i=0;i<k;i++){
        const a=PI*(.5+(i+.1)/(k-.8)),length=r*(i%2 ? .57 : 1.07);
        c.beginPath();c.moveTo(d,0);c.lineTo(d+cos(a-.19)*length*.36,sin(a-.19)*length*.36);
        c.lineTo(d+cos(a)*length,sin(a)*length);
        c.lineTo(d+cos(a+.22)*length*.45,sin(a+.22)*length*.45);
        c.closePath();fill(i%2?P.light:P.core,.96-u*.48);
      }
      jewel(d,0,6,8,P.core);
    }
    function streak(width,opacity=1){
      if(detail)stroke(P.base,width*2.15,.20*opacity);
      stroke(P.dark,width+2,.78*opacity);stroke(P.base,width,opacity);
      stroke(P.light,width*.59,opacity);stroke(P.core,max(.9,width*.27),opacity);
    }
    function dart(d,lane,progress,u,i){
      const bow=min(kind==='missile'?38:11,d*.26);
      const lift=lane*bow+(kind==='missile'&&segments.length===1?-bow*.58:0);
      const height=x=>4*lift*x*(1-x);
      const last=phase==='miss' ? .87 : phase==='block'?max(.15,1-10/d):1;
      const head=progress*last,tail=still?0:max(0,head-.42+u*.44);
      if(tail>=head)return;
      const thin=segments.length>5 ? .72 : 1;
      // A tapered quadratic ribbon with a transparent wake.
      for(const [size,col,a] of [[6,P.base,.19],[3.5,P.dark,.85],[2.7,P.light,.95],[1.25,P.core,1]]){
        if(!detail&&size>4)continue;
        c.beginPath();c.moveTo(tail*d,height(tail));
        const mid=(tail+head)/2,y=2*height(mid)-(height(tail)+height(head))/2;
        c.quadraticCurveTo(mid*d,y-size*thin,head*d,height(head)-size*thin);
        c.lineTo(head*d,height(head)+size*thin);
        c.quadraticCurveTo(mid*d,y+size*thin,tail*d,height(tail));c.closePath();fill(col,a);
      }
      const x=head*d,y=height(head);
      halo(x,y,15*thin,.95);
      c.save();c.translate(x,y);c.rotate(Math.atan2(4*lift*(1-2*head),d));
      jewel(-3,0,11*thin,5*thin,P.base);jewel(-1,0,8*thin,3.3*thin,P.core);
      c.restore();
      if(detail>1&&segments.length<=4)for(let j=0;j<5;j++){
        const f=tail+(head-tail)*noise(seed+i,j),offset=(noise(seed+i,j+7)-.5)*15;
        jewel(f*d,height(f)+offset,2,1.1,P.light,.82);
      }
    }
    function beam(d,p){
      const x=d*p;
      if(!x)return;
      c.beginPath();c.moveTo(0,0);c.lineTo(x,0);streak(7,.94);
      // The weave repeats in world-independent units, never scales with length.
      if(detail){
        c.save();c.beginPath();c.rect(0,-11,x,22);c.clip();
        for(const side of [-1,1]){
          const dx=still?0:20*p;
          c.beginPath();c.moveTo(-40+dx,0);
          for(let i=-40+dx;i<x;i+=40){
            c.quadraticCurveTo(i+10,13*side,i+20,0);
            c.quadraticCurveTo(i+30,-13*side,i+40,0);
          }
          stroke(side===1?P.light:P.base,1.45,.92);
        }
        c.restore();
      }
      if(held)edge(d,0,8,.5,P.light,1.5,1);
    }
    function bolt(d,p,i){
      const n=max(3,min(24,Math.ceil(d/13))),a=min(8,d*.10);
      c.beginPath();c.moveTo(0,0);
      let previous=0;
      for(let j=1;j<=n;j++){
        const f=min(j/n,p),y=j===n?0:(noise(seed+91*i,j)-.5)*2*a*(j%2?1:.66);
        c.lineTo(d*f,previous+(y-previous)*(f*n-j+1));
        previous=y;
        if(f===p)break;
      }
      streak(i?3.4:5.2);
    }
    function front(d,p,u){
      if(p<=0)return;
      const wave=kind==='wave',x=p*d,r=min(42,d*.36);
      // The cone expands from its tip. A wave retains its breadth as it moves.
      const left=wave?max(0,x-49):0,top=wave?r:r*p;
      const g=c.createLinearGradient(left,0,x,0);
      g.addColorStop(0,P.base+'00');g.addColorStop(.70,P.base+'7c');g.addColorStop(1,P.light+'d0');
      c.beginPath();c.moveTo(left,wave?-r:0);c.lineTo(x,-top);
      c.lineTo(x,top);c.lineTo(left,wave?r:0);c.closePath();fill(g,.94);
      if(wave){
        for(let k=2;k>=0;k--){
          const lead=x-12*k;
          if(lead<=0)continue;
          c.beginPath();c.moveTo(lead-3,-top);
          for(let j=0;j<5;j++){
            const y=top*(j*.4-1);
            c.bezierCurveTo(lead+2,y+top*.07,lead-11,y+top*.28,lead-3,y+top*.4);
          }
          stroke(P.dark,5,.63);stroke(P.light,3,.91);stroke(P.core,1.2,.96);
        }
      }else{
        const jets=detail?9:5;
        for(let i=0;i<jets;i++){
          const k=2*i/(jets-1)-1,z=1-.16*noise(seed,i);
          c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(x*.5,top*k*.27,x*z,top*k);
          stroke(i%2?P.base:P.light,i%2?2.8:1.6,.86);
          jewel(x*z,top*k,4,2,P.core);
        }
      }
      if(detail>0)for(let i=0;i<(detail>1?20:9);i++){
        const v=noise(seed,i+20),reach=wave?x-v*min(x,36):x*(.36+v*.64);
        const y=(2*noise(seed,i+50)-1)*(wave?r:reach*r/d);
        jewel(reach,y,1+v*2.3,1.3,P.core,(1-u)*.87);
      }
    }

    c.save();
    try{
      if(clip){
        c.beginPath();c.moveTo(clip[0].x,clip[0].y);
        for(let i=1;i<clip.length;i++)c.lineTo(clip[i].x,clip[i].y);
        c.closePath();c.clip();
      }
      c.lineJoin='round';c.lineCap='round';
      for(let i=0;i<segments.length;i++){
        const {from,to,lane,start,stop}=segments[i];
        if(t<start)continue;
        const dx=to.x-from.x,dy=to.y-from.y,d=hypot(dx,dy)/s;
        if(!Number.isFinite(d)||d>8192)continue;
        const p=still?1:clamp((t-start)/(stop-start)),u=still?0:clamp((t-stop)/(1-stop));
        c.save();
        try{
          c.translate(from.x,from.y);c.rotate(Math.atan2(dy,dx));c.scale(s,s);
          c.beginPath();c.rect(-32,-80,d+32,160);c.clip();
          if(!i)pulse();
          if(d>.1){
            if(kind==='ray'||kind==='missile')dart(d,lane,p,u,i);
            else if(kind==='beam')beam(d,p);
            else if(kind==='arc')bolt(d,p,i);
            else front(d,p,u);
          }
          if(!segments.some((x,j)=>j<i&&x.to.x===to.x&&x.to.y===to.y))impact(d,stop);
        }finally{c.restore()}
      }
    }finally{c.restore();c.beginPath()}
  }
  return Object.freeze({draw,paths});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MagicDirected;
