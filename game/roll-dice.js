// Read-only presentation. The caller supplies the public, committed result.
// Orthographic projection of rigid convex meshes onto an ordinary 2D canvas.
var RollDice=(()=>{
 'use strict';
 const sizes=[4,6,8,10,12,20],meshes=new Map(),owners=new WeakMap();
 const scale=(v,k)=>v.map(x=>x*k),sub=(a,b)=>a.map((x,i)=>x-b[i]);
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const cross=([x,y,z],[u,v,w])=>[y*w-z*v,z*u-x*w,x*v-y*u];
 const unit=v=>scale(v,1/Math.hypot(...v));
 const mean=vs=>[0,1,2].map(i=>vs.reduce((n,v)=>n+v[i],0)/vs.length);
 const normal=(a,b,c)=>cross(sub(b,a),sub(c,a));
 const phi=(1+Math.sqrt(5))/2,pi=Math.PI;
 function vertices(sides){
   const vs=[],pair=[-1,1];
   if([4,6,12].includes(sides))
     for(const x of pair)for(const y of pair)for(const z of pair)
       if(sides!==4||x*y*z===1)vs.push([x,y,z]);
   if(sides===8)for(const a of pair)vs.push([a,0,0],[0,a,0],[0,0,a]);
   if(sides===12||sides===20)for(const i of pair)for(const j of pair){
     const x=sides===12?i/phi:i,y=j*phi;
     vs.push([0,x,y],[y,0,x],[x,y,0]);
   }
   if(sides===10){
     // Alternating ring heights put both kites' four corners on their planes.
     const c=Math.cos(pi/5),h=(1-c)/(1+c);
     vs.push([0,0,1],[0,0,-1]);
     for(let i=0;i<10;i++)vs.push([Math.cos(i*pi/5),Math.sin(i*pi/5),i%2?-h:h]);
     return vs.map(v=>scale(v,1/Math.hypot(1,h)));
   }
   return vs.map(unit);
 }
 function mesh(sides){
   if(meshes.has(sides))return meshes.get(sides);
   if(!sizes.includes(sides))return null;
   const points=vertices(sides),faces=[],done=new Set(),epsilon=1e-6;
   // Keep each supporting plane once. Order its coplanar vertices around
   // the outward normal. Each face gets a local basis for engraved type.
   for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)for(let k=j+1;k<points.length;k++){
     let n=normal(points[i],points[j],points[k]);
     if(Math.hypot(...n)<epsilon)continue;
     n=unit(n);
     if(dot(n,points[i])<0)n=scale(n,-1);
     const distance=dot(n,points[i]),offsets=points.map(p=>dot(n,p)-distance);
     if(offsets.some(d=>d>epsilon))continue;
     const ids=offsets.flatMap((d,l)=>Math.abs(d)<epsilon?[l]:[]),key=ids.join();
     if(done.has(key))continue;
     done.add(key);
     const center=mean(ids.map(l=>points[l]));
     const up=unit(sub(points[ids[0]],center)),right=cross(up,n);
     const angle=l=>Math.atan2(dot(points[l],up),dot(points[l],right));
     ids.sort((a,b)=>angle(a)-angle(b));
     faces.push({ids,center,n,up,right});
   }
   if(faces.length!==sides)throw Error('Unsupported die.');
   // Opposite faces add to sides + 1. A d4 reads the upper vertex,
   // repeated on the three adjoining faces, never its hidden base.
   let next=1;
   if(sides!==4)for(const f of faces)if(!f.value){
     f.value=next++;
     const opposite=faces.find(g=>dot(g.n,f.n)<-1+epsilon);
     opposite.value=sides+1-f.value;
   }
   const die={points,faces,sides};
   meshes.set(sides,die);
   return die;
 }
 function basis(die,value){
   const top=die.sides===4?null:die.faces.find(f=>f.value===value);
   const z=top?top.n:die.points[value-1],north=top?top.up:die.points[value%4];
   const x=unit(cross(north,z)),y=cross(z,x);
   return p=>[dot(x,p),dot(y,p),dot(z,p)];
 }
 function spin(axis,angle){
   const c=Math.cos(angle),s=Math.sin(angle);
   return v=>{
     const w=cross(axis,v),d=dot(axis,v)*(1-c);
     return v.map((x,i)=>c*x+s*w[i]+axis[i]*d);
   };
 }
 const tilt=.40,ct=Math.cos(tilt),st=Math.sin(tilt);
 const project=([x,y,z])=>[x,-ct*y-st*z];
 const view=[0,-st,ct],light=unit([-.46,.28,1]);
 const spacing=2.4,row=3.32,duration=1180;
 function frame(count){
   const cols=Math.min(3,count);
   return {cols,w:cols===3?7.55:5.35,h:row*Math.ceil(count/cols)};
 }
 function pose(d,index,slot,count,ms){
   const die=mesh(d.sides),home=basis(die,d.face),seed=index*71+d.sides*11+d.face*7;
   const axis=unit([Math.cos(seed),Math.sin(seed),.25+.21*Math.sin(seed*3)]);
   const t=Math.max(0,Math.min(1,(ms-slot*24)/1000));
   const a=.35,b=.64,c=.77;
   // Back-integrate angular travel from the recorded landing. Friction
   // reduces angular speed at each collision. The final rock damps to zero.
   function rotate(time){
     const angle=time<c?Math.max(0,a-time)*18+(b-Math.max(a,Math.min(time,b)))*9+
       (c-Math.max(time,b))*3.6:.11*Math.sin(3*pi*(time-c)/(1-c))*((1-time)/(1-c))**2;
     const turn=spin(axis,angle);
     return p=>turn(home(p));
   }
   const orient=rotate(t),points=die.points.map(orient);
   const support=ps=>-Math.min(...ps.map(p=>p[2]));
   const base=support(points);
   const impact=time=>support(die.points.map(rotate(time)));
   let z=base;
   // Between impacts the center follows a parabola. At contact use the
   // lowest actual rotated vertex, so no corner can pass through the felt.
   if(t<a)z=Math.max(base,impact(a)+12*(a*a-t*t));
   else if(t<c){
     const [lo,hi]=t<b?[a,b]:[b,c],u=(t-lo)/(hi-lo);
     z=Math.max(base,(1-u)*impact(lo)+u*impact(hi)+12*(t-lo)*(hi-t));
   }
   const {cols,w}=frame(count),r=Math.floor(slot/cols),used=Math.min(cols,count-r*cols);
   const x=w/2+(slot%cols-(used-1)/2)*spacing+.13*axis[1]*(1-t)**2;
   const y=r*row+2.14+.08*axis[0]*(1-t)**2;
   return {die,points,orient,x,y,z,base};
 }
 function polygon(ctx,points){
   ctx.beginPath();
   points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
   ctx.closePath();
 }
 function numeral(ctx,n,center,right,up,height,ink){
   const [x,y]=project(center),r=project(right),v=project(up);
   ctx.save();
   ctx.transform(r[0]*height/100,r[1]*height/100,-v[0]*height/100,-v[1]*height/100,x,y);
   ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.font='bold 100px Georgia,serif';
   ctx.fillStyle=ink;ctx.fillText(String(n),0,5,105);
   if(n===6||n===9)ctx.fillRect(-17,42,34,4);
   ctx.restore();
 }
 function drawDie(ctx,d,p){
   const {die,points,orient,x,y,z,base}=p;
   ctx.save();
   ctx.translate(x,y);
   const air=z-base;
   ctx.save();
   ctx.scale(1,.76);
   const radius=.95+.1*air;
   const shade=ctx.createRadialGradient(.06,.1,0,.06,.1,radius);
   shade.addColorStop(0,'rgba(0,5,8,'+(.86/(1+air))+')');
   shade.addColorStop(.7,'rgba(0,5,8,'+(.49/(1+air))+')');
   shade.addColorStop(1,'rgba(0,5,8,0)');
   ctx.fillStyle=shade;ctx.fillRect(-1.25,-1.25,2.5,2.5);
   ctx.restore();
   ctx.translate(0,-z*st);
   ctx.lineJoin='round';
   for(const f of die.faces){
     const n=orient(f.n),facing=dot(n,view);
     if(facing<=.001)continue;
     const corners=f.ids.map(i=>project(points[i])),center=orient(f.center),mid=project(center);
     const lit=Math.max(0,dot(n,light)),top=n[2]>.997;
     const hue=d.kept===false?210:die.sides===4?188:176;
     const sat=d.kept===false?10:61;
     const gradient=ctx.createLinearGradient(mid[0]-.42,mid[1]-.44,mid[0]+.42,mid[1]+.44);
     const l=9+lit*22;
     gradient.addColorStop(0,'hsl('+hue+','+sat+'%,'+(l+12)+'%)');
     gradient.addColorStop(1,'hsl('+(hue+14)+','+sat+'%,'+l+'%)');
     polygon(ctx,corners);ctx.fillStyle=gradient;ctx.fill();
     ctx.strokeStyle=lit>.58?'#edcd82':'#826536';ctx.lineWidth=.022;ctx.stroke();
     const inset=corners.map(([u,v])=>[u*.88+mid[0]*.12,v*.88+mid[1]*.12]);
     polygon(ctx,inset);ctx.strokeStyle='rgba(250,231,176,.28)';ctx.lineWidth=.009;ctx.stroke();
     ctx.save();ctx.clip();
     if(die.sides===4){
       for(const i of f.ids){
         const up=unit(sub(points[i],center)),right=cross(up,n);
         const at=center.map((v,k)=>v*.49+points[i][k]*.51);
         numeral(ctx,i+1,at,right,up,.39,points[i][2]>.99?'#fff3bc':'#aac9c7');
       }
     }else{
       const height={6:.87,8:.65,10:.58,12:.58,20:.46}[die.sides];
       numeral(ctx,f.value,center,orient(f.right),orient(f.up),height,
         top?'#fff3cf':facing<.5?'#98b1ae':'#e3d7af');
     }
     ctx.restore();
   }
   ctx.restore();
 }
 function paint(ctx,dice,ms,offset=0){
   const {w,h}=frame(dice.length);
   ctx.setTransform(ctx.canvas.width/w,0,0,ctx.canvas.height/h,0,0);
   ctx.clearRect(0,0,w,h);
   for(const [slot,d] of dice.entries())drawDie(ctx,d,pose(d,offset+slot,slot,dice.length,ms));
 }
 const make=(tag,cls,text)=>{
   const node=document.createElement(tag);node.className=cls;
   if(text!==undefined)node.textContent=text;
   return node;
 };
 function button(name){
   const b=make('button','rd-control',name);b.type='button';return b;
 }
 function mount(container,receipt,{reduced=false,onDone}={}){
   owners.get(container)?.dispose();
   const valid=receipt&&Number.isSafeInteger(receipt.total)&&Array.isArray(receipt.dice)&&
     receipt.dice.length>0&&receipt.dice.every(d=>d&&Number.isSafeInteger(d.sides)&&d.sides>0&&
       Number.isSafeInteger(d.face)&&d.face>=1&&d.face<=d.sides&&
       (d.kept===undefined||typeof d.kept==='boolean')&&
       (d.group===undefined||Number.isSafeInteger(d.group)&&d.group>=0))&&
     (receipt.modifier===undefined||Number.isSafeInteger(receipt.modifier));
   const dice=valid?receipt.dice.map(({sides,face,kept,group})=>({sides,face,kept,group})):[];
   const many=new Set(dice.map(d=>d.group)).size>1,kept=dice.some(d=>d.kept===false);
   const root=make('section','rd-result'),tray=make('div','rd-tray'),canvas=make('canvas','rd-canvas');
   root.setAttribute('aria-label','Dice result');tray.setAttribute('aria-hidden','true');
   const info=make('div','rd-info'),status=make('div','rd-value'),skipButton=button('Skip');
   status.setAttribute('role','status');status.setAttribute('aria-atomic','true');status.tabIndex=-1;
   const total=make('strong','rd-total',valid?'Total '+receipt.total:'Roll unavailable');
   const rows=make('div','rd-rows');
   const pages=Math.ceil(dice.length/6);
   for(const d of dice){
     const group=many&&d.group!==undefined?'Group '+(d.group+1)+' · ':'';
     const pick=kept?(d.kept===false?' · Discarded':' · Kept'):'';
     rows.append(make('span','rd-face'+(d.kept===false?' rd-out':''),group+'d'+d.sides+' · '+d.face+pick));
   }
   if(valid&&receipt.modifier!==undefined){
     const n=receipt.modifier;
     rows.append(make('span','rd-mod','Modifier '+(n>0?'+':'')+n));
   }
   const nav=make('div','rd-nav'),prev=button('Previous'),next=button('Next'),caption=make('span','rd-page');
   nav.append(prev,caption,next);nav.hidden=pages<=1;nav.style.visibility='hidden';
   const summary=make('div','rd-summary');
   summary.append(total,rows);
   const note=make('span','rd-note','Read the d4 at the top point.');
   if(dice.some(d=>d.sides===4))summary.append(note);
   // Reserve the final wrapping height without putting results in the live region yet.
   summary.style.visibility='hidden';
   tray.append(canvas);info.append(summary,status,skipButton);
   root.append(tray,nav,info);container.replaceChildren(root);
   let page=0,ctx=null,raf=null,start=null,disposed=false,done=false;
   const media=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
   function stop(){
     if(raf!==null)cancelAnimationFrame(raf);
     raf=null;
   }
   function draw(ms){
     const count=Math.min(6,dice.length-6*page),{w,h}=frame(count);
     const width=720,height=Math.round(width*h/w);
     if(canvas.width!==width||canvas.height!==height){
       canvas.width=width;canvas.height=height;
     }
     paint(ctx,dice.slice(page*6,page*6+6),ms,page*6);
   }
   function picture(){
     if(!ctx)return;
     try{
       draw(duration);
       nav.style.visibility='';
       caption.textContent=(page+1)+' / '+pages;
       prev.disabled=page===0;next.disabled=page===pages-1;
     }catch{ctx=null;tray.hidden=nav.hidden=true}
   }
   function skip(){
     if(done||disposed)return;
     done=true;stop();picture();
     const focused=document.activeElement===skipButton;
     skipButton.hidden=true;
     if(!ctx)note.remove();
     summary.style.visibility='';
     status.replaceChildren(summary);
     if(focused)status.focus({preventScroll:true});
     if(typeof onDone==='function')queueMicrotask(()=>{if(!disposed)onDone()});
   }
   function fallback(){
     if(disposed)return;
     ctx=null;tray.hidden=nav.hidden=true;note.remove();skip();
   }
   function tick(now){
     if(disposed||done)return;
     start??=now;
     const ms=now-start;
     if(ms>=duration||document.hidden||media?.matches)return skip();
     try{draw(ms);raf=requestAnimationFrame(tick)}catch{fallback()}
   }
   const motion=()=>{if(document.hidden||media?.matches)skip()};
   function dispose(){
     if(disposed)return;
     disposed=true;stop();
     document.removeEventListener('visibilitychange',motion);
     media?.removeEventListener?.('change',motion);
     canvas.removeEventListener('contextlost',fallback);
     skipButton.onclick=prev.onclick=next.onclick=null;
     if(owners.get(container)===api)owners.delete(container);
     root.remove();canvas.width=canvas.height=0;ctx=null;
   }
   const api=Object.freeze({skip,dispose});
   owners.set(container,api);
   skipButton.onclick=skip;
   prev.onclick=()=>{if(page>0){page--;picture()}};
   next.onclick=()=>{if(page+1<pages){page++;picture()}};
   canvas.addEventListener('contextlost',fallback);
   document.addEventListener('visibilitychange',motion);
   media?.addEventListener?.('change',motion);
   try{
     if(valid&&dice.length<=24&&dice.every(d=>sizes.includes(d.sides)))ctx=canvas.getContext('2d');
     if(!ctx)fallback();
     else if(reduced||media?.matches||document.hidden)skip();
     else{draw(0);raf=requestAnimationFrame(tick)}
   }catch{fallback()}
   return api;
 }
 // The public mount has no handle to gameplay or random sources.
 return Object.freeze({mount});
})();
if(typeof module!=='undefined')module.exports=RollDice;
