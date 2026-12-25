// Presentation only. Session UI owns the live options, event handlers and
// selected actor. No label, icon or client coordinate grants an action.
globalThis.ObjectHUD=(()=>{
 'use strict';
 const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;')
   .replaceAll('>','&gt;').replaceAll('"','&quot;');
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
 // Keep the same glyphs as the app and the selected portrait layout.
 const paths={
   free:'M12 2v20M2 12h20M8.7 5.3 12 2l3.3 3.3M8.7 18.7 12 22l3.3-3.3M5.3 8.7 2 12l3.3 3.3M18.7 8.7 22 12l-3.3 3.3',
   follow:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 1v5m0 12v5M1 12h5m12 0h5',
   sticky:'M4.3 14.2A8 8 0 1 0 5 8L3.5 9M3.5 3.8V9h5.2M12 18v5M18 12h5',
   target:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 1v5m0 12v5M1 12h5m12 0h5M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
   eye:'M1.4 12Q12-3 22.6 12Q12 27 1.4 12Z M15.45 12a3.45 3.45 0 1 1-6.9 0 3.45 3.45 0 1 1 6.9 0',
   'top-down':'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM9 3v18M15 3v18M3 9h18M3 15h18',
   angled:'M2.5 7 12 2l9.5 5v10L12 22l-9.5-5ZM2.5 7 12 12l9.5-5M12 12v10',
   rest:'M20 15A9 9 0 0 1 9 4 9 9 0 1 0 20 15Z M16 3v6m-3-3h6',
   sparkle:'M10 3Q10.5 11.5 18 13Q10.5 14.5 10 22Q9.5 14.5 2 13Q9.5 11.5 10 3Z M18.5 1v7.5M15 4.75h7 M19 18v4m-2-2h4',
   bag:'M8 7V4q4-4 8 0v3M5 9c-2 1-3 9-1 11s14 2 16 0c2-2 1-10-1-11 M6 6h12q3 0 3 4v2l-7 3M3 12v-2q0-4 3-4M3 12l7 3M10 13h4v4h-4z M7 16v4m10-4v4',
   say:'M19.5 11Q21 2 11 2 1 2 1 9q0 4 4 6l-1 4 5-3 3 .1 M14 18q-3-1-3-4 0-4 6-4t6 4q0 2-2 3.5l1 3.5-4-2h-1.5M6 8h7',
   menu:'M3.5 5.5h17M3.5 12h17M3.5 18.5h17',
   journal:'M11.9 6C9 3 5 3 1.8 4v15c3-1 6.8-1 10.2 1.7C15 18 19 18 22 19V4c-4-1-7 0-10 2v14 M15.8 3.9V12l1.7-1.7 1.6 1V3.5M5 8l4 1M5 11l4 1',
   list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
   hand:'M7 13V4a1.65 1.65 0 1 1 3.3 0v7.5V8a1.65 1.65 0 1 1 3.3 0v3.5-2.7a1.65 1.65 0 1 1 3.3 0v3.7-2a1.65 1.65 0 1 1 3.3 0v4.2q0 7-7 7-4.5 0-7-4L2.8 13q-1.1-2.8 1.65-2.7z',
   door:'M2 21H12M18 21h4M5 21V4h14v17M5 4l9.7-2v17.5L5 21M11 11v1',
   goblet:'M6.5 2h11l.8 6a6.3 6.3 0 1 1-12.6 0ZM6 7h12M12 14.5V21M7.5 21.5h9',
   fork:'M4 2v6a3 3 0 1 0 6 0V2M7 2v20M19 22V2q-4 .7-4 10h4',
   close:'M6 6l12 12M18 6 6 18',next:'m9 5 7 7-7 7'
 };
 const svg=(key,weight=1.65)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" '+
   'stroke-linecap="round" stroke-linejoin="round" stroke-width="'+weight+'"><path d="'+
   (Object.hasOwn(paths,key)?paths[key]:paths.hand)+'"/></svg>';
 const button=(key,label,body,style,extra='')=>'<button type="button" class="'+style+'" data-oh="'+key+
   '" aria-label="'+esc(label)+'" title="'+esc(label)+'" '+extra+'>'+body+'</button>';
 function portrait({name,hp,max,active},i){
   const health=Number.isFinite(hp)&&Number.isFinite(max)&&max>0;
   const initials=String(name||'').trim().split(/\s+/u).slice(0,2).map(s=>Array.from(s)[0]).join('').toUpperCase()||'?';
   const face=esc(initials);
   const bar=health?'<span class="oh-health" aria-hidden="true"><b style="width:'+clamp(100*hp/max,0,100)+'%"></b></span>':'';
   return button('party',name+(health?' · '+hp+' of '+max+' HP':''),
     '<span class="oh-face" aria-hidden="true">'+face+'</span>'+bar,'oh-portrait',
     'data-index="'+i+'"'+(active?' aria-current="true"':''));
 }
 // The glyph and name always describe the next view, including on resume.
 const viewTarget=topDown=>topDown?['angled','Return to angled view']:['top-down','Switch to top-down view'];
 // Keep a circle, its border and glyph in one cached texture. The buttons
 // and their active states remain real controls. Avoid replaying each
 // vector path on the map's graphics queue when the action strip changes.
 let cached=false;
 function cacheButtons(){
   if(cached)return;
   cached=true;
   try{
     if(!globalThis.Path2D||!document.head)return;
     const c=document.createElement('canvas');c.width=c.height=144;
     const p=c.getContext('2d',{willReadFrequently:true});
     p.setTransform(3,0,0,3,72,72);p.lineJoin=p.lineCap='round';
     const css=[];
     for(const [key,icon] of Object.entries({eye:'eye',view:'top-down',rest:'rest',
       powers:'sparkle',bag:'bag',ask:'say',menu:'menu',book:'journal'})){
       const modes=key==='eye'?['','[aria-pressed=true]']:
         key==='view'?['','[data-target=angled]']:[''];
       for(const mode of modes){
         const lit=!!mode&&key!=='view',g=p.createLinearGradient(-8,-23,8,23);
         g.addColorStop(0,'#163543f5');g.addColorStop(1,'#091b2aee');
         p.clearRect(-24,-24,48,48);
         p.fillStyle=lit?'#a6ebd5':g;p.strokeStyle=lit?'#c2f6e7':'#76939b99';
         p.lineWidth=1;p.beginPath();p.arc(0,0,23.4,0,2*Math.PI);p.fill();p.stroke();
         p.save();p.translate(-12,-12);p.lineWidth=1.65;p.strokeStyle=lit?'#0b2932':'#a1efdb';
         p.stroke(new Path2D(paths[key==='view'&&mode?'angled':icon]));p.restore();
         const src=c.toDataURL();
         if(!src.startsWith('data:image/png'))return;
         css.push('.oh-hud button.oh-round[data-oh="'+key+'"]'+mode+'{background:transparent url('+src+') center/contain no-repeat;border:0;box-shadow:none}');
       }
     }
     const styles=document.createElement('style');
     styles.textContent='@media (forced-colors:none){'+css.join('')+'.oh-hud button.oh-round:not([data-oh=camera]) svg{display:none}}';
     document.head.append(styles);
   }catch{/* Keep the original vector controls. */}
 }
 function setView(hud,topDown){
   const control=hud.querySelector('[data-oh="view"]');
   const [target,label]=viewTarget(topDown);
   if(control.dataset.target===target)return;
   control.dataset.target=target;
   control.title=label;
   control.setAttribute('aria-label',label);
   control.innerHTML=svg(target);
 }
 // Same 22px artwork in both HUDs. Show the selected mode, even while
 // Sticky Follow has temporarily let the player look away.
 const cameraNames={free:'Free',follow:'Follow',sticky:'Sticky Follow'};
 const cameraLabel=mode=>'Camera · '+cameraNames[mode]+'. Tap to change mode.';
 const cameraIcon=mode=>svg(mode,1.85).replace('</svg>',(mode==='free'?'':'<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/>')+'</svg>');
 function setCamera(control,mode,announce=false){
   if(!control||!Object.hasOwn(cameraNames,mode))return;
   control.dataset.mode=mode;
   control.title=cameraLabel(mode);
   control.setAttribute('aria-label',control.title);
   control.innerHTML=cameraIcon(mode);
   const host=control.closest('.oh-camera,.ch-field');
   host?.querySelector('.camera-name')?.remove();
   if(!host||!announce)return;
   const label=document.createElement('span');
   label.className='camera-name';label.textContent=cameraNames[mode];
   label.setAttribute('role','status');host.append(label);
   setTimeout(()=>label.remove(),1100);
 }
 function html({title,floor,party=[],count=0,ask=true,hints=false,topDown=false}){
   cacheButtons();
   const mode=globalThis.RoomView?.cameraMode??'sticky';
   const round=(key,label,icon,extra)=>button(key,label,svg(icon),'oh-round',extra);
   const [target,label]=viewTarget(topDown);
   const level=floor&&floor.trim().toLowerCase()!==title.trim().toLowerCase()?'<span class="oh-floor"><i></i><span>'+esc(floor)+'</span><i></i></span>':'';
   return '<div class="oh-hud">'+
     '<h1 class="oh-title" tabindex="0"><span>'+esc(title)+'</span>'+level+'</h1>'+
     '<div class="oh-party">'+party.map(portrait).join('')+'</div>'+
     '<div class="oh-camera">'+button('camera',cameraLabel(mode),cameraIcon(mode),'oh-round','data-mode="'+mode+'"')+
       round('eye','Highlight interactions','eye','aria-pressed="'+!!hints+'"')+
       round('view',label,target,'data-target="'+target+'"')+'</div>'+
     '<div class="oh-rail">'+round('rest','Rest','rest')+round('powers','Abilities and spells','sparkle')+
       round('bag','Inventory','bag')+round('ask','Ask the DM','say',ask?'':'disabled')+
       round('menu','Game menu','menu')+'</div>'+
     '<div class="oh-bottom">'+round('book','Narration and journal','journal')+
       button('all','All actions · '+count,'<i class="oh-list" aria-hidden="true"></i><span>All actions</span><b>'+esc(count)+'</b>','oh-pill')+
       button('stop','Stop','Stop','oh-pill oh-stop')+'</div></div>';
 }
 function row(label,icon='hand'){
   const node=document.createElement('button');
   node.type='button';node.className='oh-row';
   // Decorative alternatives for a belongings glyph. The button and its
   // event handler continue to come from the caller's original offer.
   if(icon==='bag'){
     if(/\bcrystalware\b/i.test(label))icon='goblet';
     else if(/\bsilverware\b/i.test(label))icon='fork';
   }
   node.innerHTML=svg(icon,1.5)+'<span>'+esc(label)+'</span>'+svg('next');
   return node;
 }
 const anchors=new WeakMap();
 function card({title,rows=[],anchor=null}){
   const panel=document.createElement('section');
   panel.className='oh-panel'+(anchor?' oh-card':'');
   panel.tabIndex=-1;
   panel.setAttribute('role','dialog');
   panel.setAttribute('aria-label',title);
   panel.innerHTML='<div class="oh-cap"><h2>'+esc(title)+'</h2>'+
     button('close','Close',svg('close'),'oh-close')+'</div><div class="oh-content"></div>'+
     (anchor?'<i aria-hidden="true" class="oh-leader"></i><i aria-hidden="true" class="oh-beak"></i>'+
       '<i aria-hidden="true" class="oh-pin">'+svg('hand')+'</i>':'');
   const content=panel.querySelector('.oh-content');
   rows.forEach((item,i)=>{
     if(item.nodeType){content.append(item);return}
     const choice=row(item.label,item.icon);
     choice.dataset.oh='choice';choice.dataset.index=i;
     content.append(choice);
   });
   anchors.set(panel,anchor);
   return panel;
 }
 // Measure only an open selection. The canvas and the camera never participate
 // in layout here. The point is in client CSS pixels, just like a pointer tap.
 function place(panel,anchor=anchors.get(panel)){
   const hud=panel.closest('.oh-hud');
   if(!hud||!panel.classList.contains('oh-card'))return;
   anchors.set(panel,anchor);
   const host=hud.getBoundingClientRect(),px=anchor?.x-host.left,py=anchor?.y-host.top;
   const {width,height}=host;
   const shown=px>=0&&px<=width&&py>=0&&py<=height;
   panel.classList.toggle('oh-attached',shown);
   if(!shown)return;
   const x=clamp(px,21,width-21),y=clamp(py,21,height-21);
   const box=selector=>hud.querySelector(selector).getBoundingClientRect();
   const rail=box('.oh-rail'),camera=box('.oh-camera'),title=box('.oh-title'),bottom=box('.oh-bottom');
   const party=box('.oh-party'),map=hud.parentElement.querySelector('#session-map')?.getBoundingClientRect();
   // Keep clear of the floating controls. On a short screen a lateral
   // placement leaves more room for the choices than above or below.
   const left=10,right=Math.min(camera.left,rail.left)-host.left-9;
   const top=Math.max(title.bottom,party.bottom,map?.bottom||0)-host.top+10;
   const base=bottom.top-host.top-10;
   const gap=34,below=base-y,above=y-top,down=below>=above||below>=gap+185;
   const available=(down?below:above)-gap;
   const before=Math.min(right,x-gap)-left,after=right-x-gap;
   const side=available<166&&Math.max(before,after)>=160;
   const span=side?Math.max(before,after):right-left;
   const limit=side?base-top:Math.max(114,available);
   const set=(key,n)=>panel.style.setProperty('--oh-'+key,n+'px');
   set('width',Math.max(136,span));
   set('height',Math.min(base-top,limit));
   const {width:w,height:h}=panel.getBoundingClientRect();
   let u,v,tx,ty,turn;
   if(side){
     const east=after>=before;
     u=east?x+gap:left+before-w;
     v=clamp(y-h/2,top,base-h);
     tx=east?0:w;ty=clamp(y-v,23,h-23);turn=east?315:135;
   }else{
     const space=down?below:above,offset=clamp(space-h,gap,139);
     v=clamp(down?y+offset:y-offset-h,top,base-h);
     u=clamp(x-w/2,left,right-w);
     tx=clamp(x-u,23,w-23);ty=down?0:h;turn=down?45:225;
   }
   set('x',u);set('y',v);set('tip-x',tx);set('tip-y',ty);
   set('pin-x',x-u);set('pin-y',y-v);
   const dx=u+tx-x,dy=v+ty-y;
   set('length',Math.hypot(dx,dy));
   panel.style.setProperty('--oh-slope',Math.atan2(dy,dx)+'rad');
   panel.style.setProperty('--oh-turn',turn+'deg');
 }
 return Object.freeze({html,row,card,place,setView,setCamera,svg});
})();
