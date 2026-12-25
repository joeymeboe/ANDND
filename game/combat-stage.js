// Combat has its own tactical grid. It never supplies exploration coordinates
// or creates commands. Only buttons for the current reader's offers can move.
const CombatStage=(()=>{
 'use strict';
 const key=(x,y)=>x+','+y;
 const feet=({q,r})=>[q+.5,r+.5,.025];
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
 const initialYaw=-.51,initialTilt=1.01;
 const ink=0x30202a,brass=0xe1ac61;
 // Locally generated scenery outside the board is just a frame. No openings,
 // interactive objects, collision rules or extra squares come from this mesh.
 function diorama(cells,units,moves,active,grid,[x0,y0,x1,y1]){
   const o={v:1,xyz:[],rgb:[],tri:[],cuts:[[0,1],[1,0]],lights:[],points:units.map(feet)};
   const vertices=new Map(),palette=new Map();
   let cut=-1;
   function poly(color,...points){
     if(!palette.has(color))palette.set(color,o.rgb.push([color>>16,color>>8&255,color&255])-1);
     const indices=points.map(p=>{
       const k=p.join();
       if(!vertices.has(k))vertices.set(k,o.xyz.push(p)-1);
       return vertices.get(k);
     });
     for(let i=2;i<indices.length;i++)o.tri.push([indices[0],indices[i-1],indices[i],palette.get(color),cut]);
   }
   function join(color,row,next){
     for(let i=0;i<row.length;i++){
       const j=(i+1)%row.length;
       poly(color,row[i],row[j],next[j],next[i]);
     }
   }
   function rect(x,y,z,w,d,c){
     const row=[[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]];
     poly(c,...row);return row;
   }
   function box(x,y,z,w,d,h,c){
     const row=rect(x,y,z+h,w,d,c);
     join(c,row.map(([a,b])=>[a,b,z]),row);
   }
   function loop(x,y,z,w,d,n=8){
     return Array.from({length:n},(_,i)=>{
       const a=(i+.5)*2*Math.PI/n;
       return [x+Math.cos(a)*w,y+Math.sin(a)*d,z];
     });
   }
   function facet(c,x,y,z,w,d,h,taper=.6){
     const a=loop(x,y,z,w,d),b=loop(x,y,z+h,w*taper,d*taper);
     join(c,a,b);poly(c,...b);
   }
   const W=x1-x0,H=y1-y0;
   // Keep the wood grain continuous across the actual tile boundaries.
   const oak=[0x996443,0x925f42,0xa06d49,0x865538,0x985f3f];
   for(const [x,y] of cells){
     const offered=moves.has(key(x,y)),enemy=units.some(u=>u.q===x&&u.r===y&&u.side==='enemy');
     const tint=enemy?[0x9a5144,0x9d594f]:grid&&offered?[0x52766a,0x55796d]:oak;
     box(x,y,-.21,1,1,.21,ink);
     for(let i=0;i<5;i++)rect(x,y+.2*i,.002,.995,.193,tint[(x-x0+3*(y-y0)+i)%tint.length]);
     if(grid||enemy){
       const tone=enemy?0xff8871:offered?0x8df4ce:0xc49c6d,d=offered||enemy ? .018 : .009;
       for(const end of [0,1-d]){
         rect(x+end,y,.006,d,1,tone);
         rect(x,y+end,.006,1,d,tone);
       }
     }
   }
   // The small closed landing has broad trim, rear walls with panelling,
   // and a runner on the outside edge. Sparse boards keep their silhouette.
   if(W*H===cells.length){
     const l=x0-.65,t=y0-.65,w=W+1.3,d=H+1.3;
     box(l,t,-.25,w,d,.24,0x512f27);
     for(let i=0;i<d/.2;i++)rect(l,t+i*.2,-.006,w,Math.min(d-i*.2,.193),oak[i%5]);
     rect(x1+.08,t,.004,.49,d,0x702637);
     for(const x of [x1+.12,x1+.52])rect(x,t,.006,.014,d,brass);
     for(let y=t+.2;y<t+d-.1;y+=.38){
       const x=x1+.32;
       poly(0xb77843,[x-.066,y,.006],[x,y-.106,.006],[x+.066,y,.006],[x,y+.106,.006]);
     }
     for(const side of [0,1]){
       cut=side;
       const width=side?d:w;
       const beam=(u,z,a,b,depth,c)=>side?box(l,t+u,z,depth,a,b,c):box(l+u,t,z,a,depth,b,c);
       beam(0,0,width,1.84,.105,0x63392b);
       for(const z of [0,.14,1.66,1.81])beam(0,z,width,.065,.18,0x885135);
       beam(0,.19,width,.018,.19,brass);
       const count=Math.ceil(width/.9);
       for(let i=0;i<=count;i++)beam(i*(width-.064)/count,.2,.064,1.465,.14,0x85492f);
     }
     cut=0;
     const mid=l+w/2;
     box(mid-.53,t+.135,.55,1.06,.045,.88,brass);
     box(mid-.49,t+.18,.59,.98,.02,.8,ink);
     box(mid-.45,t+.20,.63,.90,.01,.72,0x586576);
     for(const [h,c] of [[1.19,0xb89c74],[1.04,0x3d454b],[.86,0x283039]]){
       const y=t+.246-.024*h;
       const ridge=[[-.45,-.18],[-.14,-.08],[.06,0],[.32,-.18],[.45,-.1]];
       for(let i=1;i<ridge.length;i++){
         const [x,z]=ridge[i-1],[a,b]=ridge[i];
         poly(c,[mid+x,y,.63],[mid+x,y,h+z],[mid+a,y,h+b],[mid+a,y,.63]);
       }
     }
     for(const x of [l+.36,l+w-.36]){
       box(x-.065,t+.12,.71,.13,.075,.56,ink);
       box(x-.04,t+.195,.85,.08,.21,.06,brass);
       for(const dx of [-.073,.073]){
         facet(brass,x+dx,t+.33,.89,.047,.047,.095,1.35);
         facet(0xffde8f,x+dx,t+.33,.99,.038,.038,.176,1);
         facet(0xfff5a3,x+dx,t+.33,1.17,.039,.039,.124,.05);
       }
       o.lights.push([x,t+.38,1.24,2.15,1]);
     }
     cut=-1;
     for(const x of [l,l+.45,l+.9])box(x,y1+.44,0,.088,.1,.54,0x774029);
     box(l-.04,y1+.42,.54,1.06,.14,.08,0xa55f39);
   }
   for(const unit of units){
     const [x,y]=feet(unit),foe=unit.side==='enemy';
     const color=unit.id===active?0xffda76:foe?0xff7968:0x86f0ce;
     poly(0x55382e,...loop(x,y,.011,.388,.388,32));
     join(0x23202a,loop(x,y,.013,.36,.36,32),loop(x,y,.013,.466,.466,32));
     join(color,loop(x,y,.015,.386,.386,32),loop(x,y,.015,.447,.447,32));
     if(!foe)continue;
     // Faceted suit of animated armor. The measured House board has one
     // guardian. Unlocated enemy groups get a separate emblem below.
     const steel=0x717382,iron=0x44424e,edge=0xb5ac9c;
     for(const s of [-1,1]){
       const foot=x+s*.154;
       facet(iron,foot,y+.024,.022,.135,.19,.14,.82);
       facet(steel,foot,y,.15,.11,.12,.26,1.08);
       facet(iron,foot,y+.042,.34,.14,.14,.13,.85);
       facet(iron,foot,y,.44,.105,.11,.24,1.08);
       facet(iron,x+s*.34,y+.09,.56,.10,.129,.32,.82);
       facet(steel,x+s*.34,y+.036,.81,.126,.142,.27,.85);
       facet(edge,x+s*.31,y,.98,.185,.193,.038,1);
       facet(steel,x+s*.31,y,1,.18,.19,.174,.6);
     }
     facet(iron,x,y,.53,.31,.23,.22,.76);
     facet(edge,x,y,.715,.249,.181,.041,1.03);
     facet(steel,x,y,.76,.25,.196,.298,1.34);
     facet(iron,x,y,1.06,.31,.234,.102,.57);
     facet(iron,x,y+.015,1.13,.183,.18,.17,1.22);
     facet(0x301e28,x,y+.015,1.285,.23,.22,.075,1);
     facet(0xff6141,x+.01,y+.041,1.298,.245,.23,.047,1);
     facet(steel,x,y+.013,1.343,.26,.25,.153,.63);
     facet(0x9794a2,x,y,1.496,.163,.156,.072,.16);
   }
   return o;
 }
 function mount(host,{v,select,move,models,camera={}}){
   const {combat}=v,cells=combat.grid?.cells,board=!!cells?.length;
   const squares=new Set(cells?.map(p=>key(...p)));
   const units=combat.units.filter(u=>!board||squares.has(key(u.q,u.r)));
   const enemy=units.find(u=>u.side==='enemy');
   const model=u=>models?.[u.id===v.actor?0:1]||
     (typeof HeroAppearance!=='undefined'?HeroAppearance.resolve(u.role):null);
   const root=document.createElement('div');
   root.className=board?'cs-stage':'cs-stage cs-grouped';
   root.setAttribute('role','group');
   root.setAttribute('aria-label',board?'Combat map. Drag to rotate. Pinch to zoom.':'Opposing sides');
   const canvas=document.createElement('canvas');
   canvas.setAttribute('aria-hidden','true');
   if(board)root.append(canvas);
   host.append(root);
   const buttons=new Map(),moves=new Map(),commands=new Map(v.actions.map(a=>[a.id,a.label]));
   const events=new AbortController(),fingers=new Map();
   let dead=false,drag=false,orbit=null,observer,request,show=camera.grid!==false,flat=false;
   function button(label,cls,press){
     const b=document.createElement('button');
     b.type='button';b.className=cls;
     b.setAttribute('aria-label',label);
     b.onclick=e=>{
       if(dead||!root.isConnected||(e.detail&&drag))return;
       press();
     };
     root.append(b);
     return b;
   }
   for(const u of units){
     const b=button(u.name,'cs-unit',()=>select(u.id));
     b.dataset.unit=u.id;
     if(u.id===combat.active)b.setAttribute('aria-current','true');
     if(u.side==='enemy')b.classList.add('cs-foe');
     buttons.set(u.id,b);
   }
   function highlight(id){
     for(const [unit,b] of buttons)b.setAttribute('aria-pressed',String(id===unit));
   }
   function dispose(){
     if(dead)return;
     if(board)Object.assign(camera,{yaw,tilt,zoom,grid:show});
     dead=true;events.abort();fingers.clear();observer?.disconnect();
     cancelAnimationFrame(request);orbit?.dispose();orbit=null;
     for(const b of root.querySelectorAll('button'))b.onclick=null;
     root.remove();
   }
   function illustrate(){
     const faces=[];
     for(const u of units){
       const face=document.createElement('span');
       face.setAttribute('aria-hidden','true');
       if(u.side==='enemy'&&typeof CombatTracker!=='undefined')face.innerHTML=CombatTracker.foeIcon(u);
       else{
         face.textContent=Array.from(u.name)[0]||'?';
         if(model(u))faces.push({face,model:model(u)});
       }
       buttons.get(u.id).append(face);
     }
     if(typeof CombatTracker!=='undefined')CombatTracker.illustrate(faces);
   }
   if(!board){
     // A heraldic face-off rather than artificial distance or enemy count.
     const sides=document.createElement('div');
     sides.className='cs-side';
     for(const u of units)if(u.side==='party')sides.append(buttons.get(u.id));
     const divide=document.createElement('span');
     divide.className='cs-divider';divide.setAttribute('aria-hidden','true');
     root.append(divide,sides);illustrate();
     return {highlight,dispose};
   }
   if(!v.pending)for(const {q,r,id} of combat.moves){
     const k=key(q,r);
     if(!squares.has(k)||!commands.has(id)||moves.has(k))continue;
     const b=button(commands.get(id)||'Move to '+q+', '+r,'cs-move',()=>move(id));
     b.dataset.cell=k;
     moves.set(k,{q,r,b});
   }
   const poses=units.filter(u=>u.side==='party').map(u=>({
     position:feet(u),stride:0,phase:0,model:model(u),
     yaw:enemy?Math.atan2(enemy.q-u.q,u.r-enemy.r):Math.PI-.4
   }));
   const xs=cells.map(p=>p[0]),ys=cells.map(p=>p[1]);
   const x0=Math.min(...xs),y0=Math.min(...ys),x1=Math.max(...xs)+1,y1=Math.max(...ys)+1;
   const W=x1-x0,H=y1-y0,mid=[x0+W/2,y0+H/2,.64];
   // Fit the opening view once. Reuse that reference for every angle so
   // only a pinch, reset or viewport resize changes pixels per square.
   const rightX=Math.abs(Math.cos(initialYaw)),rightY=Math.abs(Math.sin(initialYaw));
   const fitWidth=W*rightX+H*rightY+1.4;
   const fitHeight=(W*rightY+H*rightX)*Math.sin(initialTilt)+1.55*Math.cos(initialTilt)+1.18;
   let yaw,tilt,zoom,scene;
   const pen=canvas.getContext('2d');
   function paint(){
     if(dead)return;
     const w=root.clientWidth,h=root.clientHeight;
     if(!w||!h)return;
     const ratio=Math.min(2,window.devicePixelRatio||1,2048/w,2048/h);
     const width=Math.round(w*ratio),height=Math.round(h*ratio);
     if(canvas.width!==width)canvas.width=width;
     if(canvas.height!==height)canvas.height=height;
     let project,scale;
     if(!flat)try{
       if(!orbit){
         scene=diorama(cells,units,moves,combat.active,show,[x0,y0,x1,y1]);
         orbit=RoomOrbit.create(scene,width,height);
       }else orbit.resize(width,height);
       scale=zoom*Math.min(w/fitWidth,h/fitHeight);
       orbit.track(mid,{scale:scale*ratio,yaw,tilt});
       if(!orbit.draw(pen,poses)&&poses.length)throw Error('Missing miniatures');
       project=p=>orbit.project(p).map(x=>x/ratio);
       // Gentle bloom at each visible flame. The rear panel is cut away
       // when the player rotates the board behind it.
       if(Math.cos(yaw)>0)for(const [x,y,z] of scene.lights){
         const [a,b]=orbit.project([x,y,z]),r=scale*ratio*.62;
         const gradient=pen.createRadialGradient(a,b,0,a,b,r);
         gradient.addColorStop(0,'#fff1aecc');
         gradient.addColorStop(.2,'#ffb13772');
         gradient.addColorStop(1,'#ff7c1100');
         pen.fillStyle=gradient;pen.fillRect(a-r,b-r,r*2,r*2);
       }
     }catch{
       orbit?.dispose();orbit=null;flat=true;root.classList.add('cs-flat');illustrate();
     }
     if(flat){
       // Keep the same cells, commands and party after WebGL loss.
       scale=Math.min(w/(W+1),h/(H+.65));
       project=([q,r])=>[w/2+(q-mid[0])*scale,h/2+(r-mid[1])*scale];
       pen.setTransform(ratio,0,0,ratio,0,0);pen.clearRect(0,0,w,h);
       for(const [q,r] of cells){
         const [x,y]=project([q,r]);
         const open=moves.has(key(q,r));
         pen.fillStyle=open&&show?'#375956':'#704936';
         pen.fillRect(x,y,scale,scale);
         for(let i=0;i<5;i++){
           pen.fillStyle=i%2?'#ffe0a615':'#28110c29';
           pen.fillRect(x,y+i*scale/5,scale,.192*scale);
         }
         pen.strokeStyle=open&&show?'#92ead5':'#36271f';
         pen.strokeRect(x,y,scale,scale);
       }
     }
     for(const {q,r,b} of moves.values()){
       // Native button hit regions follow the same projected corners as the
       // painted surface. The transparent bounding box outside is inert.
       const ps=[[0,0],[1,0],[1,1],[0,1]].map(([i,j])=>project([q+i,r+j,.006]));
       const X=ps.map(p=>p[0]),Y=ps.map(p=>p[1]),x=Math.min(...X),y=Math.min(...Y);
       Object.assign(b.style,{left:x+'px',top:y+'px',width:Math.max(...X)-x+'px',
         height:Math.max(...Y)-y+'px',
         clipPath:'polygon('+ps.map(([a,d])=>(a-x)+'px '+(d-y)+'px').join(',')+')'});
     }
     for(const u of units){
       const b=buttons.get(u.id),[x,y]=project(feet(u));
       const size=scale*(flat ? .76 : .84),head=flat?size/2:scale*(1.54*Math.cos(tilt)+.15);
       Object.assign(b.style,{left:x-size/2+'px',top:y-head+'px',width:size+'px',
         height:head+(flat?size/2:scale*.25)+'px',zIndex:String(2+Math.round(y+h))});
     }
   }
   function redraw(){cancelAnimationFrame(request);request=requestAnimationFrame(paint)}
   function reset(){yaw=initialYaw;tilt=initialTilt;zoom=1;paint()}
   function toggleGrid(){
     show=!show;
     orbit?.dispose();orbit=null;
     paint();return show;
   }
   // All tracking is local to this view. Crossing the drag threshold or
   // adding a second finger suppresses the corresponding touch click.
   const on=(type,f)=>root.addEventListener(type,f,{signal:events.signal});
   on('pointerdown',e=>{
     if(e.button!==0)return;
     drag=fingers.size>0;
     fingers.set(e.pointerId,[e.clientX,e.clientY]);
   });
   on('pointermove',e=>{
     const p=fingers.get(e.pointerId);
     if(!p||flat)return;
     const x=e.clientX,y=e.clientY,dx=x-p[0],dy=y-p[1];
     if(!drag&&Math.hypot(dx,dy)<7)return;
     drag=true;
     root.setPointerCapture(e.pointerId);
     const other=[...fingers.values()].find(q=>q!==p);
     if(other){
       const distance=(x,y)=>Math.max(10,Math.hypot(x-other[0],y-other[1]));
       zoom=clamp(zoom*distance(x,y)/distance(...p),.78,1.55);
     }else{
       yaw+=dx*2*Math.PI/root.clientWidth;
       tilt=clamp(tilt+dy/root.clientHeight,.84,1.3);
     }
     fingers.set(e.pointerId,[x,y]);redraw();
   });
   for(const event of ['pointerup','pointercancel','pointerleave'])on(event,e=>fingers.delete(e.pointerId));
   observer=new ResizeObserver(redraw);observer.observe(root);
   if(Number.isFinite(camera.yaw)){
     ({yaw,tilt,zoom}=camera);
     paint();
   }else reset();
   return {highlight,dispose,reset,toggleGrid};
 }
 return Object.freeze({mount});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=CombatStage;
