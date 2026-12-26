// Read-only orthographic model of the player's observations. A camera, a save,
// a map document and a command writer are deliberately absent from this API.
const ContextMap=(()=>{
 'use strict';
 const key=p=>p.q+','+p.r, bound=(v,min,max)=>Math.max(min,Math.min(max,v));
 const defined=v=>v!==undefined&&v!==null;
 const check=v=>{if(!v)throw new TypeError('Invalid minimap observation')};
 const id=v=>(typeof v==='string'&&v.length>0&&v.length<=128)||Number.isSafeInteger(v);
 const name=v=>typeof v==='string'&&v.trim().length>0&&v.length<=128;
 const text=s=>typeof s==='string'&&s.trim()&&s.length<=256&&!/[\0-\x1f\x7f]/.test(s);
 const point=v=>[v.q,v.r].every(x=>Number.isInteger(x)&&Math.abs(x)<=8192);
 const visible=v=>v&&!v.hidden&&!v.secret&&!v.disabled&&v.visible!==false&&v.discovered!==false;
 const compass=['north','northeast','east','southeast','south','southwest','west','northwest'];
 // The local transport certifies exact permutations. Projection depth
 // depends on coordinates, so the old sorted order is still valid.
 const ids=new WeakMap();
 function identity(cells){
   if(!ids.has(cells))ids.set(cells,{});
   return ids.get(cells);
 }
 function reordered(cells,priorCells){ids.set(cells,identity(priorCells))}
 function read(source,prior){
   const {active:a,floor,revision}=source;
   check(Number.isSafeInteger(revision)&&revision>=0&&Array.isArray(source.floors)&&source.floors.length<=64);
   check(visible(a)&&point(a)&&name(a.name)&&(!defined(a.facing)||Number.isFinite(a.facing)));
   const active={name:a.name,q:a.q,r:a.r,facing:defined(a.facing)?(a.facing%360+360)%360:null};
   const floors=new Map();
   let total=0;
   for(const row of source.floors.filter(visible)){
     check(id(row.id)&&!floors.has(row.id)&&name(row.name)&&Array.isArray(row.cells)&&Array.isArray(row.links));
     const checked=prior?.floors?.get(row.id);
     const cached=checked?.input===identity(row.cells);
     const cells=cached?checked.cells:new Map(),links=[],used=new Set();
     check(row.cells.length<=4096&&row.links.length<=64&&(total+=row.cells.length)<=16384);
     if(!cached)for(const p of row.cells.filter(visible)){
       const {q,r,wall=false,height=0}=p;
       check(point(p)&&!cells.has(key(p))&&typeof wall==='boolean'&&Number.isFinite(height)&&Math.abs(height)<=64);
       cells.set(key(p),{q,r,wall,height});
     }
     if(!cells.size)continue;
     for(const p of row.links.filter(visible)){
       const cell=cells.get(key(p));
       if(!cell||cell.wall)continue;
       check(point(p)&&id(p.id)&&!used.has(p.id)&&['door','up','down'].includes(p.kind));
       check(!defined(p.label)||text(p.label));
       used.add(p.id);
       links.push({q:p.q,r:p.r,id:p.id,kind:p.kind,label:p.label,locked:!!p.locked,
         passive:!!p.passive||p.available===false,to:p.to});
     }
     floors.set(row.id,{id:row.id,name:row.name,cells,links,input:identity(row.cells),order:cached?checked.order:undefined});
   }
   // A destination becomes a label only when the caller also supplied a
   // disclosed floor. A known approach can exist before the first crossing.
   for(const level of floors.values())for(const edge of level.links){
     edge.dest=floors.get(edge.to)?.name; delete edge.to;
   }
   const here=floors.get(floor)?.cells.get(key(active));
   check(here&&!here.wall);
   return {active,floor,revision,floors};
 }
 function heading(a){
   return a.name+(a.facing===null?'':' · Facing '+compass[Math.round(a.facing/45)%8]);
 }
 function position(a){
   return 'Square '+a.q+', '+a.r;
 }
 function readTrail({visits,exits,byFloor}){
   const list=(a,min,max)=>Array.isArray(a)&&a.length>=min&&a.length<=max&&Array.from(a).every(text);
   check(list(visits,1,5)&&list(exits,0,64));
   const trail={visits:visits.slice(),exits:exits.slice()};
   if(byFloor!==undefined){
     const {here,other}=byFloor;
     check(list(here,1,64)&&list(other,1,64)&&here.at(-1)===visits.at(-1));
     trail.byFloor={here:here.slice(),other:other.slice()};
   }
   return trail;
 }
 function label(link){
   const verb=link.kind==='door'?'Door':link.kind==='up'?'Stairs up':'Stairs down';
   const action=link.label??(verb+(link.dest?' · '+link.dest:''));
   return action+(link.locked?' · Locked':'');
 }
 // Look along open runs through observed squares only. A long thin landing
 // should frame more tightly than an open hall of the same length.
 function radius(level,a){
   const run=(x,y)=>{
     let n=0;
     for(;n<7;n++){
       const c=level.cells.get((a.q+x*(n+1))+','+(a.r+y*(n+1)));
       if(!c||c.wall)break;
     }
     return n;
   };
   const w=1+run(-1,0)+run(1,0),h=1+run(0,-1)+run(0,1);
   const stair=level.links.some(l=>l.kind!=='door'&&Math.max(Math.abs(l.q-a.q),Math.abs(l.r-a.r))<=1);
   return stair?2.45:bound(1.1+Math.sqrt(w*h)*.54,2.75,6.4);
 }
 // Project actual 3D top and side faces in back-to-front order. The
 // miniature has its own bearing. Its projection never reads Board3D.
 const angle=Math.PI/8,cs=Math.cos(angle),sn=Math.sin(angle),pitch=.72,rise=Math.sqrt(1-pitch*pitch);
 const xy=(q,r,z=0)=>[cs*q-sn*r,(sn*q+cs*r)*pitch-rise*z];
 const depth=c=>c.q*sn+c.r*cs;
 const ratio=()=>bound(window.devicePixelRatio||1,1,2);
 const sized=(canvas,w,h,dpr)=>canvas.width===Math.round(w*dpr)&&canvas.height===Math.round(h*dpr);
 function paint(canvas,level,actor,small){
   const width=canvas.clientWidth,height=canvas.clientHeight;
   if(!width||!height)return [];
   // The header has a very small bitmap beside a busy 3D canvas. Prefer
   // CPU rasterization for this preview to avoid stalling the first board.
   // Keep the large, on-demand chart on the browser's default path.
   const dpr=ratio(),g=small?canvas.getContext('2d',{willReadFrequently:true}):canvas.getContext('2d');
   if(sized(canvas,width,height,dpr)){
     g.resetTransform();
     g.clearRect(0,0,canvas.width,canvas.height);
   }else{
     canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
   }
   g.scale(dpr,dpr);g.lineJoin='round';g.lineCap='round';
   const who=actor&&level.cells.get(key(actor));
   // The compact view needs only the local slice, even on tall decks.
   const field=small?radius(level,actor):0;
   const cells=[];
   let lowX=Infinity,lowY=Infinity,highX=-Infinity,highY=-Infinity;
   // Order belongs to this one filtered observation and never depends on
   // facing. Untouched floors allocate no additional drawing order.
   const order=level.order??=Array.from(level.cells.values()).sort((a,b)=>depth(a)-depth(b));
   for(const c of order){
     if(small&&Math.max(Math.abs(c.q-who.q),Math.abs(c.r-who.r))>=field*3+Math.abs(c.height-who.height)+2)continue;
     cells.push(c);
     const [x,y]=xy(c.q,c.r,c.height);
     lowX=Math.min(lowX,x-.72);highX=Math.max(highX,x+.72);
     lowY=Math.min(lowY,y-(c.wall?1.16:.56));highY=Math.max(highY,y+.85);
   }
   const scale=small?Math.min(width/(field*2),height/(field*1.45)):
     Math.min(56,Math.max(1,width-68)/(highX-lowX),Math.max(1,height-58)/(highY-lowY));
   let midX=(lowX+highX)/2,midY=(lowY+highY)/2;
   if(small){
     const [x,y]=xy(who.q,who.r,who.height);
     // Let the floor fill empty space beside a wall without ever clipping
     // the facing marker. Prefer the actor's position on wide views.
     const follow=(size,lo,hi,u)=>{
       const half=size/(2*scale),shift=Math.max(0,half-11/scale);
       const v=hi-lo<=2*half?(lo+hi)/2:bound(u,lo+half,hi-half);
       return bound(v,u-shift,u+shift);
     };
     midX=follow(width,lowX,highX,x);midY=follow(height,lowY,highY,y);
   }
   const project=(q,r,z)=>{
     const [x,y]=xy(q,r,z);
     return [width*.5+(x-midX)*scale,height*.5+(y-midY)*scale];
   };
   function polygon(points,fill,edge,line=1){
     g.beginPath();
     for(const [x,y] of points)g.lineTo(x,y);
     g.closePath();g.fillStyle=fill;g.fill();
     if(edge){g.lineWidth=line;g.strokeStyle=edge;g.stroke()}
   }
   const ring=(q,r,z,size=.5)=>[[-size,-size],[size,-size],[size,size],[-size,size]]
     .map(([dx,dy])=>project(q+dx,r+dy,z));
   const ink=small?'#132c36':'#183945';
   const pos=actor&&project(who.q,who.r,who.height);
   for(const c of cells){
     const {q,r,height:z,wall}=c,[u,v]=project(q,r,z);
     if(u<-scale||v< -scale||u>width+scale||v>height+scale*2)continue;
     const cut=wall&&who&&depth(c)>depth(who)&&Math.abs(u-pos[0])<scale*1.25&&v-pos[1]<scale*1.85;
     const top=ring(q,r,z+(wall?(cut?.18:.86):0)),base=ring(q,r,z-.36);
     if(cut)g.globalAlpha=.48;
     polygon([top[2],top[3],base[3],base[2]],wall?'#735d43':'#244555',ink,.75);
     polygon([top[1],top[2],base[2],base[1]],wall?'#493d37':'#192e3d',ink,.75);
     polygon(top,wall?(cut?'#a38e6e':'#e2c99c'):(q+r)%2?'#668891':'#73969d',ink,small?.48:.9);
     if(wall&&!cut&&!small)polygon(ring(q,r,z+.86,.39),'#c3ae87','#f6dfb4',.8);
     if(cut)g.globalAlpha=1;
   }
   function disc(x,y,r,fill,stroke,line=1){
     g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();
     if(stroke){g.strokeStyle=stroke;g.lineWidth=line;g.stroke()}
   }
   function line(x,y,X,Y,style,n=1){
     g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.strokeStyle=style;g.lineWidth=n;g.stroke();
   }
   const hits=[];
   for(const edge of level.links){
     const c=level.cells.get(key(edge)),[x,y]=project(c.q,c.r,c.height);
     if(small&&(x<0||x>width||y<0||y>height))continue;
     const size=small?5:13;
     let X=x,Y=y;
     const margin=small?size+1:22;
     const available=(u,v)=>u>=margin&&v>=margin&&u<=width-margin&&v<=height-margin&&
       (small||u<=width-52||v>=67)&&
       (!pos||Math.hypot(u-pos[0],v-pos[1])>(small?12:31))&&
       !hits.some(h=>Math.abs(h.x-u)<(small?12:44)&&Math.abs(h.y-v)<(small?12:44));
     if(!available(X,Y)){
       const gap=small?14:37;
       const place=[[1,0],[-1,0],[0,-1],[0,1],[1,-1],[-1,1],[-1,-1],[1,1]]
         .map(([dx,dy])=>[x+dx*gap,y+dy*gap]).find(([u,v])=>available(u,v));
       if(!place)continue; // The corresponding row stays available.
       [X,Y]=place;
       line(x,y,X,Y,'#101e25',3);line(x,y,X,Y,'#ffe1a0',1.5);
     }
     const passive=edge.locked||edge.passive||!actor;
     disc(X,Y,size,'#132431',passive?'#939ba0':'#ffd38a',small?1:1.8);
     const gold=passive?'#cad3d5':'#ffe0a4';
     if(edge.kind==='door'){
       line(X-size*.35,Y+size*.45,X-size*.35,Y-size*.44,gold,1.5);
       line(X-size*.35,Y-size*.44,X+size*.35,Y-size*.44,gold,1.5);
       line(X+size*.35,Y-size*.44,X+size*.35,Y+size*.45,gold,1.5);
     }else{
       const dir=edge.kind==='up'?-1:1;
       for(const sign of [-1,1])line(X+sign*size*.45,Y+dir*size*.04,X,Y+dir*size*.46,gold,small?1.4:2);
       line(X,Y+dir*size*.32,X,Y-dir*size*.49,gold,small?1.4:2);
     }
     hits.push({x:X,y:Y,edge});
   }
   if(pos){
     const [x,y]=pos,w=small?6.8:14;
     disc(x,y,w+1,'#062d35','#f7ffea',small?1:1.5);
     if(actor.facing===null)disc(x,y,w*.57,'#80f8d1');
     else{
       const radians=actor.facing*Math.PI/180;
       const [dx,dy]=xy(Math.sin(radians),-Math.cos(radians),0),len=Math.hypot(dx,dy);
       polygon([[1.38,0],[-.77,.78],[-.42,0],[-.77,-.78]].map(([f,b])=>
         [x+w*(f*dx-b*dy)/len,y+w*(f*dy+b*dx)/len]),'#79ffd5','#052f38',small?1:1.7);
     }
   }
   if(!small){
     const x=width-27,y=32,rad=Math.atan2(sn,cs*pitch);
     g.save();g.translate(x,y);g.rotate(rad);
     polygon([[0,-13],[5,6],[0,3],[-5,6]],'#f1ddb6');
     g.restore();g.fillStyle='#ffebca';g.font='600 12px system-ui';g.textAlign='center';
     g.fillText('N',x+10,y-14);
   }
   return hits;
 }
 const mounted=new WeakMap();
 function mount(host,{onPassage,exits=[]}={}){
   check(host?.nodeType===1&&(!onPassage||typeof onPassage==='function'));
   mounted.get(host)?.destroy();
   const node=(tag,cls,parent,text)=>{
     const child=document.createElement(tag);
     child.className='cm-'+cls;if(tag==='button')child.type='button';
     if(defined(text))child.textContent=text;
     if(parent)parent.append(child);
     return child;
   };
   const root=node('div','root',host);root.hidden=true;
   const trigger=node('button','trigger',root);
   trigger.setAttribute('aria-haspopup','dialog');
   const preview=node('canvas','preview',trigger);preview.setAttribute('aria-hidden','true');
   const facts=node('span','facts',trigger),title=node('span','title',facts);
   const hint=node('span','hint',facts,'Map ↗');
   const sheet=node('dialog','sheet',root);sheet.setAttribute('aria-label','Exploration map');
   const head=node('div','head',sheet);
   const name=node('span','name',head);
   const mode=node('button','mode',head);mode.hidden=true;
   const close=node('button','close',head,'Close');
   const tabs=node('div','tabs',sheet);tabs.setAttribute('aria-label','Discovered floors');tabs.setAttribute('role','group');
   const chart=node('div','chart',sheet);
   const image=node('canvas','map',chart);image.setAttribute('aria-hidden','true');
   const pins=node('div','pins',chart);
   const pinActions=new WeakMap();
   const detail=node('div','detail',sheet);
   const status=node('div','status',detail);status.setAttribute('role','status');
   const square=node('div','position',detail);
   const routes=node('div','routes',detail);
   let model=null,level=null,disposed=false,marker=null,moving=false,reading=false,lastRevision=-1;
   function hide(){
     if(!sheet.open)return false;
     sheet.close();trigger.setAttribute('aria-expanded','false');
     pins.replaceChildren();routes.replaceChildren();tabs.replaceChildren();
     image.width=1;image.height=1;reading=false;
     if(!disposed&&!moving&&model)trigger.focus({preventScroll:true});
     return true;
   }
   function back(){
     if(sheet.open&&reading&&model?.floors){
       display(false);mode.focus({preventScroll:true});return true;
     }
     return hide();
   }
   function setMoving(active){
     if(disposed)return;
     moving=!!active;trigger.disabled=moving;
     if(moving)hide();
   }
   function enabled(edge){return !moving&&!reading&&level===model.floor&&!edge.locked&&!edge.passive&&!!onPassage}
   function action(button,edge){
     const seen=model,place=level;
     button.onclick=()=>{
       if(!sheet.open||seen!==model||level!==place||!button.isConnected||!enabled(edge)||trigger.disabled)return;
       hide();
       onPassage(edge.id,seen.revision);
     };
   }
   function draw(){
     if(!model||!sheet.open||reading)return;
     const here=level===model.floor;
     const hits=paint(image,model.floors.get(level),here?model.active:null,false);
     // Rotation may hide a crowded pin. Never shift focus onto a different
     // passage just because it took that pin's old place in the list.
     const focus=pinActions.get(document.activeElement);
     let sameAction;
     pins.replaceChildren();
     for(const {x,y,edge} of hits)if(enabled(edge)){
       const button=node('button','pin',pins);
       pinActions.set(button,edge);
       if(edge===focus)sameAction=button;
       button.style.left=x+'px';button.style.top=y+'px';
       button.setAttribute('aria-label',label(edge));action(button,edge);
     }
     if(focus)(sameAction||close).focus({preventScroll:true});
   }
   function show(){
     const view=model.floors.get(level),here=level===model.floor;
     name.textContent=view.name;
     chart.classList.toggle('cm-past',!here);
     for(const [i,item] of [...model.floors.values()].entries()){
       const tab=tabs.children[i];
       tab.setAttribute('aria-pressed',String(item===view));
       if(item.id===model.floor)tab.setAttribute('aria-current','location');
     }
     status.textContent=here?heading(model.active):model.active.name+' is on '+model.floors.get(model.floor).name;
     square.textContent=here?position(model.active):'Visited floor · View only';
     routes.replaceChildren();
     // Some live passages have no mapped endpoint. Keep them reachable
     // on the current floor only, without creating a map pin or a route.
     const links=view.links.slice();
     if(here)for(const exit of exits){
       if(!links.some(e=>e.id===exit.id))links.push({id:exit.id,label:exit.label});
     }
     // Put usable routes first. Known, out-of-reach doors stay on the
     // diagram without crowding the action list with duplicate "Door" rows.
     if(here)links.sort((a,b)=>Number(!!a.passive)-Number(!!b.passive));
     for(const edge of links){
       if(here&&edge.passive&&!edge.label&&!edge.dest&&edge.kind==='door')continue;
       const item=node(enabled(edge)?'button':'div','route',routes);
       const glyph=node('span','icon',item,edge.locked?'×':edge.kind==='up'?'↑':edge.kind==='down'?'↓':'◇');
       const stairs=edge.kind==='down'?'Stairs down':edge.kind==='up'?'Stairs up':'';
       glyph.setAttribute('aria-hidden','true');
       node('span','label',item,(stairs&&edge.label?stairs+' · ':'')+label(edge));
       if(enabled(edge)){
         const exit=exits.find(a=>a.id===edge.id);
         if(exit)item.title=exit.label;
         action(item,edge);
       }
     }
     draw();
   }
   function showTrail(group){
     const {visits,byFloor,exits}=model.trail;
     const recent=group==='recent',here=group!=='other';
     const labels=recent?visits:byFloor[group];
     for(const tab of tabs.children)tab.setAttribute('aria-pressed',String(tab.value===group));
     name.textContent=recent?'Recent rooms':'Visited rooms';
     routes.replaceChildren();
     const list=node(recent?'ol':'ul',recent?'trail':'known',routes);
     for(const [i,visit] of labels.entries()){
       const row=node('li',recent?'visit':'room',list,visit);
       if(here&&i===labels.length-1){
         row.setAttribute('aria-current','location');
         node('span','here',row,'Here');
       }
     }
     if(here&&exits.length){
       node('div','caption',routes,'Exits here');
       const known=node('ul','known',routes);
       for(const exit of exits)node('li','exit',known,exit);
     }
   }
   function display(trail){
     reading=trail;
     chart.hidden=status.hidden=square.hidden=reading;
     root.classList.toggle('cm-named',reading);
     sheet.setAttribute('aria-label',reading?'Recent rooms':'Exploration map');
     mode.hidden=!(model.floors&&model.trail);
     mode.textContent=mode.hidden?'':reading?'Map':'Trail';
     tabs.replaceChildren();pins.replaceChildren();routes.replaceChildren();
     tabs.setAttribute('aria-label',reading?'Visit history':'Discovered floors');
     sheet.scrollTop=0;
     if(reading){
       image.width=1;image.height=1;
       status.textContent=square.textContent='';
       // A chronological trail is deliberately non-spatial. Visits never
       // become floor coordinates, and previous exits are never actionable.
       tabs.hidden=!model.trail.byFloor;
       if(!tabs.hidden){
         const seen=model;
         for(const [key,title] of [['recent','Recent'],['here','This floor'],['other','Other floor']]){
           const tab=node('button','tab',tabs,title);tab.value=key;
           tab.onclick=()=>{
             if(sheet.open&&model===seen&&tab.isConnected)showTrail(key);
           };
         }
       }
       showTrail('recent');return;
     }
     tabs.hidden=model.floors.size<2;
     for(const view of model.floors.values()){
       const tab=node('button','tab',tabs,view.name);
       tab.onclick=()=>{
         if(!sheet.open||!tab.isConnected)return;
         level=view.id;show();
       };
     }
     show();tabs.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
   }
   function open(){
     if(!model||sheet.open||!root.isConnected||trigger.disabled||moving)return;
     // The exploration host locks every header button while walking.
     close.disabled=mode.disabled=false;
     level=model.floor;
     sheet.showModal();trigger.setAttribute('aria-expanded','true');
     display(!model.floors);
     close.focus({preventScroll:true});
   }
   function clear(){
     model=null;level=null;marker=null;hide();root.hidden=true;
     title.textContent=name.textContent=status.textContent=square.textContent=mode.textContent='';
     preview.width=1;preview.height=1;
     trigger.removeAttribute('aria-label');trigger.removeAttribute('aria-description');
   }
   // Update accessible coordinates, live pins and the small bitmap in
   // the same task as the accepted observer, including long surveys.
   function update(source,offers){
     if(offers)exits=offers;
     if(disposed)return;
     if(source==null){clear();lastRevision=-1;return}
     let next;
     try{
       // The desktop envelope is scoped to a single committed play. The
       // legacy square renderer can replay independent, unwrapped charts.
       if(Object.hasOwn(source,'chart'))check(source.revision>=lastRevision);
       if(source.chart===null){
         const {revision}=source;
         check(Number.isSafeInteger(revision)&&revision>=0&&source.trail);
         next={revision,trail:readTrail(source.trail)};
       }else if(source.chart){
         check(source.revision===source.chart.revision);
         next=read(source.chart,offers?model:null);
         if(source.trail)next.trail=readTrail(source.trail);
       }else next=read(source);
       if(Object.hasOwn(source,'chart'))lastRevision=next.revision;
     }catch(error){clear();throw error}
     hide();level=null;name.textContent=status.textContent=square.textContent=mode.textContent='';
     const named=!next.floors;
     chart.hidden=status.hidden=square.hidden=preview.hidden=named;
     root.classList.toggle('cm-named',named);
     sheet.setAttribute('aria-label',named?'Recent rooms':'Exploration map');
     hint.textContent=named?'Trail ↗':'Map ↗';
     const same=offers&&marker&&next.floors&&next.floors.get(next.floor).cells===model?.floors?.get(model.floor)?.cells&&
       marker.q===next.active.q&&marker.r===next.active.r&&marker.facing===next.active.facing&&
       next.floors.get(next.floor).links.map(l=>[l.q,l.r,l.kind,l.locked,l.passive].join()).join('/')===
         model.floors.get(model.floor).links.map(l=>[l.q,l.r,l.kind,l.locked,l.passive].join()).join('/');
     model=next;root.hidden=false;
     if(named){
       marker=null;preview.width=1;preview.height=1;
       trigger.removeAttribute('aria-description');
       title.textContent=next.trail.visits.at(-1);
       trigger.setAttribute('aria-label','Recent rooms · Here · '+title.textContent);
       trigger.setAttribute('aria-expanded','false');return;
     }
     marker=model.active;title.textContent=model.floors.get(model.floor).name;
     trigger.setAttribute('aria-label','Map · '+title.textContent+' · '+heading(model.active));
     trigger.setAttribute('aria-description',position(model.active));
     trigger.setAttribute('aria-expanded','false');
     if(same)return;
     if(preview.clientWidth&&preview.clientHeight)paint(preview,model.floors.get(model.floor),marker,true);
     else{preview.width=1;preview.height=1}
   }
   // Optional animation from the same rendered actor. A pose never grants
   // sight, changes a landing, or replaces the committed accessible label.
   function pose(revision,q,r,facing){
     if(!model?.floors||revision!==model.revision||sheet.open||!Number.isFinite(facing))return;
     facing=model.active.facing===null?null:(facing%360+360)%360;
     if(marker.q===q&&marker.r===r&&(marker.facing===facing||
       marker.facing!==null&&facing!==null&&Math.abs(marker.facing-facing)<1))return;
     const level=model.floors.get(model.floor),cell=level.cells.get(q+','+r);
     if(!cell||cell.wall||cell.q!==q||cell.r!==r)return;
     marker={q,r,facing};
     paint(preview,level,marker,true);
   }
   trigger.onclick=open;close.onclick=hide;
   mode.onclick=()=>{
     if(!sheet.open||!model?.floors||!model.trail||moving)return;
     display(!reading);mode.focus({preventScroll:true});
   };
   sheet.addEventListener('cancel',e=>{e.preventDefault();back()});
   sheet.addEventListener('click',e=>{if(e.target===sheet&&
     (e.clientX<sheet.getBoundingClientRect().left||e.clientX>sheet.getBoundingClientRect().right||
      e.clientY<sheet.getBoundingClientRect().top||e.clientY>sheet.getBoundingClientRect().bottom))hide()});
   for(const type of ['pointerdown','pointermove','pointerup','click','wheel','keydown'])
     root.addEventListener(type,e=>e.stopPropagation());
   const resize=new ResizeObserver(entries=>{
     if(!model?.floors||disposed)return;
     // The first notification also runs after an explicit update or open.
     // Preserve existing pins and focus if those pixels already fit.
     for(const {target} of entries){
       const w=target.clientWidth,h=target.clientHeight;
       if(!w||!h||sized(target,w,h,ratio()))continue;
       if(target===preview)paint(preview,model.floors.get(model.floor),marker,true);
       else draw();
     }
   });
   resize.observe(preview);resize.observe(image);
   const instance={update,arrive:update,pose,back,setMoving,get expanded(){return sheet.open},destroy(){
     if(disposed)return;
     disposed=true;clear();resize.disconnect();root.remove();mounted.delete(host);
   }};
   mounted.set(host,instance);
   return instance;
 }
 return Object.freeze({mount,reordered});
})();

// Projected room only. The host keeps the saved head, legal choices and writer.
// Neither a pose nor a visit to an approach point changes that authority.
globalThis.RoomView=(()=>{
 'use strict';
 function covers(poly,x,y){
   if(!poly)return false;
   let inside=false;
   for(let i=0,j=poly.length-1;i<poly.length;j=i++){
     const [u,v]=poly[i],[r,s]=poly[j];
     if((v>y)!==(s>y)&&x<(r-u)*(y-v)/(s-v)+u)inside=!inside;
   }
   return inside;
 }
 // Work in CSS pixels, including anisotropic canvas scaling. Limit the
 // halo to two cells along the miss direction when the grid is tiny.
 function snap(x,y,sx,sy,walls=[],surfacePoint){
   let winner,best=Infinity;
   function offer(poly,value,center,inside=covers(poly,x,y)){
     let d2=Infinity,dx=0,dy=0;
     if(inside)d2=0;
     else for(let i=0;i<4;i++){
       const [a,b]=poly[i],[c,d]=poly[(i+1)%4];
       const u=(c-a)*sx,v=(d-b)*sy,l=(x-a)*sx,t=(y-b)*sy;
       const k=Math.min(1,Math.max(0,(u*l+v*t)/(u*u+v*v||1)));
       const h=l-u*k,j=t-v*k,r=h*h+j*j;
       if(r<d2){d2=r;dx=h/sx;dy=j/sy}
     }
     if(d2>400||d2>=best)return;
     const [[a,b],[c,d],[e,f],[g,h]]=poly;
     const ux=(c-a+e-g)/2,uy=(d-b+f-h)/2,vx=(g-a+e-c)/2,vy=(h-b+f-d)/2;
     const det=ux*vy-uy*vx;
     if(Math.abs(det)<1e-7||Math.hypot(dx*vy-dy*vx,dy*ux-dx*uy)>2*Math.abs(det))return;
     if(walls.length&&(d2||surfacePoint)){
       // Invert the projected cell basis. Reject a ray from the cell
       // center to the tap that crosses any surveyed wall, including ends.
       const [cx,cy]=center;
       const crossed=([px,py])=>{
         const l=x-px,t=y-py;
         const u=(l*vy-t*vx)/det,v=(t*ux-l*uy)/det;
         for(const [[i,j],[m,n]] of walls){
           const k=i===m?(i-cx)/u:(j-cy)/v;
           if(!(k>0&&k<=1))continue;
           const w=i===m?cy+k*v:cx+k*u;
           if(w>=(i===m?Math.min(j,n):Math.min(i,m))&&w<=(i===m?Math.max(j,n):Math.max(i,m)))return true;
         }
         return false;
       };
       if(d2&&crossed([(a+c+e+g)/4,(b+d+f+h)/4])||surfacePoint&&crossed(surfacePoint(center)))return;
     }
     best=d2;winner=value;
   }
   return {offer,best:()=>winner};
 }
 const mounted=new WeakMap();
 const cameraKeyName='andnd.camera.mode.1',modes=['free','follow','sticky'];
 let cameraMode='sticky';
 try{
   const saved=localStorage.getItem(cameraKeyName);
   if(modes.includes(saved))cameraMode=saved;
 }catch{}
 // Portal indices refer to the original wire array, before hidden choices
 // and single steps are removed. A bad optional association cannot change
 // any label, create an action or prevent the ordinary controls loading.
 function bindPicks(picks,choices,count,sameAnchor){
   if(!Array.isArray(picks)||!picks.length||picks.length>64)return null;
   const byPortal=new Map(choices.map(c=>[c.portal,c])),groups=new Map(),faces=[];
   for(const pick of picks){
     const {portals,label,ranges}=pick??{};
     if(typeof label!=='string'||!label.trim()||label.length>64||/[\x00-\x1f\x7f]/.test(label)||
       !Array.isArray(portals)||!portals.length||portals.length+groups.size>64||
       !Array.isArray(ranges)||!ranges.length||ranges.length>256)return null;
     const group={label,rows:[]};
     for(const id of portals){
       const row=byPortal.get(id);
       if(!row?.enabled||row.door&&pick.passage!==true||groups.has(row))return null;
       groups.set(row,group);group.rows.push(row);
     }
     let end=0;
     for(const range of ranges){
       if(!Array.isArray(range)||range.length!==2)return null;
       const [first,n]=range;
       if(!Number.isInteger(first)||first<end||!Number.isInteger(n)||n<1||first+n>count)return null;
       end=first+n;
       for(let i=first;i<end;i++){
         if(faces[i])return null;
         faces[i]=group;
       }
     }
   }
   // A searched container can have many live rows at one physical point.
   // Give that point a single ordinal for both paint and hit testing.
   // Distinct points on a table and every door still own separate pins.
   const badges=new Map();
   let number=0;
   for(const row of choices){
     const first=!row.door&&groups.get(row)?.rows.find(other=>
       !other.door&&badges.get(other)&&sameAnchor(row.point,other.point));
     if(first){
       badges.get(first).stack=true;
       badges.set(row,null);
     }else badges.set(row,{number:++number});
   }
   return {faces,groups,badges};
 }
 function mount(host,frame,onChoose,options={}){
   if(options.retained&&mounted.get(host)===options.retained&&options.hud)
     return options.retained.refresh(frame,onChoose,options);
   mounted.get(host)?.dispose();
   function node(parent,tag,cls){
     const el=document.createElement(tag);el.className='rv-'+cls;
     if(tag==='button')el.type='button';
     parent.append(el);return el;
   }
   let held=options.handoff;
   const combat=options.view?.combat;
   const observerEffects=options.view?.sheet?.visualEffects??[];
   const keep=!!held?.board&&host.contains(held.board);
   const root=keep?held.board.closest('.rv-room'):document.createElement('section');
   if(!keep){root.className='rv-room';root.hidden=true}
   const stage=keep?held.board.parentElement:node(root,'div','stage'),board=held?.board??node(stage,'canvas','board');
   // A retained board must forget the last observer's temporary vision.
   board.style.filter=observerEffects.includes('invert')?'invert(1)':'';
   if(held&&!keep)stage.append(board);
   let retained=false,decor=[];
   const sharing=combat?.scenery&&held?.scenery===combat.scenery;
   const continuity=sharing&&held.actor!==options.view.actor?
     RoomMemory.rebase(held.floor,frame.floor,held.decor):sharing?held.continuity:[];
   // The companion supplies only approved scenery. Never bind another
   // person's choices, picks, light sources, or travel to this view.
   let witness=null,sharedTiles=[];
   function remember(tiles){
     const own=tiles||[];
     decor=own;
     const key=t=>[t.floor,t.x,t.y].join('/');
     if(continuity?.length){
       const have=new Set(own.map(key));
       decor=own.concat(continuity.filter(t=>!have.has(key(t))));
     }
     const scene=options.view?.sight?.room;
     if(witness!==scene){
       witness=scene;sharedTiles=[];
       if(scene&&typeof RoomMesh!=='undefined'){
         const rows=RoomMesh.capture(scene.orbit,scene);
         sharedTiles=scene.floor?rows.map(t=>({...t,floor:scene.floor})):rows;
       }
     }
     if(sharedTiles.length){
       // A current view wins over an old observation at the same square.
       // The renderer also intersects these with the approved floor mask.
       const fresh=new Set(sharedTiles.map(key));
       if(orbit?.remember?.(sharedTiles.concat(decor.filter(t=>!fresh.has(key(t))))))return true;
     }
     return orbit?.remember?.(decor);
   }
   board.setAttribute('role','img');
   const tools=node(root,'div','tools'),overview=node(tools,'button','overview'),locate=node(tools,'button','locate');
   const allFloors=node(tools,'button','levels'),follow=node(tools,'button','follow');
   allFloors.hidden=true;allFloors.textContent='All floors';
   allFloors.setAttribute('aria-label','Show all explored floors and connections');
   follow.hidden=true;follow.textContent='Follow';
   tools.hidden=true;
   overview.textContent='Floor';locate.textContent='Find me';
   overview.setAttribute('aria-label','Fit explored floor');
   locate.setAttribute('aria-label','Center on selected adventurer');
   const tray=node(root,'div','tray'),buttons=node(tray,'div','actions'),stop=node(tray,'button','stop');
   const picker=node(root,'dialog','picker');
   picker.setAttribute('aria-label','Choose a target');
   stop.textContent='Stop';stop.hidden=true;stop.disabled=true;
   let hud=options.hud;
   const vector=frame?.vector===1,adaptive=!!(hud&&frame?.orbit);
   if(hud)tray.hidden=buttons.hidden=true;
   root.classList.toggle('oh-vector',adaptive);
   if(!keep)host.replaceChildren(root);
   const pen=board.getContext('2d',{alpha:false}),reduce=matchMedia('(prefers-reduced-motion: reduce)');
   const events=new AbortController();
   const listen=(target,type,fn,capture=false)=>target.addEventListener(type,fn,{capture,signal:events.signal});
   let views=[],original=[],actors=[],choices=[],angle=0,pending=null,drag=null,underlay=null;
   let timer=null,loaded=false,disposed=false,done=false,stopping=false,refocus=null,blocked=false;
   let orbit=null, orbitPoints=null, lastEmptyTap=0;
   let picks=null,showHints=typeof options.hints==='boolean'?options.hints:!hud,sizing=null;
   function needFallback(){
     if(done||disposed)return;
     done=true;
     queueMicrotask(()=>{if(attached())options.recover?.()});
   }
   let walk=null,drawn=false;
   const bearings=[];
   function cameraKey(){return frame.floor?.key??frame.walk?.key}
   // Coordinates of live figures and joins use the same display gap as
   // RoomOrbit. This spacing never determines tactical range.
   let samples=frame.orbit?.terrain?.area?.land?.tiles;
   // These are continuous grades on a single floor. Deck separation
   // applies exclusively to the discrete floors in a multi-storey map.
   function deck(p,lens=orbit.camera()){
     return samples?[p[0],p[1],WorldGeometry.elevation(samples,p[0],p[1])]:RoomOrbit.deck(p,lens);
   }
   // Keep rendered and picked anchors on the measured surface. Only
   // an admitted local lift belongs to the active floor for navigation.
   function ground(p){
     if(!walk?.lifts||!p[2])return p;
     const base=[p[0],p[1],0];
     return walk.lifts.get(base.join())===p[2]?base:p;
   }
   function timeline(start,path){
     if(walk?.lifts)return RoomTravel.timeline(ground(start),path.map(ground),frame.floor?.joins);
     if(!samples)return RoomTravel.timeline(start,path,frame.floor?.joins);
     // A five-foot grid step keeps the same clock and footfall phase
     // across a grade. Sample the triangle under the feet on every frame.
     const level=([x,y])=>[x,y,0];
     return RoomTravel.timeline(level(start),path.map(level));
   }
   // In overhead mode the other floors are deliberately hidden. Keep the
   // walking cutout above the active surface on descent.
   function projectTravel(p,path,d){
     const at=!samples&&topDown()?[p[0],p[1],0]:deck(p);
     if(!walk?.lifts)return at;
     // Keep a five-foot step on its normal clock. Interpolate only the
     // visual height of the feet, independently of deck spacing and zoom.
     const lift=q=>walk.lifts.get(q.join())??0;
     if(path){
       const {points,distances}=path;
       const i=Math.min(points.length-2,RoomTravel.reached(distances,d));
       const k=Math.min(1,Math.max(0,(d-distances[i])/(distances[i+1]-distances[i])));
       at[2]+=lift(points[i])*(1-k)+lift(points[i+1])*k;
     }else at[2]+=lift(p);
     return at;
   }
   function displacement(origin,lens){
     return deck(origin.map((v,i)=>v-frame.floor.world[i]),lens);
   }
   let continuous=held?.floor?.world&&frame.floor?.world&&
     (frame.worldId==null||held.worldId===frame.worldId)&&
     (frame.floorId==null||held.floorId===frame.floorId);
   const lensKey=options.play?'andnd.camera.lens.1.'+options.play:null;
   let localKey=options.play?JSON.stringify([options.play,frame.worldId,frame.floorId,cameraKey()]):cameraKey();
   function remembered(){
     const hot=options.cameras?.get(localKey);
     if(hot)return hot;
     if(!lensKey||!options.view?.stamp)return;
     try{
       const row=JSON.parse(localStorage.getItem(lensKey));
       if(row?.stamp===options.view.stamp&&row.key===localKey&&row.lens?.key===cameraKey()&&
         Array.isArray(row.lens.target)&&row.lens.target.length===3&&row.lens.target.every(Number.isFinite))
         return row.lens;
     }catch{/* The camera preference is separate from campaign recovery. */}
   }
   function persistCamera(){
     if(!lensKey||!options.view?.stamp||!orbit||disposed)return;
     try{
       const lens=snapshot();
       if(alternate)lens.alternate=alternate;
       localStorage.setItem(lensKey,JSON.stringify({key:localKey,stamp:options.view.stamp,lens}));
     }catch{/* Keep the in-memory view on a storage failure. */}
   }
   // Each observer has a different origin. Rebase the saved lens onto
   // the same local room before drawing a turn for the other character.
   const previous=held?rebase(held.lens):remembered();
   function rebase(lens){
     const offset=frame.floor?.offset;
     const delta=continuous&&displacement(held.floor.world,lens);
     const target=delta?lens.target.map((v,i)=>v+delta[i]):held.place===options.view.place&&offset&&held.offset?
       lens.target.map((x,i)=>i<2?x+offset[i]-held.offset[i]:x):lens.target.slice();
     const follow=lens.follow?.lens?{...lens.follow,lens:rebase(lens.follow.lens)}:lens.follow;
     return {...lens,key:cameraKey(),target,follow,...(lens.alternate?{alternate:rebase(lens.alternate)}:{})};
   }
   function handoff(){
     if(disposed||!loaded||!orbit||!adaptive)return null;
     retained=true;
     const lens=snapshot();
     if(alternate)lens.alternate=alternate;
     // A contact that began during settlement may lift after the retained
     // canvas changes owners. Transfer the unfinished gesture only.
     const contact=pending?.accepting&&!pending.cancelled&&!stopping&&drag&&!drag.moved&&touches.size===1?
       {drag:{...drag,busy:false},touch:touches.get(drag.id)}:null;
     return {board,lens,contact,feet:orbitPoints?.[actors[0]],dark:frame.dark,worldId:frame.worldId,floorId:frame.floorId,place:options.view.place,offset:frame.floor?.offset,actor:options.view.actor,
       scenery:combat?.scenery,floor:frame.floor,decor,continuity};
   }
   let initialTop=!frame.battle&&(previous?.topDown??options.topDown)===true;
   const changing=previous&&!!previous.topDown!==initialTop;
   let prior=changing?previous.alternate:previous;
   let alternate=changing?{...previous}:previous?.alternate;
   if(changing)delete alternate.alternate;
   function resized(lens,width){
     return adaptive&&lens&&lens.width!==width?{...lens,width,scale:lens.scale*width/lens.width}:lens;
   }
   const slot=options.view?.actor;
   const tracked=lens=>cameraMode!=='free'&&lens?.follow?.mode===cameraMode&&lens.follow.slot===slot?lens.follow:null;
   const carried=adaptive||prior?.width===frame.width?tracked(prior):null;
   let inspecting=!!carried?.paused,returnLens=carried?.lens??null;
   let returning=!!carried?.returning;
   let aimTime=carried?performance.now():null,settleFrame=null;
   function canFollow(){
     return !!(frame.floor&&orbit?.track&&typeof RoomTravel!=='undefined'&&
       (combat?.positioned?combat.units.some(u=>u.side==='party'&&u.id===slot&&u.point):actors[0]!=null));
   }
   function updateTools(){
     allFloors.hidden=!hud||!orbit?.multiLevel?.()||topDown();
     follow.hidden=!canFollow();
     follow.textContent={free:'Free',follow:'Follow',sticky:'Sticky Follow'}[cameraMode];
     follow.dataset.mode=cameraMode;
     follow.setAttribute('aria-label','Camera · '+follow.textContent+'. Tap to change mode.');
     follow.classList.toggle('rv-paused',inspecting);
     locate.setAttribute('aria-label',inspecting?'Find me and resume following':'Center on selected adventurer');
     board.setAttribute('aria-label',(hud?'Room · Tap an object or use All actions.':choices.length?'Room with numbered actions':'Room')+
       (walk?' · Tap a floor square to walk. Drag to '+(topDown()?'pan. Pinch to zoom.':'rotate. Use two fingers to pan and zoom.'):''));
   }
   function snapshot(){
     const state=orbit.camera();
     if(cameraMode!=='free'&&canFollow())state.follow={slot,mode:cameraMode,paused:inspecting,lens:returnLens,returning};
     return state;
   }
   function saveCamera(){
     const key=localKey;
     if(key&&orbit?.camera&&options.cameras){
       const map=options.cameras,state=snapshot();
       if(alternate)state.alternate=alternate;
       map.delete(key);map.set(key,state);
       if(map.size>16)map.delete(map.keys().next().value);
     }
   }
   function topDown(){return orbit?.topDown?.()===true}
   function setTopDown(value){
     if(!live()||!orbit?.setTopDown||topDown()===!!value||pending&&!pending.arrived||drag||picker.open||
       frame.battle||hud?.blocked?.())return topDown();
     const current=snapshot(),next=resized(alternate,board.width);
     orbit.setTopDown(value,next);alternate=current;
     const resumed=tracked(next);
     cancelSettle();lastEmptyTap=0;aimTime=null;
     returning=false;
     inspecting=!!resumed?.paused;returnLens=resized(resumed?.lens,board.width)??null;
     updateTools();paint();
     return topDown();
   }
   function cancelSettle(){
     if(settleFrame!==null)cancelAnimationFrame(settleFrame);
     settleFrame=null;
   }
   function setMode(mode,announce){
     globalThis.AppTrace?.mark(60,1,57);
     cameraMode=mode;globalThis.WalkDebug?.trace?.camera(modes.indexOf(mode));
     try{localStorage.setItem(cameraKeyName,mode)}catch{}
     if(alternate?.follow)alternate={...alternate,follow:null};
     cancelSettle();inspecting=returning=false;aimTime=null;returnLens=null;
     updateTools();hud?.cameraChanged?.(mode,announce);
   }
   function cycleCamera(){
     if(!live()||!canFollow())return;
     const lens=returnLens;
     setMode(modes[(modes.indexOf(cameraMode)+1)%modes.length],true);
     if(cameraMode!=='free'&&lens)orbit.track(orbit.camera().target,resized(lens,board.width));
     paint();
   }
   function inspect(pan=false){
     if(cameraMode==='free'||!canFollow())return;
     if(pan&&cameraMode==='follow'){setMode('free',false);return}
     if(inspecting)return;
     cancelSettle();inspecting=true;returning=false;updateTools();
   }
   // Resume at the start of a real move only. Redraws, cancelled taps and
   // movement already in progress must leave a deliberate pan alone.
   function resumeCamera(){
     if(cameraMode!=='sticky'||!inspecting||!live()||!canFollow())return;
     if(returnLens)orbit.track(orbit.camera().target,resized(returnLens,board.width));
     if(alternate?.follow)alternate={...alternate,follow:null};
     inspecting=false;returnLens=null;returning=true;aimTime=performance.now();
     updateTools();
   }
   function findMe(focus){
     if(!live()||!orbit||actors[0]==null)return;
     if(cameraMode!=='free'&&canFollow()){
       if(returnLens)orbit.track(orbitPoints[actors[0]],resized(returnLens,board.width));
       inspecting=returning=false;returnLens=null;aimTime=null;updateTools();
     }else orbit.recenter(orbitPoints[actors[0]],focus);
     paint();
   }
   listen(overview,'click',()=>{
     if(!live()||!orbit)return;
     if(cameraMode!=='free'&&canFollow()){returnLens??=orbit.camera();inspect()}
     orbit.overview();paint();
   });
   listen(allFloors,'click',()=>{
     if(!live()||!orbit?.multiLevel?.()||topDown()||pending)return;
     if(cameraMode!=='free'&&canFollow()){returnLens??=orbit.camera();inspect()}
     orbit.overview(true);paint();
   });
   listen(locate,'click',()=>findMe(true));
   listen(follow,'click',cycleCamera);
   const touches=new Map();
   if(keep&&held.contact?.touch&&held.floorId===frame.floorId&&held.worldId===frame.worldId&&
      held.actor===slot&&!combat&&!options.view?.encounter&&!options.view?.pending&&!options.view?.paused&&
      !options.view?.rollPrompt&&!options.view?.outcome&&!options.view?.stopped&&!options.view?.aiming){
     drag=held.contact.drag;
     touches.set(drag.id,held.contact.touch);
   }
   const attached=()=>!disposed&&root.isConnected&&root.parentNode===host&&stage.contains(board)&&root.contains(tray);
   const live=()=>attached()&&loaded&&!document.hidden&&!done;
   function viewport(){
     const w=stage.clientWidth||host.clientWidth||window.innerWidth;
     const h=stage.clientHeight||host.clientHeight||window.innerHeight;
     const ratio=Math.min(1,4096/w,4096/h,Math.sqrt(8388608/(w*h)));
     return [Math.max(1,Math.floor(w*ratio)),Math.max(1,Math.floor(h*ratio))];
   }
   function fitStage(){
     if(!attached()||!loaded||!orbit||done||!stage.clientWidth||!stage.clientHeight)return;
     const [w,h]=viewport();
     if(board.width===w&&board.height===h)return;
     touches.clear();drag=null;lastEmptyTap=0;
     hud.dismiss?.();
     try{
       orbit.resize(w,h);
       board.width=w;board.height=h;paint();
     }catch{needFallback()}
   }
   function point(i){
     if(orbit)try{
       const p=orbit.project(orbitPoints[i]);
       if(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))return p;
       throw new Error('Invalid projection');
     }catch{try{orbit.dispose()}catch{}orbit=null;orbitPoints=null;touches.clear();drag=null}
     if(vector){needFallback();return [-10000,-10000]}
     return views[angle].points[i];
   }
   function tokenAt([x,y],radius,fill,border){
     pen.beginPath();pen.arc(x,y,radius,0,2*Math.PI);
     if(fill){pen.fillStyle=fill;pen.fill()}
     pen.lineWidth=1.75;pen.strokeStyle=border;pen.stroke();
   }
   function token(id,radius,fill,border){tokenAt(point(id),radius,fill,border)}
   function inRange(c){
     // Doors have their own discovery and return rules. The eye controls
     // nearby interaction pins only. Keep object taps and the full menu.
     return !hud||!orbit||!walk||c.door||
       RoomTravel.markerInRange(orbitPoints[actors[0]],orbitPoints[c.point]);
   }
   function markers(){
     if(!orbit)return choices.map(c=>point(c.point));
     const obstacles=actors.filter(id=>id!==null).map(point);
     if(walk)for(const id of actors)if(id!==null){
       const [x,y,z]=orbitPoints[id];
       obstacles.push(orbit.project([x,y,z+.7]),orbit.project([x,y,z+1.45]));
     }
     for(const c of choices)if(c.enabled&&inRange(c)&&c.at!==null&&c.at!==c.point)obstacles.push(point(c.at));
     const placed=[];
     return choices.map(c=>{
       if(!inRange(c))return null;
       if(hud&&picks?.badges.get(c)===null)return null;
       const origin=point(c.point), candidates=[];
       for(let ring=0;ring<=8;ring++){
         const count=ring?ring*8:1;
         for(let i=0;i<count;i++){
           const a=2*Math.PI*i/count, radius=ring*23;
           const p=[origin[0]+Math.cos(a)*radius,origin[1]+Math.sin(a)*radius];
           if(p[0]<11||p[1]<11||p[0]>board.width-11||p[1]>board.height-11)continue;
           const clearance=Math.min(Infinity,...obstacles.map(q=>Math.hypot(p[0]-q[0],p[1]-q[1])-19),
             ...placed.map(q=>Math.hypot(p[0]-q[0],p[1]-q[1])-23));
           candidates.push({p,clearance,ring,i});
         }
         const good=candidates.find(q=>q.ring===ring&&q.clearance>=0);
         if(good){placed.push(good.p);return good.p}
       }
       candidates.sort((a,b)=>b.clearance-a.clearance||a.ring-b.ring||a.i-b.i);
       const p=candidates[0]?.p??origin;placed.push(p);return p;
     });
   }
   function follows(){
     return frame.walk?.following===true&&walk?.party.length===2;
   }
   function sameAnchor(a,b){
     return a!=null&&b!=null&&(a===b||orbitPoints[a].every((v,j)=>v===orbitPoints[b][j]));
   }
   function poses(){
     if(!orbit||typeof RoomTravel==='undefined')return [];
     if(combat?.positioned){
       return combat.units.flatMap(u=>{
         if(u.side!=='party'||!u.point||u.point[2]&&(!frame.floor?.world||topDown()))return [];
         const i=u.id===slot?0:1;
         const pose=RoomTravel.pose(deck(CombatMarkers.anchor(combat,u)),null,0,!i,bearings[i]??Math.PI-.28,false);
         if(options.models?.[i])pose.model=options.models[i];
         return [pose];
       });
     }
     const pair=actors.length===2&&sameAnchor(actors[0],actors[1]);
     const reduced=reduce.matches||options.still;
     return actors.flatMap((id,i)=>{
       if(id===null)return [];
       const yaw=bearings[i]??Math.PI-.28;
       const path=i?pending?.trail:pending?.travel;
       const d=i?pending?.behind:pending?.travel.distance;
       const pose=path?RoomTravel.along(path,d,!i,yaw,reduced):
         RoomTravel.pose(orbitPoints[id],null,0,!i,yaw);
       if(path){
         pose.position=projectTravel(pose.position,path,d);
         pose.phase+=(pending.travel.phaseOffset??0)*2*Math.PI;
         bearings[i]=pose.yaw;
       }
       if(pair){
         const angle=orbit.camera().yaw;
         const side=(i ? .22 : -.22)*Math.max(0,1-(pending?.travel.distance??0));
         pose.position=[pose.position[0]+Math.cos(angle)*side,pose.position[1]+Math.sin(angle)*side,pose.position[2]];
       }
       if(options.models?.[i])pose.model=options.models[i];
       return [pose];
     });
   }
   // Follow only the actor actually being drawn. Look along the next part of
   // the selected route, rounding bends instead of swinging with each foot.
   function trackParty(party){
     if(cameraMode==='free'||inspecting||!canFollow())return;
     const feet=party.find(p=>p.selected)?.position;
     if(held&&combat&&continuous&&!pending&&!returning)return feet;
     if(!feet)return;
     const now=performance.now(),{target,scale}=orbit.camera();
     const reduced=reduce.matches||options.still;
     const aim=[feet[0],feet[1],feet[2]+.68];
     if(pending&&!reduced){
       const {travel}=pending;
       const ahead=Math.min(1.1,Math.min(board.width,board.height)*.16/scale,travel.distance);
       const look=RoomTravel.along(travel,Math.min(travel.distance+ahead,travel.landings[pending.limit]),true,0,true);
       aim[0]=look.position[0];aim[1]=look.position[1];
     }
     // The walking clock owns its frames. Only a small residual glide at
     // arrival may need a frame of its own. Never shift a stationary tap.
     cancelSettle();
     if(!pending&&touches.size)return feet;
     const delta=aimTime===null?Infinity:Math.max(0,now-aimTime);
     aimTime=now;
     const blend=reduced?1:1-Math.exp(-delta/Math.min(90,segmentMs()*.32));
     const next=aim.map((x,i)=>target[i]+(x-target[i])*blend);
     const gap=Math.hypot(...next.map((x,i)=>x-aim[i]))*scale;
     // A different floor position after a teleport should never send the
     // camera flying across unrelated rooms.
     const glide=gap>.2&&(returning||gap<Math.min(board.width,board.height)*.48);
     if(!glide)returning=false;
     orbit.track(glide?next:aim);
     if(glide&&(!pending||pending.arrived)&&!done&&live()){
       settleFrame=requestAnimationFrame(()=>{settleFrame=null;if(live()&&orbit)paint()});
     }
     return feet;
   }
   // At either end use the very same current go offer. Overhead keeps
   // only the signed near marker so stacked landings never alias.
   function flights(){
     if(!orbit||combat||!walk||pending&&!pending.redirect||!frame.floor?.crossings)return [];
     const result=[];
     for(const {id,near,far} of frame.floor.crossings){
       const action=options.view.actions.find(a=>a.id===id&&a.verb==='go'&&!a.rollers&&!a.carry);
       if(!action||![near,far].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite))||
          near[2]||!far[2])continue;
       const c=choices.find(row=>row.enabled&&row.door&&row.choice===id);
       if(!c&&(!passagePath(id)||frame.portals.some(p=>p.choice===id)))continue;
       for(const p of topDown()?[near]:[near,far])
         result.push({id,c,xy:orbit.project(deck(p)),arrow:far[2]>0?'↑':'↓'});
     }
     return result;
   }
   function flightTap(u,v,e){
     const hits=flights().map(row=>({...row,d:Math.hypot(u-row.xy[0],v-row.xy[1])}))
       .filter(h=>h.d<=12).sort((a,b)=>a.d-b.d);
     if(!hits.length)return false;
     const ties=[...new Map(hits.filter(h=>h.d<=hits[0].d+1).map(h=>[h.id,h])).values()];
     if(pending&&!pending.arrived){
       if(ties.length===1)redirectOpening(ties[0].id);
       return true;
     }
     if(ties.length>1)hud?.select?.({label:'Choose a passage',choices:ties.map(h=>h.id),x:e.clientX,y:e.clientY});
     else if(hits[0].c)resolve([{c:hits[0].c,cross:true}],e);
     else travelToChoice(hits[0].id);
     return true;
   }
   // One section ahead and behind at cell resolution, including turns.
   // At most thirteen path samples, two party members and the active
   // combatant plus four neighboring section probes, independent of zoom.
   function forecast(party){
     if(!samples)return [];
     const points=party.map(p=>p.position);
     if(pending){
       const {travel,limit}=pending,at=RoomTravel.reached(travel.landings,travel.distance);
       for(let i=Math.max(0,at-6);i<=Math.min(limit,at+6);i++)
         points.push(travel.points[RoomTravel.reached(travel.distances,travel.landings[i])]);
     }
     const active=combat?.units.find(u=>u.id===combat.active)?.point;
     if(active){
       const [x,y]=active;
       points.push(active,[x-6,y],[x+6,y],[x,y-6],[x,y+6]);
     }
     return points;
   }
   let targets=[];
   function paint(){
     drawn=false;
     const party=poses(),mapShown=[];
     if(orbit){
       // A distant companion is a live figure only. Keep travel paths,
       // action hit regions and remembered geometry on their own anchors.
       const peer=options.view?.companion?.point;
       if(!combat&&walk&&party.length===1&&Array.isArray(peer)&&peer.length===3&&peer.every(Number.isFinite)&&
          (!peer[2]||frame.floor?.world&&!topDown())){
         const pose=RoomTravel.pose(deck(peer),null,0,false,Math.PI-.28,false);
         if(options.models?.[1])pose.model=options.models[1];
         party.push(pose);
       }
       let frames=[];
       try{frames=underlay?.worldFrames?.(party,orbitPoints)??[]}catch{}
       const protectedFeet=frame.orbit?.terrain&&combat?.positioned?
         combat.units.filter(u=>u.point?.[2]===0).sort((a,b)=>Number(b.side==='enemy')-Number(a.side==='enemy')).map(u=>deck(CombatMarkers.anchor(combat,u))):[];
       try{drawn=orbit.draw(pen,party,frames,mapShown,trackParty(party),protectedFeet,forecast(party))===true;saveCamera()}catch{
         mapShown.length=0;
         try{orbit.dispose()}catch{} orbit=null;orbitPoints=null;
       }
     }
     if(!orbit){
       if(vector){needFallback();return}
       if(adaptive&&root.classList.contains('oh-vector')){
         if(!stay)persistCamera();
     sizing?.disconnect();
         root.classList.remove('oh-vector');
         board.width=frame.width;board.height=frame.height;
         picks=null;touches.clear();drag=null;
         if(loaded)hud.dismiss?.();
       }
       // A transparent static frame must not preserve the previous pose or effect.
       pen.clearRect(0,0,board.width,board.height);
       pen.drawImage(views[angle].image,0,0);
     }
     tools.hidden=!orbit||!frame.floor;
     // Optional visual layer. Follow the same projection as tokens and pins
     // on every turn, walk and reset. Never obscure the route or receive input.
     if(underlay){
       pen.save();
       try{underlay(pen,{width:board.width,height:board.height,point,actor:i=>actors[i],mapShown})}
       catch{underlay=null}
       finally{pen.restore();pen.beginPath()}
     }
     // A narrow view can end before a legal adjacent square. A small
     // floor ring keeps that tap available without a numbered action.
     if(orbit&&walk&&!pending)for(const id of frame.walk.edges??[]){
       if(orbitPoints[id])token(id,6,'#1025328c','#b1f7de');
     }
     // Draw the endpoint only while there is still a path to travel.
     // The final stride and the idle controls share one displayed frame.
     if(orbit&&pending&&!pending.arrived&&pending.travel.distance<pending.travel.landings[pending.limit]){
       const {travel,limit}=pending;
       const end=RoomTravel.reached(travel.distances,travel.landings[limit]);
       pen.beginPath();
       pen.moveTo(...orbit.project(party[0].position));
       for(let i=RoomTravel.reached(travel.distances,travel.distance)+1;i<=end;i++)
         pen.lineTo(...orbit.project(projectTravel(travel.points[i])));
       pen.strokeStyle='#102532';pen.lineWidth=4;pen.stroke();
       pen.strokeStyle='#a9f6dc';pen.lineWidth=2;pen.stroke();
       if(!pending.queued?.marker)tokenAt(orbit.project(projectTravel(travel.points[end])),6,'#102532','#ffdb89');
     }
     if(orbit&&pending?.queued?.marker)
       tokenAt(orbit.project(projectTravel(pending.queued.marker)),6,'#102532','#ffdb89');
     if(showHints)for(const c of choices)if(c.enabled&&inRange(c)&&c.at!==null&&c.at!==c.point){
       token(c.at,6,'#1025328c','#b1f7de');
       const link=orbit&&walk&&frame.walk.links?.find(l=>l.choice===c.choice&&l.near===c.at);
       if(link){
         const far=orbit.project(orbit.world([...link.far,0]));
         tokenAt(far,5,'#1025328c','#b1f7de');
       }
     }
     if(!drawn){
       const shared=actors.length===2&&actors[0]===actors[1];
       for(const [i,id] of actors.entries())if(id!==null){
         const [x,y]=orbit&&party[i]?orbit.project(party[i].position):point(id);
         tokenAt([shared?x+(i?7:-7):x,y],6,i?'#cb6d2b':'#5b4abc','#fff');
       }
     }else{
       // A gold caret distinguishes the active adventurer from numbered
       // actions and from the companion's diamond, even behind furniture.
       for(const pose of party){
         const [x,y]=orbit.project([pose.position[0],pose.position[1],pose.position[2]+1.3]);
         const sheet=pose.selected?options.view?.sheet:options.view?.companion?.sheet;
         if(sheet?.visualEffects?.includes('smoke')){
           pen.save();
           for(const [i,color] of ['#fb7873','#ffce64','#92ead2','#8ab6ff','#dd9bff'].entries()){
             const r=4+i*1.2,bx=x+10+i*3,by=y+5-i*5;
             const glow=pen.createRadialGradient(bx,by,0,bx,by,r);
             glow.addColorStop(0,color+'d0');glow.addColorStop(1,color+'00');
             pen.fillStyle=glow;pen.fillRect(bx-r,by-r,r*2,r*2);
           }
           pen.restore();
         }
         pen.beginPath();pen.moveTo(x,y-1);
         if(pose.selected){pen.lineTo(x-6,y-10);pen.lineTo(x+6,y-10)}
         else{pen.lineTo(x-5,y-7);pen.lineTo(x,y-13);pen.lineTo(x+5,y-7)}
         pen.closePath();pen.fillStyle=pose.selected?'#ffdb89':'#92ebdf';
         pen.fill();pen.lineWidth=1.5;pen.strokeStyle='#102332';pen.stroke();
       }
     }
     if(combat&&orbit){
       targets=CombatOverlay.draw(pen,orbit,combat,hud?.selected);
       return;
     }
     for(const {xy:[x,y],arrow} of flights()){
       tokenAt([x,y],10,'#ffdb89','#102532');
       pen.fillStyle='#102532';pen.textAlign='center';pen.font='bold 15px system-ui';
       pen.fillText(arrow,x,y+5);
     }
     if(!showHints)return;
     pen.font='bold 12px system-ui';pen.textAlign='center';
     const displayed=markers();
     for(const [i,c] of choices.entries()){
       if(!displayed[i])continue;
       const [x,y]=displayed[i];
       if(orbit){
         const target=point(c.at!==null?c.at:c.point);
         pen.beginPath();pen.moveTo(...target);pen.lineTo(x,y);
         pen.lineWidth=1.5;pen.strokeStyle='#102532';pen.stroke();
       }
       const badge=hud&&picks?.badges.get(c);
       if(badge?.stack)tokenAt([x+2,y-3],9,'#fbe09d','#102532');
       tokenAt([x,y],10,c.stairs?'#ffdb89':c.enabled?'#8fedd3':'#b1babd','#102532');
       pen.fillStyle='#0c2130';pen.fillText(c.stairs||badge?.number||i+1,x,y+4);
     }
   }
   function hints(value){
     if(!hud||!live()||hud.blocked?.())return false;
     showHints=!!value;paint();return showHints;
   }
   function blockMap(value){
     if(value===blocked)return;
     blocked=value;
     options.map?.setMoving?.(value);
   }
   function controls(){
     const walking=!!pending&&!pending.arrived;
     const focus=walking&&(buttons.contains(document.activeElement)||pending.button===document.activeElement);
     // A second overlay must never cover Stop. A submitted choice remains
     // locked until the host removes this frame and supplies a fresh view.
     blockMap(walking||done);
     const restore=!walking&&document.activeElement===stop;
     if(walking)refocus=pending.button;
     stop.hidden=stop.disabled=!walking;
     if(hud&&(walking||done||root.hasAttribute('data-moving'))){
       root.toggleAttribute('data-moving',walking);
       hud.motion?.(walking,done);
     }
     buttons.style.visibility=walking?'hidden':'visible';
     for(const c of choices)if(c.button)c.button.disabled=walking||done||!c.enabled;
     if(focus)stop.focus({preventScroll:true});
     else if(restore&&!done)refocus?.focus({preventScroll:true});
     if(!walking)refocus=null;
   }
   function dismiss(){
     if(!picker.open)return false;
     picker.close();picker.replaceChildren();
     return true;
   }
   function back(){
     if(dismiss())return true;
     if(!pending&&!drag)return false;
     reset();return true;
   }
   function reset(){
     dismiss();
     globalThis.AppTrace?.settle(pending?.queued,3,25);
     if(pending?.committing&&!disposed){
       pending.cancelled=true;pending.finish?.();return;
     }
     pending?.finish?.();
     if(timer!==null)cancelAnimationFrame(timer);
     touches.clear();
     pending=timer=drag=null;stopping=false;actors=original.slice();
     setFacing();
     if(loaded&&!disposed&&!done){paint();controls()}
   }
   function setFacing(){
     bearings.length=0;
     walk?.party.forEach(({facing},i)=>{
       if(Array.isArray(facing)&&facing.length===2&&facing.every(Number.isFinite))
         bearings[i]=RoomTravel.direction(facing);
     });
   }
   // Capture the exploration clock once per route. No change to the
   // character sheet, legal distance, action receipts or battle timing.
   function segmentMs(){
     const v=options.view,p=v?.rulePreferences;
     const fast=v?.ruleEffects===1&&v.frame===frame&&!v.encounter&&!v.pending&&!v.paused&&
       !v.outcome&&!frame.battle&&p?.v===1&&Number.isSafeInteger(p.revision)&&
       p.revision>=0&&p.values?.fastRun===true;
     const rate=fast?(options.rate===3?3:2):1;
     return RoomTravel.period(rate);
   }
   function passagePath(id){
     if(!options.submitRoute||!walk||!orbit)return;
     const offered=frame.floor?.passages?.filter(p=>p.id===id);
     if(offered?.length===1&&options.view.actions.some(a=>a.id===id&&a.verb==='go'&&!a.rollers&&!a.carry))
       return offered[0].path;
   }
   function ready(){
     return live()&&!pending&&!drag&&!picker.open&&!options.map?.expanded&&!hud?.blocked?.()&&!options.saveBlocked?.();
   }
   function unavailable(){
     globalThis.AppTrace?.mark(59,5,22);
     options.blocked?.('No measured route is available to that destination.');
     return true;
   }
   function selectChoice(id){
     done=true;controls();onChoose(id);return true;
   }
   function travelToChoice(id){
     if(!ready())return false;
     const rows=choices.filter(c=>c.enabled&&c.choice===id);
     if(frame.portals.some(p=>p.choice===id)&&(rows.length!==1||options.allowed&&!options.allowed(rows[0])))return false;
     if(!options.view?.actions?.some(a=>a.id===id&&a.verb==='go'))return false;
     const action=options.view.actions.find(a=>a.id===id);
     if(action?.threshold)return cross(id,()=>onChoose(id,true));
     if(action?.passageKey)return action.atSite?selectChoice(id):approach(id);
     if(frame.floor?.effects?.includes(id))return selectChoice(id);
     const path=passagePath(id);
     const offer=frame.floor?.passages?.find(p=>p.id===id);
     return path?floorRoute(id,path,{passage:true},offer.follower):unavailable();
   }
   function readTravel(v,localRoutes){
     const route=!localRoutes&&WaypointTree.indexed?WaypointTree.indexed(v):WaypointTree.read(v);
     if(!localRoutes)WaypointTree.localIndex?.(route,v.frame);
     if(!route||!(localRoutes instanceof Map))return route;
     // The local reducer has already checked every path. Reuse its lazy
     // destination index without changing the network route protocol.
     const offered=new Set(v.actions.filter(a=>a.verb==='step').map(a=>a.id));
     for(const [id,target] of localRoutes){
       if(!offered.has(id)||target.choice!==id||!Number.isInteger(target.end)||!route.points[target.end])return null;
       const key=route.points[target.end].join();
       if(route.targets.has(key))return null;
       route.targets.set(key,target);
     }
     return route;
   }
   function route(c,cross){
     if(!ready()||!c.enabled||options.allowed&&!options.allowed(c))return false;
     if(!cross){
       const p=orbitPoints?.[c.at];
       const offer=p&&walk?.targets.get(walk.points[c.at].join());
       return offer?destination(offer):unavailable();
     }
     const current=options.view?.actions?.find(a=>a.id===c.choice);
     if(current?.verb==='go')return travelToChoice(c.choice);
     if(current?.passageKey&&current.atSite===false)return approach(c.choice);
     return selectChoice(c.choice);
   }
   // A named destination can require a measured approach. The choice is
   // consumed only after a complete, uninterrupted local walk and recheck.
   function approach(id){
     if(!ready()||!walk||!options.submitRoute)return false;
     const action=options.view.actions.find(a=>a.id===id);
     const portal=choices.find(c=>c.choice===id&&c.enabled);
     if(!action?.passageKey||action.atSite!==false||!portal)return false;
     const target=walk.points[portal.at];
     const matches=(frame.approaches||[]).filter(r=>r.choice===id);
     if(matches.length>1)return unavailable();
     const linked=matches[0];
     const route=target&&walk.targets.get(target.join());
     if(!route||linked&&(linked.via!==route.choice||linked.path.length!==route.path.length||
       linked.path.some((n,i)=>n!==route.path[i])))return unavailable();
     return destination({...route,intent:{key:action.passageKey,verb:action.verb,cell:target}});
   }
   function tapStep(id){
     if(orbit&&options.submitRoute&&walk&&options.localRoutes)return options.localRoutes.get(id);
     return orbit&&options.submitRoute&&walk&&frame.walk.routes.find(r=>r.path.length===1&&r.choice===id);
   }
   function manual(id){
     const offer=tapStep(id);
     return !!offer&&destination(offer);
   }
   function waypoint({via,path,room,cell,deck,follower}){
     if(pending){
       const [x,y,z]=path.at(-1);
       return retarget([x+.5,y+.5,z],room);
     }
     return floorRoute(via,path,{room,cell,...(deck?{deck}:{})},follower);
   }
   function floorRoute(choice,cells,target,follower){
     if(!ready())return false;
     if(!orbit||!walk||!Array.isArray(cells)||!cells.length||
        !cells.every(c=>Array.isArray(c)&&c.length===3&&Number.isSafeInteger(c[0])&&
          Number.isSafeInteger(c[1])&&Number.isFinite(c[2])))return unavailable();
     if(target.cell){
       const offset=target.deck?frame.floor.levels?.find(l=>l.key===target.deck&&!l.preview)?.offset:[0,0,0];
       if(!offset||!cells.at(-1).every((v,i)=>v===offset[i]+(target.cell[i]??0)))return unavailable();
     }
     orbitPoints.length=frame.orbit.points.length;
     const path=cells.map(([x,y,z])=>orbitPoints.push([x+.5,y+.5,z])-1);
     return destination({choice,path,target},follower);
   }
   // A named crossing is a single offered command. Animate its measured
   // departure on the standard clock before consuming that exact command.
   // Stop, backgrounding or a different view invalidates the gesture.
   function cross(id,commit,clock){
     if(!ready()||!orbit||!options.submitRoute||!original.length)return false;
     const a=options.view?.actions?.find(a=>a.id===id&&a.verb==='go');
     const t=a?.threshold,d=t?.delta;
     if(!t?.key||!Array.isArray(d)||d.length!==3||d[2]!==0||!d.every(Number.isInteger)||
        Math.max(...d.map(Math.abs))!==1||a.atSite===false)return false;
     const p=orbitPoints[original[0]];
     if(!p)return false;
     orbitPoints.length=frame.orbit.points.length;
     const end=orbitPoints.push(ground(p).map((x,i)=>x+d[i]))-1;
     const passage=frame.floor?.passages?.filter(p=>p.id===id&&p.threshold===true);
     if(passage?.length){
       const path=passage[0].path,at=orbitPoints[end];
       if(passage.length!==1||path?.length!==1||!Array.isArray(path[0])||
          !at.every((x,i)=>x===path[0][i]+(i===2?0:.5)))return unavailable();
       return destination({choice:id,path:[end],target:{passage:true},clock});
     }
     return destination({choice:id,path:[end],commit,clock});
   }
   function plan(indices,follower,points=orbitPoints,anchors=original){
     const origin=points[anchors[0]],path=indices.map(id=>points[id]);
     let travel,trail,leadIn=0;
     try{
       travel=timeline(origin,path);
       if(follows()||follower&&walk.party.length===2){
         const companion=points[anchors[1]];
         const shared=companion?.every((v,i)=>v===origin[i]);
         const behind=shared?[]:[origin];
         if(follower){
           const [x,y,z]=follower,seat=[x+.5,y+.5,z];
           behind.push(...path);
           if(seat.some((n,i)=>n!==path.at(-1)[i]))behind.push(seat);
         }else behind.push(...path.slice(0,-1));
         if(behind.length){
           trail=timeline(companion,behind);
           if(!shared)leadIn=trail.landings[1];
         }
       }
     }catch{return null}
     return {travel,trail,leadIn};
   }
   function queueArrival(input){
     if(!pending?.accepting||!live()||pending.cancelled||stopping)return false;
     globalThis.AppTrace?.settle(pending.queued,6,24);
     globalThis.AppTrace?.defer(input);
     pending.queued=input;
     paint();
     return true;
   }
   function absolute(point){
     return point.map((x,i)=>x+(frame.floor?.world?.[i]??0));
   }
   function retarget(marker,room){
     marker=ground(marker);
     if(pending.arrived&&!pending.resume)return queueArrival({marker,room,world:absolute(marker)});
     if(pending.redirect?.(WaypointTree.cell(marker)))return true;
     return !!pending.arrived&&queueArrival({marker,room,world:absolute(marker)});
   }
   function redirectOpening(id){
     const path=passagePath(id);
     return !!path&&pending.redirect?.(path.at(-1));
   }
   function destination(offer,follower){
     if(pending){
       const end=offer.end??offer.path.at(-1);
       return retarget(orbitPoints[end],walk.key);
     }
     if(!ready())return false;
     if(!walk&&!offer.commit||!orbit||!options.submitRoute)return unavailable();
     // Never modify the offered route. The worker and the session share
     // the absolute step count. Geometry lives only in the current window.
     const trace=globalThis.WalkDebug?.trace,planning=trace&&performance.now();
     const route={...offer},motion=plan(route.path,follower);
     if(!motion)return unavailable();
     route.length=route.path.length;
     const now=performance.now(),period=segmentMs();
     // A named threshold becomes legal only after its approach. Preserve
     // the frame remainder, never skip the crossing after a slow reader.
     const clock=route.clock;
     const start=clock?.period===period&&now-clock.at<period/2?clock.at:now;
     Object.assign(motion.travel,{start,period,distance:0,phaseOffset:clock?.phase??0});
     globalThis.AppTrace?.mark(59,1,60);
     pending=Object.assign(motion,{behind:0,seat:follower,limit:route.path.length,button:board,committing:true});
     if(!route.commit)trace?.start(route.length,motion.travel.period,
       Number(!!(reduce.matches||options.still))+(options.view?.ruleEffects===1?2:0)+
       (options.view?.rulePreferences?.values?.fastRun===true?4:0),modes.indexOf(cameraMode),performance.now()-planning);
     cancelSettle();controls();
     playRoute(route,motion);
     return true;
   }
   async function playRoute(route,motion){
     const {travel}=motion;
     const stopped=()=>disposed||motion.cancelled||stopping||pending!==motion||!live()||!orbit;
     const nextFrame=()=>new Promise(resolve=>{
       motion.finish=now=>{
         if(timer!==null)cancelAnimationFrame(timer);
         timer=motion.finish=null;resolve(now);
       };
       timer=requestAnimationFrame(motion.finish);
     });
     let trip,failed=false,saved=0,base=0,anchors=original;
     let cells;
     // Retain two complete edges for the heading, turn junction and trailing
     // companion. Offsets are local for drawing, absolute at the writer.
     function windowAt(reached){
       const skip=Math.max(0,reached-2);
       const start=skip?[route.path[skip-1],motion.trail?route.path[skip-2]??anchors[0]:anchors[1]]:anchors;
       const points=orbitPoints.slice(0,frame.orbit.points.length);
       const remap=new Map();
       function copy(i){
         if(i==null||i<frame.orbit.points.length)return i;
         if(!remap.has(i))remap.set(i,points.push(orbitPoints[i])-1);
         return remap.get(i);
       }
       return {skip,points,copy,start:start.map(copy)};
     }
     function install(window,path,tail,next){
       const {skip,points,start,copy}=window,cut=travel.landings[skip];
       if(skip){
         // A non-shared companion's first segment can have a different
         // length from the leader's, especially on a flight of stairs.
         motion.behind=Math.max(0,motion.behind-cut-motion.leadIn+next.leadIn);
         travel.start+=cut*travel.period;
         travel.distance-=cut;
         travel.phaseOffset=(travel.phaseOffset??0)+cut;
       }
       actors.forEach((id,i)=>{actors[i]=copy(id)});
       anchors=start;base+=skip;
       cells=tail;orbitPoints=points;route.path=path;route.length=base+path.length;
       Object.assign(travel,next.travel);
       motion.limit=path.length;
       motion.trail=next.trail;motion.leadIn=next.leadIn;
     }
     function render(distance){
       const {trail,leadIn}=motion;
       const n=RoomTravel.reached(travel.landings,distance);
       if(!route.commit)globalThis.WalkDebug?.trace?.progress(base+n,distance-travel.distance);
       travel.distance=distance;
       actors[0]=n?route.path[n-1]:anchors[0];
       if(trail)actors[1]=n>1?route.path[n-2]:n?anchors[0]:anchors[1];
       if(trail){
         // One square back even inside a flight. Blend in the initial
         // spacing and the authorized seat without restarting the clock.
         const startWeight=Math.max(0,1-distance/travel.landings[1]);
         const last=travel.landings.at(-2);
         const endWeight=Math.max(0,(distance-last)/(travel.total-last));
         motion.behind=Math.min(trail.total,Math.max(0,
           distance+(leadIn-1)*(1-startWeight)+(trail.total-travel.total-leadIn+1)*endWeight));
       }
       // Only animate within an already witnessed cell on this deck.
       // The chart owns visibility, and the accepted view owns new cells.
       const chart=options.view?.chart?.chart;
       if(chart&&options.map?.pose){
         const from=orbitPoints[original[0]],to=orbitPoints[actors[0]];
         const prev=n>1?orbitPoints[route.path[n-2]]:orbitPoints[anchors[0]];
         if(from&&to&&prev&&(samples||ground(from)[2]===ground(to)[2])){
           const facing=n?RoomTravel.direction([to[0]-prev[0],to[1]-prev[1]])*180/Math.PI:chart.active.facing;
           options.map.pose(chart.revision,chart.active.q+to[0]-from[0],chart.active.r+to[1]-from[1],facing??0);
         }
       }
       paint();
       return n;
     }
     try{
       if(!route.commit)trip=options.submitRoute(route,n=>{
         if(Number.isInteger(n)&&n>=0&&n<base){
           // A late interruption predates even the retained junction.
           // Return to the authoritative observer without extending it.
           motion.interrupted=n;motion.accepting=false;
           motion.cancelled=true;motion.finish?.();
         }else if(Number.isInteger(n)&&n>=base&&n<route.length){
           motion.interrupted=n;
           motion.limit=Math.min(motion.limit,n-base);
         }
       });
       if(trip?.redirect&&!walk.manual){
         // All cells stay in this observer's original frame even when the
         // worker has predicted a decision in another room or on a landing.
         cells=route.path.map(i=>WaypointTree.cell(ground(orbitPoints[i])));
         motion.redirect=target=>{
           const landed=motion.arrived;
           if(stopped()||failed||document.hidden||landed&&(!motion.accepting||!motion.resume))return false;
           const now=performance.now();
           const reached=RoomTravel.reached(travel.landings,travel.distance);
           const at=landed?reached:reached+1;
           const window=windowAt(reached),{skip,points,copy}=window;
           // Include only a junction and any forced transit after it. The
           // planner never walks the retired prefix when the player taps.
           const change=WaypointTree.plan(walk,frame.floor,cells,at,target,skip);
           if(!change||landed&&change.path.length===at-skip||
              motion.interrupted!=null&&motion.interrupted<=base+skip+change.at)return false;
           const path=route.path.slice(skip,skip+change.at).map(copy);
           for(let i=change.at;i<change.path.length;i++){
             const [x,y,z]=change.path[i];
             path.push(points.push([x+.5,y+.5,z])-1);
           }
           const next=plan(path,change.follower,points,window.start);
           if(!next)return false;
           if(landed){
             if(!trip.continue(base+at,target))return false;
             // The clock pauses at rest. Keep the gait and reached prefix,
             // excluding all dwell time from the next leg's distance.
             travel.start=now-travel.distance*travel.period;
             motion.departure=now;
             motion.arrived=motion.accepting=false;
             globalThis.AppTrace?.settle(motion.queued,1,41);
             motion.queued=null;
           }else{
             trip.reach(base+reached);
             if(!trip.redirect(base+at,target))return false;
           }
           saved=base+reached;
           motion.interrupted=null;
           route.intent=null;
           route.redirected=true;
           motion.seat=change.follower;
           install(window,path,change.path,next);
           globalThis.AppTrace?.mark(59,1,24);
           globalThis.WalkDebug?.trace?.redirect(route.length,performance.now()-now);
           if(landed){
             const wake=motion.resume;
             motion.resume=null;
             // Stop is live immediately. Draw once with the first moving
             // pose instead of submitting another full frame at rest.
             wake(true);controls();
           }else paint();
           return true;
         };
       }
       const result=trip?.reply.catch(()=>{failed=true;motion.finish?.();return null});
       if(reduce.matches||options.still)paint();
       // Only the final accepted reply can replace this observer. At a
       // validated landing, a tap may wake the same loop before that reply.
       result?.then(()=>motion.resume?.(false));
       let at;
       for(;;){
         while(!failed&&!stopped()&&travel.distance<travel.landings[motion.limit]){
           const now=await nextFrame();
           if(failed||stopped()||route.commit&&document.hidden)break;
           const end=travel.landings[motion.limit];
           // Input can arrive after the frame timestamp but before its callback.
           const start=motion.departure??travel.start;
           const stamp=now<=start?Math.max(now,performance.now()):now;
           const d=reduce.matches||options.still?(stamp-start<300?0:end):
             RoomTravel.sample(stamp-travel.start,travel.period,end);
           if(d<=travel.distance)continue;
           if(!travel.distance||motion.departure!=null){motion.departure=null;resumeCamera()}
           const n=render(d);
           if(base+n>=saved+4&&n<motion.limit){saved=base+n;trip.reach(saved)}
         }
         at=Math.min(motion.limit,RoomTravel.reached(travel.landings,travel.distance));
         if(route.commit){
           motion.committing=false;
           if(at!==1||stopped()||document.hidden){reset();return}
           pending=null;done=true;controls();route.commit();return;
         }
         globalThis.WalkDebug?.trace?.landing();
         const finished=!failed&&!stopped()&&motion.interrupted==null&&at===motion.limit;
         const accepting=finished&&!route.intent;
         if(finished&&route.intent){
           route.intent.clock={at:travel.start+travel.total*travel.period,period:travel.period,phase:travel.total};
         }
         const extendable=accepting&&(route.redirected||!route.target?.passage);
         if(extendable&&cells&&at>2){
           const window=windowAt(at);
           const path=route.path.slice(window.skip).map(window.copy);
           // Normal trailing seats are one cell behind, while passages
           // may explicitly seat both actors on the final square.
           const next=plan(path,motion.seat,window.points,window.start);
           if(next){
             install(window,path,cells.slice(window.skip),next);
             at=motion.limit;travel.distance=travel.total;
             motion.behind=motion.trail?.total??0;
           }
         }
         const open=extendable&&motion.redirect&&trip.continue&&trip.landing?.(base+at,()=>{
           if(motion.resume&&motion.queued?.marker)motion.redirect(WaypointTree.cell(motion.queued.marker));
         });
         if(!extendable||!motion.redirect||!trip.continue||!trip.landing)trip.reach(Math.min(base+at,motion.interrupted??Infinity),true);
         if(!at&&!failed&&stopped()&&trip.release){
           trip.release();
           if(!disposed){motion.committing=false;reset()}
           return;
         }
         if(!disposed&&orbit&&travel.distance!==travel.landings[at])render(travel.landings[at]);
         if(!disposed){
           // Keep Stop active through an approach awaiting its live offer.
           motion.arrived=!route.intent||!finished;
           motion.accepting=accepting;
           controls();
           // render() already drew the exact destination in this callback.
           // A stopped or interrupted walk may still show an old path.
           if(orbit&&live()&&(!accepting||cameraMode!=='free'&&!inspecting))paint();
         }
         if(!open||!await new Promise(resolve=>{motion.resume=resolve}))break;
       }
       motion.resume=null;
       const latest=await result;
       if(disposed)return;
       if(latest===options.view){motion.committing=false;reset();return}
       const complete=!stopped()&&!latest?.stopped&&motion.interrupted==null&&at===motion.limit;
       if(!complete)globalThis.AppTrace?.settle(motion.queued,3,25);
       options.settled(latest,complete?route.intent:null,complete?motion.queued:null);
     }catch{
       trip?.reach(base+Math.min(motion.limit,RoomTravel.reached(travel.landings,travel.distance)),true);
       if(!disposed)options.settled(null);
     }finally{
       if(!route.commit&&!trip)globalThis.WalkDebug?.trace?.end();
     }
   }
   let barriers;
   function nearTap(x,y,sx,sy,surface){
     if(!barriers){
       barriers=[...(frame.floor?.walls||[])];
       for(const [i,j,u,v] of frame.orbit?.terrain?.area?.walls||[]){
         const [a,b]=orbit.world([i+(u>0?1:0),j+(v>0?1:0),0]);
         barriers.push([[a,b],[a+Math.abs(v),b+Math.abs(u)]]);
       }
     }
     // A high visible face can project onto a legal tile beyond a wall.
     // Compare the hit and destination at the same height in that case.
     const near=snap(x,y,sx,sy,barriers,surface?([i,j])=>orbit.project([i,j,surface.z]):null);
     if(orbit.tapBounds&&walk?.nearby)near.bounds=(low,high)=>{
       const [a,b,c,d]=orbit.tapBounds(x,y,sx,sy,low,high),[i,j]=frame.floor?.offset??[0,0];
       return [a-i,b-j,c-i,d-j];
     };
     return near;
   }
   function square([a,b,z],lift=0){
     const [dx,dy]=frame.floor?.offset??[0,0];
     const heights=samples?.[[Math.floor(a-dx),Math.floor(b-dy)]]?.corners;
     return [[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([i,j],k)=>orbit.project([a+i,b+j,(heights?.[k]??z)+lift]));
   }
   function thresholdHit(at,x,y){
     if(covers(square(at),x,y))return true;
     // The space between the jambs has no triangles. Use the same
     // orientation and dimensions as CampaignScenery.threshold. Never
     // project an invisible upright over the floor on the cut side.
     const [a,b,z]=at;
     for(const [i,j,u,v] of frame.orbit.terrain?.area?.openings??[]){
       if(i!==Math.floor(a)||j!==Math.floor(b))continue;
       const edge=(t,h)=>orbit.project([a+u*.47+v*t,b+v*.47+u*t,z+h]);
       if(edge(0,0)[1]>=orbit.project(at)[1])continue;
       if(covers([edge(-.5,0),edge(.5,0),edge(.5,1.34),edge(-.5,1.34)],x,y))return true;
     }
     return false;
   }
   function floorTap(x,y,surface,near){
     if(!orbit||!walk||!options.submitRoute)return false;
     // Test the actual projected square at its admitted elevation. A close
     // screen-space neighbor across a wall must never win a radius search.
     const hits=[];
     // Once walking, the old starting square is also a possible return.
     function* rows(){
       yield* near.bounds?walk.nearby(near.bounds):walk.targets.values();
       if(pending&&(pending.redirect||actors[0]!==original[0]))yield {end:original[0]};
     }
     for(const r of rows()){
       const at=orbitPoints[r.end??r.path.at(-1)],corners=square(at),inside=covers(corners,x,y);
       if(inside)hits.push(r);
       if(samples||ground(at)[2]===walk.here[2])near.offer(corners,r,at,inside);
     }
     if(hits.length!==1)return false;
     const at=orbitPoints[hits[0].end??hits[0].path.at(-1)];
     if(orbit.covered(x,y,at[2],surface))return false;
     if(pending){destination(hits[0]);return true}
     const f=frame.floor;
     const [a,b]=at;
     const offer=f?.waypoints?.find(t=>!t.deck&&t.room===walk.key&&t.cell[0]===Math.floor(a)&&t.cell[1]===Math.floor(b));
     if(offer)waypoint(offer);
     else destination(hits[0]);
     return true;
   }
   function deckPixel(level,x,y){
     const [dx,dy,z]=level.offset;
     return orbit.project(deck([x+dx,y+dy,z]));
   }
   function rememberedTap(u,v,surface,near){
     const f=frame.floor;
     if(!walk||!orbit||!f?.cells?.length||!options.submitRoute)return false;
     const known=new Map();
     for(const t of f.waypoints??[]){
       if(t.deck)continue;
       const key=t.cell.join();
       known.set(key,known.has(key)?null:t);
     }
     const hits=f.cells.filter(([x,y])=>{
       const poly=[[x,y,0],[x+1,y,0],[x+1,y+1,0],[x,y+1,0]].map(orbit.project);
       const target=known.get([x,y].join()),inside=covers(poly,u,v);
       if(target&&target.path.every(p=>!p[2]))near.offer(poly,target,[x+.5,y+.5],inside);
       return inside;
     });
     if(hits.length!==1||orbit.covered(u,v,0,surface))return false;
     const [x,y]=hits[0],targets=(f.waypoints??[]).filter(t=>!t.deck&&t.cell[0]===x&&t.cell[1]===y);
     if(targets.length===1){
       waypoint(targets[0]);return true;
     }
     return false;
   }
   function otherLevelTap(u,v,surface){
     const f=frame.floor;
     if(!walk||!orbit||!options.submitRoute||surface||topDown()||!f?.levels?.length)return false;
     // The active scene wins its own depth pass. Elsewhere, first pick
     // the uppermost drawn tile, even when it is not a legal destination.
     for(const l of [...f.levels].sort((a,b)=>b.offset[2]-a.offset[2])){
       const hits=l.cells.filter(([x,y])=>covers([[x,y],[x+1,y],[x+1,y+1],[x,y+1]]
         .map(([a,b])=>deckPixel(l,a,b)),u,v));
       if(!hits.length)continue;
       if(hits.length!==1||l.preview)return true;
       const [x,y]=hits[0],choices=f.waypoints?.filter(t=>t.deck===l.key&&t.cell[0]===x&&t.cell[1]===y);
       if(choices?.length===1){
         waypoint(choices[0]);
       }
       return true;
     }
     return false;
   }
   // The host checks the revision. Resolve the exact visible portal again
   // here so that a stale pin cannot turn into a different room action.
   function pinned(id){return loaded&&!disposed&&choices.some(c=>c.enabled&&c.choice===id)}
   function unpinned(id){
     return loaded&&!disposed&&!frame.portals.some(p=>p.choice===id)&&passagePath(id);
   }
   function binding(c){
     const action=options.view.actions.find(a=>a.id===c.choice);
     return JSON.stringify([walk?.key,action?.verb,action?.passageKey,c.label,absolute(orbitPoints[c.point])]);
   }
   // At a delayed landing the visible threshold may still belong to the
   // departure room. Carry its two measured cells, never the old command.
   function opening(c){
     if(!c.enabled||!c.door||c.at==null||!frame.floor?.world)return;
     const far=passagePath(c.choice)?.at(-1);
     if(!far)return;
     return [absolute(WaypointTree.cell(ground(orbitPoints[c.at]))).join(),absolute(far).join()];
   }
   // Only semantic inputs cross a decision boundary. The new frame owns
   // every choice, collision test, route, HUD panel and command.
   function resumeInput(input){
     globalThis.AppTrace?.settle(input,1,41);
     if(!ready()||!walk||!orbit)return;
     if(input.hud)return hud?.activate?.(input.hud);
     if(input.world){
       const at=input.world.map((x,i)=>x-(frame.floor?.world?.[i]??0));
       const local=at.map((x,i)=>x-(frame.floor?.offset?.[i]??0));
       const offer=input.room===walk.key&&walk.targets.get(local.join());
       if(offer)return destination(offer);
       const rows=frame.floor?.waypoints?.filter(w=>w.room===input.room&&
         w.path.at(-1).every((x,i)=>x+(i===2?0:.5)===at[i]));
       if(rows?.length===1)waypoint(rows[0]);
     }else if(input.hits){
       if(input.opening&&input.room!==walk.key){
         const [home,landing]=input.opening;
         if(absolute(WaypointTree.cell(ground(orbitPoints[original[0]]))).join()!==landing)return;
         const back=choices.filter(c=>{
           const edge=opening(c);
           return edge&&edge[0]===landing&&edge[1]===home;
         });
         if(back.length===1)resolve([{c:back[0],cross:true}],input,input.direct);
         return;
       }
       const hits=[];
       for(const {key,cross} of input.hits){
         const rows=choices.filter(c=>c.enabled&&binding(c)===key);
         if(rows.length!==1)return;
         hits.push({c:rows[0],cross});
       }
       resolve(hits,input);
     }
   }
   function resolve(hits,e,direct=false){
     if(!hits.length||picker.open)return;
     if(pending){
       if(!pending.arrived&&hits.every(h=>h.c===hits[0].c)&&hits[0].c.door&&hits[0].cross)
         redirectOpening(hits[0].c.choice);
       if(pending.accepting)queueArrival({hits:hits.map(({c,cross})=>({key:binding(c),cross})),
         room:walk.key,direct,opening:hits.every(h=>h.cross&&h.c===hits[0].c)&&opening(hits[0].c),
         clientX:e.clientX,clientY:e.clientY});
       return;
     }
     hits=hits.filter((h,i,l)=>l.findIndex(q=>q.c===h.c&&q.cross===h.cross)===i);
     if(hud&&hits.every(h=>h.cross)){
       if(hits.length!==1||!hits[0].c.door||!direct&&picks?.groups.get(hits[0].c)?.rows.length>1){
         const rows=new Set(),groups=new Set();
         for(const {c} of hits){
           const group=picks?.groups.get(c);
           groups.add(group||c);
           for(const row of group?.rows??[c]){
             if(row.enabled&&(!options.allowed||options.allowed(row)))rows.add(row.choice);
           }
         }
         if(rows.size)hud.select?.({label:groups.size===1?[...groups][0].label:'Choose a target',
           choices:[...rows],x:e.clientX,y:e.clientY});
         return;
       }
       hud.dismiss?.();
     }
     if(hits.length===1){route(hits[0].c,hits[0].cross);return}
     // Never break a tie by list order. Reuse the exact current actions and
     // keep a manual approach distinct from the decision to pass through.
     picker.replaceChildren();
     node(picker,'strong','prompt').textContent='Choose a target';
     for(const {c,cross} of hits){
       const row=node(picker,'button','action');
       row.disabled=!c.enabled;
       node(row,'span','number').textContent=choices.indexOf(c)+1;
       node(row,'span','label').textContent=cross?c.label:'Approach only · '+c.label;
       row.onclick=()=>{
         if(!picker.contains(row)||!dismiss())return;
         route(c,cross);
       };
     }
     const cancel=node(picker,'button','action');
     cancel.textContent='Back';cancel.onclick=dismiss;
     picker.showModal();
   }
   listen(picker,'cancel',e=>{e.preventDefault();dismiss()});
   function gesture(e){
     if(drag?.id!==e.pointerId)return;
     const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
     if(!drag.moved&&Math.hypot(dx,dy)>(hud?6:10)){
       drag.moved=true;hud?.dismiss?.();lastEmptyTap=0;
     }
     if(e.type!=='pointerup')return;
     const {moved,busy}=drag;drag=null;
     if(!live()){reset();return}
     if(moved){
       if(orbit)return;
       reset();
       if(Math.abs(dx)>Math.max(10,Math.abs(dy))){
         const next=dx>0?views.length-1:0;
         if(angle!==next){angle=next;paint();options.onViewChange?.(angle)}
       }
       return;
     }
     globalThis.AppTrace?.mark(58,1,18);
     if(busy&&!pending||hud?.blocked?.()||options.map?.expanded){globalThis.AppTrace?.mark(58,5,21);return}
     const b=board.getBoundingClientRect();
     if(!b.width||!b.height)return;
     const sx=b.width/board.width,sy=b.height/board.height;
     const u=(e.clientX-b.x)/sx,v=(e.clientY-b.y)/sy;
     if(u<0||v<0||u>=board.width||v>=board.height)return;
     if(combat){
       let hit=CombatOverlay.pick(targets,u,v);
       if(!hit&&orbit){
         const near=nearTap(u,v,sx,sy,orbit.surfaceAt?.(u,v));
         for(const h of targets)if(h.choice&&!h.z)near.offer(square(h.at,.02),h,h.at);
         hit=near.best();
         if(hit)tokenAt(hit.center,6,'#102532','#ffdb89');
       }
       if(!hit)globalThis.AppTrace?.mark(81,5,34);
       if(hit)hit.unit?hud?.select?.(hit.unit):hud?.move?.(hit.choice);
       return;
     }
     if(flightTap(u,v,e)){lastEmptyTap=0;return}
     const hits=[];
     const displayed=showHints?markers():null;
     // Moved pins may lie over a walkable square or another doorway.
     // Resolve the nearest visible sign before testing the surface below.
     if(displayed&&hud&&orbit){
       const signs=[];
       displayed.forEach((p,i)=>{
         if(!p)return;
         const d=Math.hypot((p[0]-u)*sx,(p[1]-v)*sy);
         if(d<=(choices[i].door?24:10))signs.push({c:choices[i],cross:true,d});
       });
       const closest=Math.min(...signs.map(h=>h.d));
       if(signs.some(h=>h.c.door)){
         lastEmptyTap=0;resolve(signs.filter(h=>h.d<=closest+1),e,true);return;
       }
     }
     for(const [choiceIndex,c] of choices.entries()){
       if(displayed&&!displayed[choiceIndex])continue;
       if(hud&&!c.door&&!displayed&&orbit)continue;
       // A live opening owns its projected threshold even with the wall
       // cut away. Outside the tile, yield to a real floor destination.
       if(hud&&orbit&&c.enabled&&c.door&&picks?.groups.has(c)){
         const [x,y]=point(c.point),d=Math.hypot((u-x)*sx,(v-y)*sy);
         const exact=thresholdHit(orbitPoints[c.point],u,v);
         if(exact||d<=24)hits.push({c,cross:true,exact,d});
         if(c.at===c.point)continue;
       }
       const approach=c.enabled&&c.at!==null&&c.at!==c.point;
       const link=orbit&&walk&&frame.walk.links?.find(l=>l.choice===c.choice&&l.near===c.at);
       if(link&&c.enabled&&link.far?.length===2&&link.far.every(Number.isFinite)){
         const [x,y]=orbit.project(orbit.world([...link.far,0]));
         if(Math.hypot(u-x,v-y)<=9){hits.push({c,cross:true,exact:true,d:0});continue}
       }
       if(orbit&&c.enabled&&(!hud||c.door)&&(c.at===null||passagePath(c.choice))&&
          Math.hypot(...point(c.point).map((n,i)=>n-(i?v:u)))<=9){
         hits.push({c,cross:true,exact:true,d:0});continue;
       }
       for(const id of (approach?[c.point,c.at]:[c.point])){
         const cross=id===c.point,[x,y]=cross&&displayed?displayed[choiceIndex]:point(id);
         const d=Math.hypot((u-x)*sx,(v-y)*sy);
         const inside=!orbit&&cross&&covers(views[angle].hits.get(id),u,v);
         if(hud&&!c.door&&!displayed&&!inside)continue;
         const exact=inside||Math.hypot(u-x,v-y)<=(cross?10:6);
         if(exact||displayed&&d<22)hits.push({c,cross:cross||!!link||!!hud||!!passagePath(c.choice),exact,d});
       }
     }
     const exact=hits.filter(h=>h.exact);
     // A measured opening and an NPC can share one building mesh.
     // A unique hit on the actual door owns that threshold. Keep the
     // chooser on the shared facade and wherever doors overlap.
     const doors=exact.filter(h=>h.c.door&&h.cross&&h.c.enabled);
     if(doors.length===1&&options.view?.actions?.some(a=>a.id===doors[0].c.choice&&a.passageKey)){
       lastEmptyTap=0;resolve(doors,e,true);return;
     }
     const surface=hud&&orbit?orbit.surfaceAt?.(u,v):undefined;
     const group=surface&&picks?.faces[surface.index];
     if(group&&(!displayed||!exact.length||group.rows.some(c=>c.door))){
       lastEmptyTap=0;resolve(group.rows.map(c=>({c,cross:true})),e);return;
     }
     if(exact.length){lastEmptyTap=0;resolve(exact,e);return}
     const near=nearTap(u,v,sx,sy,surface);
     if(hud?.dismiss?.()||floorTap(u,v,surface,near)||rememberedTap(u,v,surface,near)||otherLevelTap(u,v,surface)){lastEmptyTap=0;return}
     const best=Math.min(...hits.map(h=>h.d));
     if(hits.length){lastEmptyTap=0;resolve(hits.filter(h=>h.d<=best+4),e);return}
     const move=near.best();
     if(move){
       lastEmptyTap=0;
       if(move.via)waypoint(move);
       else destination(move);
       return;
     }
     if(orbit&&!pending){
       const now=Date.now();
       // Trying two different covered squares isn't a recenter gesture.
       if(lastEmptyTap&&now-lastEmptyTap.time<350&&Math.hypot(e.clientX-lastEmptyTap.x,e.clientY-lastEmptyTap.y)<14&&
          actors[0]!==null){try{findMe(false)}catch{}lastEmptyTap=0}
       else lastEmptyTap={time:now,x:e.clientX,y:e.clientY};
     }
   }
   listen(board,'pointerdown',e=>{
     if(hud?.blocked?.()||options.map?.expanded)return;
     if(hud&&e.pointerType==='touch'&&!e.isPrimary&&!touches.size&&!drag)return;
     if(orbit){
       if(!live()||e.button!==0||picker.open)return;
       touches.set(e.pointerId,{x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY});
       if(touches.size===1)drag={x:e.clientX,y:e.clientY,id:e.pointerId,busy:!!pending,moved:false};
       else if(drag){
         if(!drag.moved)hud?.dismiss?.();
         drag.moved=true;lastEmptyTap=0;
         if(touches.size===2){
           const [a,b]=touches.values();
           drag.mid=[(a.x+b.x)/2,(a.y+b.y)/2];
           drag.span=Math.hypot(a.x-b.x,a.y-b.y);
           drag.scale=orbit.camera().scale;
         }
       }
       board.setPointerCapture(e.pointerId);return;
     }
     if(drag&&hud){drag=null;hud.dismiss?.();return}
     if(!live()||!e.isPrimary||e.button!==0||drag)return;
     drag={x:e.clientX,y:e.clientY,id:e.pointerId,busy:!!pending};
     board.setPointerCapture(e.pointerId);
   });
   listen(board,'pointermove',e=>{
     if(!orbit){gesture(e);return}
     const p=touches.get(e.pointerId);if(!p)return;
     const b=board.getBoundingClientRect();if(!b.width||!b.height)return;
     const before=[...touches.values()].map(q=>({x:q.x,y:q.y}));
     p.x=e.clientX;p.y=e.clientY;
     const after=[...touches.values()];
     if(drag&&!drag.moved&&Math.hypot(p.x-p.startX,p.y-p.startY)>6){
       drag.moved=true;hud?.dismiss?.();lastEmptyTap=0;
     }
     try{
       if(after.length===1&&drag?.moved&&!drag.mid){
         const dx=(p.x-before[0].x)*board.width/b.width,dy=(p.y-before[0].y)*board.height/b.height;
         if(topDown()){inspect(true);orbit.pan(dx,dy)}
         else orbit.rotate(dx,dy);
       }
       else if(after.length===2){
         if(drag)drag.moved=true;
         const mid=q=>[(q[0].x+q[1].x)/2,(q[0].y+q[1].y)/2],a=mid(before),c=mid(after);
         const n=Math.hypot(after[0].x-after[1].x,after[0].y-after[1].y);
         // Android delivers the two fingers separately. Half a pinch
         // can reach a zoom limit mid-pan. Refer to the starting span
         // so the second finger restores the exact scale.
         const factor=drag?.span>0&&n>0?drag.scale*n/(drag.span*orbit.camera().scale):1;
         if(cameraMode!=='free'&&canFollow()&&!inspecting){
           if(factor!==1)orbit.zoom(factor,board.width/2,board.height/2,true);
           if(drag?.mid&&Math.hypot(c[0]-drag.mid[0],c[1]-drag.mid[1])>8+Math.abs(n-drag.span)*.5){
             inspect(true);
             orbit.pan((c[0]-drag.mid[0])*board.width/b.width,(c[1]-drag.mid[1])*board.height/b.height);
           }
         }else{
           orbit.pan((c[0]-a[0])*board.width/b.width,(c[1]-a[1])*board.height/b.height);
           if(factor!==1)orbit.zoom(factor,(c[0]-b.x)*board.width/b.width,(c[1]-b.y)*board.height/b.height);
         }
       }
       if(drag?.moved)paint();
     }catch{try{orbit.dispose()}catch{}orbit=null;orbitPoints=null;touches.clear();drag=null;paint()}
   });
   listen(board,'pointerup',e=>{
     if(!orbit){gesture(e);return}
     const p=touches.get(e.pointerId);if(!p)return;
     touches.delete(e.pointerId);
     if(touches.size){if(drag)drag.moved=true;return}
     if(drag?.id===e.pointerId&&!drag.moved){gesture(e);return}
     drag=null;
   });
   listen(board,'lostpointercapture',e=>{if(orbit){touches.delete(e.pointerId);if(!touches.size)drag=null}else if(drag?.id===e.pointerId)reset()});
   listen(root,'pointercancel',e=>{
     if(orbit&&touches.has(e.pointerId)){touches.clear();drag=null;return}
     reset();
   },true);
   // The WebView can retarget the touch's synthesized click after releasing
   // pointer capture hides Stop or opens an object panel. The map handles
   // pointer events itself, so it needs no compatibility mouse events.
   if(hud)board.addEventListener('touchstart',e=>{
     if(e.cancelable)e.preventDefault();
   },{passive:false,signal:events.signal});
   let stopPress=false;
   listen(root,'pointerdown',e=>{
     if(e.isPrimary&&e.button===0)stopPress=stop.contains(e.target);
   },true);
   stop.addEventListener('touchstart',e=>{
     if(pending&&e.cancelable)e.preventDefault();
   },{passive:false,signal:events.signal});
   listen(buttons,'click',e=>{
     if(stopPress&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation()}
   },true);
   // A held Stop press must prevent commitment even before the click fires.
   listen(stop,'pointerdown',e=>{
     if(pending&&e.isPrimary&&e.button===0){globalThis.AppTrace?.mark(59,3,25);stopping=true;stop.setPointerCapture(e.pointerId)}
   });
   listen(stop,'lostpointercapture',()=>{if(stopping)reset()});
   listen(stop,'click',reset);
   for(const name of ['blur','pagehide'])listen(window,name,reset);
   if(!adaptive)listen(window,'resize',reset);
   listen(window,'pagehide',persistCamera);
   listen(document,'visibilitychange',()=>{if(document.hidden)persistCamera()});
   listen(document,'visibilitychange',()=>{if(document.hidden)reset()});
   for(const name of ['pointerdown','pointermove','pointerup','click','wheel'])listen(root,name,e=>e.stopPropagation());
   const observer=new MutationObserver(()=>{if(!attached())dispose()});
   // Replacing an outer panel must release window listeners too.
   for(let el=stage;el;el=el.parentNode)observer.observe(el,{childList:true});
   function dispose(stay=false){
     if(disposed)return;
     if(!stay)persistCamera();
     sizing?.disconnect();
     cancelSettle();
     if(orbit){try{orbit.dispose()}catch{}orbit=null;orbitPoints=null}touches.clear();
     disposed=true;loaded=false;underlay=null;reset();observer.disconnect();events.abort();
     blockMap(false);
     options.signal?.removeEventListener('abort',dispose);
     stop.disabled=true;buttons.replaceChildren();if(!retained)board.width=board.height=1;
     if(hud){stop.remove();tools.remove()}
     views=choices=original=actors=[];picks=refocus=null;
     if(stay===true&&retained){tray.remove();picker.remove();root.removeAttribute('data-moving')}
     else root.remove();
     if(mounted.get(host)===instance)mounted.delete(host);
   }
   function check(ok){if(!ok)throw new Error('Room unavailable')}
   function canRefresh(v){
     const next=v.frame;
     return live()&&vector&&adaptive&&orbit&&pending?.accepting&&!pending.cancelled&&!stopping&&
       !combat&&!v.combat&&!v.pending&&!v.encounter&&!v.aiming&&!v.outcome&&!v.paused&&!v.dark&&
       !v.rollPrompt&&!v.stopped&&v.actor===slot&&next?.vector===1&&next.walk&&next.orbit&&
       next.floor&&frame.worldId===next.worldId&&frame.floorId===next.floorId&&
       (frame.floor?.world&&next.floor.world||v.place===options.view.place);
   }
   function refresh(next,choose,fresh){
     // Only the observation changes. The board, gestures, camera mode,
     // in-progress pointer capture, Stop and window listeners stay live.
     cancelSettle();dismiss();
     if(drag)drag.busy=false;
     held=fresh.handoff;initialTop=topDown();
     frame=next;options=fresh;onChoose=choose;hud=options.hud;
     samples=frame.orbit.terrain?.area?.land?.tiles;
     continuous=!!(held.floor?.world&&frame.floor.world);
     prior=rebase(held.lens);alternate=prior.alternate;
     returnLens=prior.follow?.lens??null;
     localKey=options.play?JSON.stringify([options.play,frame.worldId,frame.floorId,cameraKey()]):cameraKey();
     board.style.filter=options.view.sheet?.visualEffects?.includes('invert')?'invert(1)':'';
     held.contact=null;
     pending=walk=picks=barriers=null;
     retained=false;choices=[];buttons.replaceChildren();decor=[];
     const previousOrbit=orbit;
     orbit=orbitPoints=null;
     instance.ready=prepare(previousOrbit);
     previousOrbit.dispose();
     return instance;
   }
   function readMarkers(size){
       const index=id=>{check(Number.isInteger(id)&&id>=0&&id<size);return id};
       const optional=id=>id===null?null:index(id);
       original=frame.actors.map(optional);actors=original.slice();
       const chart=hud&&options.view?.chart?.chart;
       const links=chart?.floors?.find(f=>f.id===chart.floor)?.links;
       for(const [portal,c] of frame.portals.entries()){
         if(!c||c.hidden||c.secret||c.visible===false||c.discovered===false||typeof c.available!=='boolean'||
            typeof c.label!=='string'||!c.label.trim())continue;
         const enabled=c.available===true&&!c.disabled;
         if(hud&&!enabled)continue;
         if(enabled&&(typeof c.choice!=='string'||!c.choice.trim()||
             options.allowed&&!options.allowed(c)))continue;
         if(enabled)check(!choices.some(row=>row.enabled&&row.choice===c.choice));
         const door=!!hud&&options.view?.actions?.some(a=>a.id===c.choice&&a.verb==='go');
         const kind=door&&links?.find(l=>l.id===c.choice)?.kind;
         const stairs=kind==='down'?'↓':kind==='up'?'↑':'';
         choices.push({portal,door,stairs,point:index(c.point),at:optional(c.at),enabled,label:c.label,choice:c.choice});
       }
   }
   function labelMarkers(){
       choices.forEach((c,i)=>{
         const button=c.button=node(buttons,'button','action'),number=node(button,'span','number');
         number.setAttribute('aria-hidden','true');number.textContent=i+1;
         node(button,'span','label').textContent=c.label;
         button.onclick=()=>route(c,true);
       });
   }
   // Every geometry and sight input must be the worker-retained value.
   // A new floor, changed door mesh or unrecognized field takes prepare().
   function unchanged(before,after,except){
     return Object.keys(before).length===Object.keys(after).length&&
       Object.keys(before).every(k=>Object.hasOwn(after,k)&&(except.includes(k)||before[k]===after[k]));
   }
   function canLand(v){
     const f=v.frame;
     return canRefresh(v)&&frame.orbit.terrain&&WaypointTree.nearest?.(v)&&
       unchanged(frame,f,['orbit','floor','walk','approaches','actors','portals','picks'])&&
       unchanged(frame.floor,f.floor,['passages','waypoints','nav','effects'])&&
       unchanged(frame.orbit,f.orbit,['points','focus']);
   }
   function land(v,memory){
     const next=readTravel(v);
     if(!next)return false;
     if(drag)drag.busy=false;
     frame=v.frame;options.view=v;options.memory=memory;
     if(v.sight?.room!==witness&&(v.sight?.room||witness))remember(decor);
     pending=null;walk=next;setFacing();
     const [dx,dy]=frame.floor.offset;
     orbitPoints=dx||dy?frame.orbit.points.map(orbit.world):frame.orbit.points.slice();
     choices=[];readMarkers(orbitPoints.length);
     choices=choices.filter(c=>!tapStep(c.choice));
     picks=bindPicks(frame.picks,choices,frame.orbit.tri.length,sameAnchor);
     // The HUD owns the visible actions. Never regenerate the hidden
     // duplicate tray on every step, or keep its old action listeners.
     if(buttons.firstChild)buttons.replaceChildren();
     if(!tray.hidden)labelMarkers();
     controls();
     // The final pose is already visible. A subsequent tap can replace
     // this redraw with its own first stride, never an extra idle frame.
     cancelSettle();
     settleFrame=requestAnimationFrame(()=>{
       settleFrame=null;
       if(v===options.view&&live()&&orbit&&!pending)paint();
     });
     memory?.then(rows=>{
       if(v===options.view&&live()&&(rows?.length||decor.length)&&remember(rows))paint();
     }).catch(()=>{});
     return true;
   }
   async function prepare(previousOrbit=null){
     try{
       check(attached()&&!options.signal?.aborted&&typeof onChoose==='function'&&pen);
       const {width:w,height:h}=frame;
       check([w,h].every(n=>Number.isInteger(n)&&n>0&&n<=2048));
       check((vector||Array.isArray(frame.views)&&frame.views.length===2)&&Array.isArray(frame.portals));
       const size=vector?frame.orbit.points.length:frame.views[0].points.length;
       readMarkers(size);
       const decoded=vector?[]:frame.views.map(v=>{
         check(typeof v.image==='string'&&v.image.startsWith('data:image/png;base64,iVBORw0KGgo'));
         check(v.points.length===size);
         const points=v.points.map(p=>{
           check(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite));
           return p.slice();
         });
         // Optional silhouettes use native image coordinates. Only an already
         // approved, unique point can gain a larger physical hit surface.
         const hits=new Map();
         if(v.hits!==undefined){
           check(Array.isArray(v.hits)&&v.hits.length<=64);
           for(const {point:id,polygon} of v.hits){
             if(choices.filter(c=>c.point===id).length!==1)continue;
             check(!hits.has(id)&&Array.isArray(polygon)&&polygon.length>=3&&polygon.length<=8);
             hits.set(id,polygon.map(p=>{
               check(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&
                 p[0]>=0&&p[0]<w&&p[1]>=0&&p[1]<h);
               return p.slice();
             }));
           }
         }
         const image=new Image();image.src=v.image;
         return {image,points,hits};
       });
       check(attached());
       views=decoded;
       // Only an exploration vector view uses a host-sized projection.
       // PNG silhouettes, reader coordinates and request widths stay native.
       if(adaptive)root.hidden=false;
       const [width,height]=adaptive?viewport():[w,h];
       if(board.width!==width)board.width=width;
       if(board.height!==height)board.height=height;
       if(frame.orbit&&typeof RoomOrbit!=='undefined'){
         try{
           const points=frame.orbit.points;
           if(Array.isArray(points)&&points.length===size&&points.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite))){
             const camera=resized(prior,width);
             const liveMesh=combat?CombatMarkers.decorate(frame,combat):frame.orbit;
             orbit=RoomOrbit.create(liveMesh,width,height,frame.floor,camera,!!hud,initialTop,previousOrbit);
             if(orbit)orbitPoints=points.map(p=>orbit.world?orbit.world(p):p.slice());
             // On a first visit a doorway can be at the very edge of a
             // long floor. Frame the player once, never a later waypoint.
             const start=orbitPoints?.[actors[0]];
             if(held&&!continuous&&start&&frame.floor&&(frame.dark||held.dark||held.place!==options.view.place)&&!camera?.expanded){
               // Only translate on a floor change. Never refit the new room.
               const point=held.feet&&camera?.target?
                 start.map((x,i)=>x+camera.target[i]-held.feet[i]):[start[0],start[1],start[2]+.68];
               orbit.track(point,camera);
               aimTime=performance.now();
             }
             if(adaptive&&!camera&&start&&frame.floor){
               const [x,y]=orbit.project(start);
               if(!held&&!previous&&!initialTop&&orbit.camera().scale<Math.min(width,height)/7)
                 orbit.recenter(start,true);
               else if(x<width*.15||x>width*.85||y<height*.22||y>height*.8)orbit.recenter(start);
             }
           }
         }catch{orbit=null;orbitPoints=null}
       }
       if(orbit&&options.view?.frame===frame&&typeof RoomTravel!=='undefined'){
         try{walk=readTravel(options.view,options.localRoutes);setFacing()}catch{walk=null}
       }
       if(walk)choices=choices.filter(c=>!tapStep(c.choice));
       if(hud&&orbit)picks=bindPicks(frame.picks,choices,frame.orbit.tri.length,sameAnchor);
       // The PNG pair is a fallback. A functioning 3D view never waits
       // for either decoder. Losing the context uses the same pair.
       if(vector&&!orbit){root.hidden=true;needFallback();return false}
       const fallback=Promise.all(views.map(async({image})=>{
         await image.decode();
         check(image.naturalWidth===w&&image.naturalHeight===h);
       }));
       if(!orbit){root.hidden=true;await fallback;check(attached())}
       else fallback.then(()=>{if(!orbit&&live())paint()},()=>{if(!orbit)dispose()});
       labelMarkers();
       tray.hidden=!!hud||!choices.length&&!walk?.targets.size;
       if(!choices.length&&!tray.hidden)buttons.classList.add('rv-space');
       const hot=(options.immediate?.length||continuity?.length||options.view?.sight?.room)&&remember(options.immediate);
       loaded=true;updateTools();paint();controls();root.hidden=false;
       if(adaptive&&orbit&&!sizing){sizing=new ResizeObserver(fitStage);sizing.observe(stage)}
       if(orbit&&frame.floor&&options.memory){
         const observer=options.view;
         options.memory.then(tiles=>{
           // Equal cell coordinates need not contain equal observations.
           // Let the renderer check the actual geometry.
           if(observer!==options.view||(!hot&&!tiles?.length)||!attached()||!orbit||done||!remember(tiles))return;
           paint();
         }).catch(()=>{});
       }
       return true;
     }catch{dispose();return false}
   }
   function effects(draw){
     if(!live()||typeof draw!=='function')return null;
     underlay=draw;
     return {
       redraw(){if(underlay===draw&&live())paint()},
       dispose(){if(underlay===draw){underlay=null;if(live())paint()}}
     };
   }
   const instance={board,buttons,stop,tools,handoff,canRefresh,refresh,canLand,land,redraw(){if(live())paint()},hints,topDown,setTopDown,dispose,reset,back,travelToChoice,cross,manual,effects,
     cycleCamera,resumeCamera,get cameraMode(){return cameraMode},
     approach(id){const r=options.approaches?.get(id);return r?destination(r):approach(id)},
     renderStats(){return orbit?.stats?.()},
     queueArrival,resumeInput,
     get arrived(){return !!pending?.arrived&&live()&&!pending.cancelled&&!stopping},
     get walking(){return !!pending&&!pending.arrived},
     canTapStep:id=>!!tapStep(id),
     pinned,offers:id=>pinned(id)||!!unpinned(id)||!!frame.floor?.effects?.includes(id),
     sample:()=>({busy:!!pending&&!pending.arrived,actors:actors.slice(),angle,done,travel:pending?.travel})};
   mounted.set(host,instance);options.signal?.addEventListener('abort',dispose,{once:true});
   instance.ready=prepare();
   return instance;
 }
 return Object.freeze({mount,snap,get cameraMode(){return cameraMode}});
})();
