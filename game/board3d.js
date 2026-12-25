// The map lives in the rules engine. The world, markers and transparent touch
// targets all use the same world coordinates and camera projection.
const Board3D=(()=>{
 'use strict';
 const radius=.64,treadSeconds=.051,landingSeconds=.14;
 const hexXY=p=>({x:Math.sqrt(3)*radius*(p.q+p.r*.5),y:radius*1.5*p.r});
 const same=(a,b)=>a&&b&&a.q===b.q&&a.r===b.r;
 const facing=(a,b)=>Math.atan2(b.x-a.x,a.y-b.y);
 const armor=o=>o.cls==='armor'||o.cls==='rune-armor';
 const hostile=o=>o.cls==='wolf'||armor(o);
 const color=o=>hostile(o)?[1,.45,.27,1]:o.cls==='wizard'?[.75,.76,1,1]:[.35,.99,.84,1];
 const gold=[1,.82,.45,1],mint=[.63,1,.91,1];
 let current,world,recent;
 function view(){
   if(!world){
     const canvas=document.createElement('canvas');
     canvas.setAttribute('aria-hidden','true');
     world=loadWorld(canvas);
     canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
     canvas.addEventListener('webglcontextrestored',()=>{
       Object.assign(world,loadWorld(canvas));
       current?.refresh();
     });
   }
   return world;
 }
 function unmount(host){
   if(!current||host&&current.host!==host)return;
   // Exploration remounts its field in the same task on each interaction.
   // Retain the camera just for that synchronous transition.
   const last=recent={map:current.state.map,cam:current.cam};
   queueMicrotask(()=>{if(recent===last)recent=null});
   current.stop();current=null;
 }
 function mount(host,options,tap){
   const old=current?.state.map===options.map?current:null;
   unmount();
   const state={walkable:[],...options};
   const {map,active,units,aim,explore,goal}=state;
   const surface=state.surface,grid=surface?.grid||TacticsMap,xy=surface?.xy||hexXY;
   const {cells}=grid.get(map);
   const actors=Object.values(units);
   const {canvas}=view();
   const motion=matchMedia('(prefers-reduced-motion: reduce)');
   let reduced=motion.matches||!!host.closest('.ar-still');
   // Once skipped, this transition stays finished. A new mount gets a
   // fresh choice, while ambient motion may resume on this board.
   let transitionDone=reduced;
   const cam=recent?.map===map?recent.cam:Object.assign(new Lens(),{board:true,pitch:.94,angle:-.16});
   const start=performance.now();
   const motions=prepare(old?.state,state,xy,grid);
   // Stop cancels a preview. The saved square never moved. Retrace only
   // what actually appeared on this field, without issuing a new command.
   const walk=surface&&explore&&state.path?.length?motions.find(m=>m.u.id===active):null;
   const seen=old?.host===host&&old.state.active===active&&old.lastWalk?.();
   const rewind=!reduced&&surface&&explore&&!walk&&seen&&same(seen.motion.u,units[active])?
     {...seen,duration:Math.min(.32,.09+.45*seen.at)}:null;
   let lastWalk=null;
   const floor=!surface&&map==='yard'?millYard(cells):null;
   const tiles=cells.map(c=>{
     const pos=xy(c),occupant=actors.find(u=>same(u,c));
     const corners=surface?surface.corners(pos):Array.from({length:6},(_,i)=>{
       const a=TAU*(i+.5)/6;
       return {x:pos.x+radius*Math.cos(a),y:pos.y+radius*Math.sin(a)};
     });
     const route=state.path?.some(p=>same(p,c));
     const blast=aim?.action==='fireball'&&aim.cell&&grid.distance(c,aim.cell)<=20;
     const selected=same(aim?.cell,c)||same(goal,c)||!!(occupant&&
       (aim?.target===occupant.id||aim?.targets?.includes(occupant.id)));
     const reach=!occupant&&state.walkable?.some(p=>same(p,c));
     const style=[c.terrain,route&&'route',blast&&'blast',selected&&'selected',reach&&'reach'].filter(Boolean).join(' ');
     return {...c,...pos,corners,occupant,route,blast,selected,reach,style};
   });
   host.classList.add('t-board3d');
   if(surface)host.classList.add('sq-board');
   const summary=surface?.scenic?'Map · scenic layout':'Map · 5 feet per '+(grid.tileName||'hex');
   host.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" class="t-board" role="group" preserveAspectRatio="none" aria-label="'+summary+'"></svg>'+
      '<button type="button" class="b3-reset" aria-label="Reset camera" data-tac="camera">'+icon('target')+'</button>';
   host.prepend(canvas);
   const svg=host.querySelector('.t-board'),reset=host.querySelector('.b3-reset');
   function element(kind,attrs,parent=svg){
     const e=document.createElementNS('http://www.w3.org/2000/svg',kind);
     for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
     parent.append(e);return e;
   }
   // The board may show almost-white terrain, bright routes or dark water.
   // Back just the current focus stroke with a wider line, projected from
   // the same shape. The decorative layer is never a second target.
   const backing=element('g',{'aria-hidden':'true','pointer-events':'none',
     fill:'none',stroke:'#071420','stroke-width':8,'stroke-linejoin':'round'});
   let focused,edge;
   function projectFocus(){
     if(!focused)return;
     for(const key of focused.localName==='ellipse'?['cx','cy','rx','ry']:['points'])
       edge.setAttribute(key,focused.getAttribute(key));
   }
   svg.addEventListener('focusin',e=>{
     if(!e.target.matches('polygon:focus-visible,ellipse:focus-visible'))return;
     focused=e.target;
     edge=element(focused.localName,{},backing);
     projectFocus();
   });
   svg.addEventListener('focusout',()=>{focused=edge=null;backing.replaceChildren()});
   function select(tile){
     if(state.inactive||!svg.isConnected||svg.parentNode!==host||canvas.parentNode!==host)return;
     // Arm a pivot before the action can rebuild the field. Only keep the
     // ground position, never a stale unit, element or saved game object.
     cam.pivot={x:tile.x,y:tile.y};
     tap({q:tile.q,r:tile.r},tile.occupant||null);
   }
   // The projected control follows the visible opening. Pointer taps keep
   // using the full 3D model pick, keyboard activation calls the same action.
   const openings=[];
   if(surface?.activate&&!state.inactive)for(const t of surface.targets){
     if(!t.label||t.scenery)continue;
     const el=element('ellipse',{class:'b3-opening',role:'button',tabindex:0,
       'aria-label':t.label+(t.locked?' · Locked':''),fill:'transparent','pointer-events':'none'});
     function cross(e){
       e.stopPropagation();e.preventDefault();
       if(!host.isConnected||!el.isConnected||e.repeat)return;
       cam.pivot={x:t.x,y:t.y};surface.activate(t.id);
     }
     el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')cross(e)});
     el.addEventListener('click',cross);
     openings.push({t,el});
   }
   // One Tab stop for the map. Arrows change only focus, using projected
   // directions after a camera turn. Enter and Space use the tap resolver.
   let cursor=tiles.find(t=>t.selected)||tiles.find(t=>t.occupant?.id===active)||tiles[0];
   function browse(tile,e){
     if(state.inactive)return;
     const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
     if(!dir||e.ctrlKey||e.altKey||e.metaKey)return;
     e.preventDefault();e.stopPropagation();
     const from=cam.xy(tile);
     let best,score=Infinity;
     for(const candidate of tiles){
       const p=cam.xy(candidate);
       if(p.x<0||p.x>cam.w||p.y<0||p.y>cam.h)continue;
       const dx=p.x-from.x,dy=p.y-from.y,parallel=dir[0]*dx+dir[1]*dy;
       const cross=Math.abs(dir[0]*dy-dir[1]*dx);
       if(parallel<=0||cross>parallel*1.6)continue;
       const rank=parallel+cross*1.8;
       if(rank<score){score=rank;best=candidate}
     }
     best?.button.focus({preventScroll:true});
   }
   for(const tile of tiles){
     const {q,r,terrain,occupant:u}=tile;
     const location=surface?'Column '+(q+1)+', row '+(r+1):'Hex '+q+', '+r;
     const cost=tile.reach&&state.paths?.get?.(q+','+r)?.cost;
     const distance=!surface?.scenic&&units[active]&&grid.distance?.(units[active],tile);
     const aria=[u?.name,u?.id===active?'Active':null,u?.maxHp?u.hp+' / '+u.maxHp+' HP':null,
       location,tile.height>0?'Elevation '+tile.height+' feet':null,
       tile.silence?'Silence · Only spells without verbal components':null,
       !u&&terrain,tile.block?'Blocked':tile.reach?'Reachable':null,
       cost&&!surface?.scenic?cost+' ft to move':distance?distance+' ft away':null,
       tile.route?'On route':null,tile.selected?'Selected':null,tile.blast?'In area of effect':null]
       .filter(Boolean).join(' · ');
     tile.button=element('polygon',{class:(surface?'sq-cell ':'t-hex ')+tile.style,role:'button',tabindex:!state.inactive&&tile===cursor?0:-1,
       'aria-label':aria,'data-tac':'tile','data-q':q,'data-r':r});
     if(state.inactive||tile.block&&aim?.action!=='fireball')tile.button.setAttribute('aria-disabled','true');
     if(tile.selected)tile.button.setAttribute('aria-current','true');
     if(u)tile.button.dataset.unit=u.id;
     tile.button.addEventListener('focus',()=>{
       if(tile===cursor||state.inactive)return;
       cursor.button.setAttribute('tabindex','-1');cursor=tile;
       tile.button.setAttribute('tabindex','0');
     });
     tile.button.addEventListener('keydown',e=>{
       if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat)select(tile)}
       else browse(tile,e);
     });
   }
   // Heads and labels can project outside the ground polygon. Let a tap
   // there reach the figure, preserving the centre of every adjacent hex.
   let climbing;
   function pick(e){
     const cell=tiles.find(c=>c.button===e.target);
     if(!e.detail)return cell;
     const bounds=svg.getBoundingClientRect();
     const x=e.clientX-bounds.left,y=e.clientY-bounds.top;
     if(cell&&(!surface||!cell.block)&&dist({x,y},cam.xy(cell))<.21*cam.scale)return cell;
     // The moving leader or name can cover a return stair. That target
     // still selects the traveler, never an accidental second crossing.
     if(climbing){
       const tile=names.find(t=>t.occupant.id===climbing.id);
       if(tile){
         const base=cam.xy(climbing,climbing.z),top=cam.xy(climbing,climbing.z+1.36);
         if(Math.abs(x-tile.xLabel)<tile.tagWidth/2&&y>=tile.yLabel-10&&y<=tile.yLabel+7||
           Math.hypot(x-base.x,y-clamp(y,top.y,base.y))<.255*cam.scale)return tile;
       }
     }
     if(surface?.pick?.(cam,x,y))return null;
     let best,score=Infinity;
     for(const tile of tiles){
       const o=tile.occupant;
       if(!o||!tile.label)continue;
       const dx=x-tile.xLabel,dy=y-tile.yLabel;
       if(Math.abs(dx)<tile.tagWidth/2&&dy>=-10&&dy<=7)return tile;
       const foot=cam.xy(tile),head=cam.xy(tile,o.cls==='wolf'?.85:1.36);
       const distance=Math.hypot(x-foot.x,y-clamp(y,head.y,foot.y));
       if(distance<.255*cam.scale&&distance<score){best=tile;score=distance}
     }
     return best||cell;
   }
   function activate(e){
     if(state.inactive||!svg.isConnected||svg.parentNode!==host||canvas.parentNode!==host)return;
     const tile=pick(e);
     if(tile)select(tile);
   }
   svg.addEventListener('click',e=>{e.stopPropagation();activate(e)});
   const labels=element('g',{'pointer-events':'none','aria-hidden':'true'});
   const leaders=surface&&element('g',{'stroke-linecap':'round','stroke-width':1.3},labels);
   for(const tile of tiles){
     const o=tile.occupant;
     if(surface&&!surface.scenic&&tile.height>0){
       // Tactical height is measured in feet. Keep the marker in the
       // projected square and let all touches through to its original hit.
       tile.elevation=element('text',{class:'b3-elevation','pointer-events':'none'},labels);
       tile.elevation.style.fill='#ffdf9b';
       tile.elevation.textContent='↑'+tile.height+'′';
     }
     if(surface&&!surface.scenic&&tile.silence){
       tile.mute=element('g',{class:'b3-silence','pointer-events':'none'},labels);
       element('circle',{r:8,fill:'#081720',stroke:'#c5b3ff','stroke-width':1.1},tile.mute);
       element('path',{d:'M-5 -2H-3L0 -4V4L-3 2H-5Z',fill:'#f6f1ff'},tile.mute);
       element('path',{d:'M2 -2L5 2M5 -2L2 2',stroke:'#f6f1ff','stroke-width':1.4,'stroke-linecap':'round'},tile.mute);
     }
     const name=o?.name==='Dire wolf'?'Wolf':o?.name==='Rune sentinel'?'Sentinel':o?.name?.replace(/ wolf$/i,'')||'';
     const tag=o?(o.hp===0?'✚':name.length>8?name.slice(0,7)+'…':name):
       ({rough:'10 ft',fence:'+5',low:'+2'})[tile.terrain];
     if(!tag)continue;
     tile.tagWidth=Math.max(tag.length*7+8,34);
     tile.label=element('g',{},labels);
     if(o&&!explore){
       const ink=hostile(o)?'#ffa085':o.cls==='wizard'?'#c7bcff':'#8df8db';
       const w=tile.tagWidth;
       element('rect',{x:-w/2,y:-10,width:w,height:16,rx:4,fill:'#071424ed',stroke:o.id===active?'#ffe09b':ink},tile.label);
       element('rect',{x:-w/2+3,y:5,width:(w-6)*o.hp/o.maxHp,height:2,fill:ink},tile.label);
     }
     const text=element('text',{y:2},tile.label);
     text.textContent=tag;
     if(surface&&o){
       tile.tagWidth=Math.max(tile.tagWidth,Math.ceil(text.getComputedTextLength())+8);
       tile.leader=element('line',{stroke:hostile(o)?'#ffb79c':o.cls==='wizard'?'#c7bcff':'#8df8db'},leaders);
     }
   }
   const names=tiles.filter(t=>t.occupant&&t.label);
   const terrain=tiles.filter(t=>!t.occupant&&t.label);
   // A local health change is already in the saved state. Project once per
   // frame while its marker is visible. A reload has no previous pose.
   const changes=[];
   for(const m of motions){
     if(!m.delta)continue;
     const badge=element('g',{'class':'b3-change'},labels);
     element('rect',{x:-22,y:-12,width:44,height:17,rx:5,fill:'#071424'},badge);
     const txt=element('text',{y:0},badge);
     txt.textContent=(m.delta>0?'+':'−')+Math.abs(m.delta)+' HP';
     txt.style.fill=m.delta>0?'#acffdc':'#ffb59b';
     changes.push({id:m.u.id,badge,delay:m.delay});
   }
   let labelPose='',centers=[],fixed=[];
   // Reuse the camera projection for label placement and hit testing. Keep
   // adjacent ground centers, openings and reset usable when the board is dense.
   function reserveSpace(){
     labelPose='';
     centers=tiles.filter(t=>!t.block).map(t=>cam.xy(t));
     fixed=reset.isConnected?[[6,6,54,54]]:[];
     for(const t of surface.targets){
       const a=cam.xy(t),b=cam.xy(t,t.height),w=.51*cam.scale;
       fixed.push([a.x-w,b.y-4,a.x+w,a.y+.31*cam.scale]);
     }
     for(const t of tiles)if(t.elevation){
       const p=cam.xy(t);
       const size=clamp(cam.scale*.29,8,12),x=p.x,y=p.y+(t.occupant?.26:-.24)*cam.scale;
       t.elevation.style.fontSize=size+'px';
       t.elevation.setAttribute('transform','translate('+x+' '+(y+size*.35)+')');
       fixed.push([x-1.45*size,y-size*.7,x+1.45*size,y+size*.7]);
     }
     for(const t of tiles)if(t.mute){
       const p=cam.xy(t),size=clamp(cam.scale*.19,5,9);
       const x=p.x,y=p.y+(t.elevation&&t.occupant?-.24:.26)*cam.scale;
       t.mute.setAttribute('transform','translate('+x+' '+y+') scale('+size/8+')');
       fixed.push([x-size,y-size,x+size,y+size]);
     }
   }
   function placeNames(figures){
     const stamp=figures.map(f=>f.x+','+f.y+','+(f.tread||0)).join(';');
     if(stamp===labelPose)return;
     labelPose=stamp;
     const taken=fixed.slice(),scale=cam.scale;
     for(const figure of figures){
       const z=figure.tread||0,foot=cam.xy(figure,z),head=cam.xy(figure,z+(figure.cls==='wolf'?.85:1.36));
       taken.push([foot.x-.31*scale,head.y-2,foot.x+.31*scale,foot.y+.09*scale]);
     }
     // A tall neighbor can project over cover on the next square. Slide
     // the value within its own tile first, then place the party names.
     for(const t of terrain){
       const p=cam.xy(t),w=t.tagWidth/2;
       let y=p.y+.06*scale;
       for(const dy of [.06,-.14,-.28,-.41,.23,.39]){
         const v=p.y+dy*scale;
         if(v<11||v>cam.h-10)continue;
         // Leave a little space above the projected head for hair and hats.
         if(taken.some(([l,b,h,d])=>p.x+w>l&&p.x-w<h&&v+17>b&&v-11<d))continue;
         y=v;break;
       }
       t.label.setAttribute('transform','translate('+p.x+' '+y+')');
       taken.push([p.x-w,y-10,p.x+w,y+9]);
     }
     for(const t of names){
       const figure=figures.find(f=>f.id===t.occupant.id),p=cam.xy(figure,figure.tread||0),w=t.tagWidth/2;
       const base=p.y+Math.max(14,.4*scale);
       let x=p.x,y=base;
       if(p.x>=0&&p.x<=cam.w&&p.y>=0&&p.y<=cam.h){
         // Try the original spot first, then successively wider arcs. Test
         // the center of the printed name against the reserved cell hits.
         search:for(let r=0;r<=120;r+=6)for(let i=0;i<(r?16:1);i++){
           const a=i*Math.PI/8;
           const u=clamp(p.x+r*Math.sin(a),w+2,cam.w-w-2);
           const v=clamp(base+r*Math.cos(a),13,cam.h-10);
           if(taken.some(([l,b,h,d])=>u+w+2>l&&u-w-2<h&&v+9>b&&v-12<d))continue;
           const clear=.21*scale+3;
           if(centers.some(c=>Math.abs(c.x-u)<clear&&Math.abs(c.y-v+2)<clear))continue;
           x=u;y=v;break search;
         }
       }
       taken.push([x-w,y-11,x+w,y+8]);
       t.label.setAttribute('transform','translate('+x+' '+y+')');
       t.xLabel=x;t.yLabel=y;
       const edgeX=clamp(p.x,x-w+3,x+w-3),edgeY=clamp(p.y,y-10,y+7);
       t.leader.setAttribute('x1',p.x);t.leader.setAttribute('y1',p.y);
       t.leader.setAttribute('x2',edgeX);t.leader.setAttribute('y2',edgeY);
       t.leader.setAttribute('visibility',Math.hypot(x-p.x,y-base)>5?'visible':'hidden');
     }
   }
   function project(){
     const w=host.clientWidth,h=host.clientHeight;
     if(!w||!h)return;
     const dpr=Math.min(devicePixelRatio||1,2.4);
     if(canvas.width!==Math.round(w*dpr))canvas.width=Math.round(w*dpr);
     if(canvas.height!==Math.round(h*dpr))canvas.height=Math.round(h*dpr);
     svg.setAttribute('viewBox','0 0 '+w+' '+h);
     cam.fit(w,h);
     if(cam.anchor){
       // Keep the selected ground point at the same relative screen position
       // through rotation, zoom, changing the action drawer and resizing.
       const a=cam.anchor;
       cam.scale=cam.zoom*Math.min(w,h)*a.scale;
       cam.ox=a.u*w;cam.oy=a.v*h;
     }else{
       cam.ox=cam.oy=0;cam.scale=1;
       const bounds=tiles.flatMap(c=>c.corners.map(p=>cam.xy(p)));
       if(surface)bounds.push(...surface.bounds.map(p=>cam.xy(p,p.z||0)));
       const xs=bounds.map(p=>p.x),ys=bounds.map(p=>p.y);
       const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys)-.33,b=Math.max(...ys)+.09;
       cam.scale=cam.zoom*Math.min((w-8)/(r-l),(h-10)/(b-t));
       cam.ox=w*.5-(r+l)*cam.scale*.5;
       cam.oy=h*.5-(b+t)*cam.scale*.5;
       if(floor)cam.oy+=clamp((h-(b-t)*cam.scale-8)*.21,0,cam.scale*.74);
     }
     if(surface)surface.cam=cam;
     for(const {t,el} of openings){
       const p=cam.xy(t,t.height*.5);
       el.setAttribute('cx',p.x);el.setAttribute('cy',p.y);
       el.setAttribute('rx',Math.max(12,.48*cam.scale));
       el.setAttribute('ry',Math.max(15,.48*t.height*cam.scale));
     }
     if(!cam.anchor&&Math.abs(cam.zoom-1)<.005&&Math.abs(cam.angle+.16)<.005)reset.remove();
     else if(!reset.isConnected)host.append(reset);
     for(const tile of tiles){
       const pts=tile.corners.map(p=>cam.xy(p));
       tile.button.setAttribute('points',pts.map(p=>p.x.toFixed(2)+','+p.y.toFixed(2)).join(' '));
       if(!surface&&tile.label&&!tile.occupant){
         const p=cam.xy(tile);
         tile.label.setAttribute('transform','translate('+p.x+' '+(p.y+.06*cam.scale)+')');
       }
     }
     projectFocus();
     if(surface)reserveSpace();
     draw(performance.now());
   }
   function draw(now){
     if(!cam.w||document.hidden||!host.isConnected||canvas.parentNode!==host)return;
     const elapsed=transitionDone?Infinity:Math.max(0,now-start)/1000,t=reduced?0:now/1000;
     if(walk)lastWalk=elapsed>0&&elapsed<walk.delay?{motion:walk,at:elapsed}:null;
     const figures=motions.map(m=>{
       if(!rewind||m.u.id!==active||elapsed>=rewind.duration)return pose(m,elapsed,t);
       const fraction=elapsed/rewind.duration;
       const weight=1-fraction*fraction*(3-2*fraction);
       const figure=pose(rewind.motion,rewind.at*weight,t);
       const settle=clamp((fraction-.64)/.36,0,1);
       const turn=m.yaw-figure.yaw;
       figure.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*settle;
       figure.stride*=1-settle;
       if(figure.stepOffset!==undefined)figure.stepOffset*=1-settle;
       return figure;
     });
     if(state.observePose){
       const lead=figures.find(f=>f.id===active);
       if(lead)state.observePose(lead.x,lead.y,lead.yaw);
     }
     for(const {badge,id,delay} of changes){
       const age=elapsed-delay;
       if(reduced||age>=.75){badge.remove();continue}
       const figure=figures.find(f=>f.id===id),p=cam.xy(figure,1.55);
       badge.setAttribute('transform','translate('+clamp(p.x,23,cam.w-23)+','+clamp(p.y-6-17*age,14,cam.h-6)+')');
       badge.setAttribute('opacity',age<0?0:clamp((.75-age)*4,0,1));
     }
     climbing=state.stairs&&figures.find(f=>f.tread!==undefined);
     if(surface)placeNames(figures);
     else for(const tile of names){
       const p=cam.xy(figures.find(o=>o.id===tile.occupant.id));
       const x=p.x<0||p.x>cam.w?p.x:clamp(p.x,tile.tagWidth/2+2,cam.w-tile.tagWidth/2-2);
       const y=p.y+.4*cam.scale;
       if(tile.xLabel!==x||tile.yLabel!==y){
         tile.label.setAttribute('transform','translate('+x+' '+y+')');
         tile.xLabel=x;tile.yLabel=y;
       }
     }
     world.drawStage(cam,t,{actors:surface?figures.filter(o=>!armor(o)):figures,cells:tiles,backdrop:!surface&&map==='gate',
       geometry:surface?surface.geometry(figures,cam):cam.c<-.08?floor?.base:floor?.full,rotor:cam.c<-.08?null:floor?.rotor,
       armor:surface?.armorMesh?.(figures),
       guide({tile,disc,line,ring,point}){
         // Give selection and route ink a one-pixel dark edge. Draw the
         // entire backing first so turns never cut through the last dot.
         const edgeInk=[.024,.063,.1,1],px=1/Math.max(20,cam.scale);
         for(const c of tiles){
           const fill=c.blast?[1,.29,.04,.56]:c.route?[.04,.68,.6,.58]:
             c.block?[.43,.15,.06,.26]:c.terrain==='rough'?[.54,.42,.15,.31]:
             c.reach?[.04,.49,.43,.24]:[.04,.11,.17,.16];
           const edge=c.selected?gold:c.blast?[1,.78,.45,1]:c.route?mint:
             c.block?[1,.68,.43,.74]:c.reach?[.68,.97,.89,.74]:[.83,.91,.94,explore?.36:.52];
           if(surface)surface.drawCell(c,fill,edge,point,line,cam.scale);
           else tile(c,.632,fill,edge);
           if(c.reach&&!c.selected&&!c.route&&aim?.action==='move'){
             disc(c,.068,[.03,.10,.16,.96]);
             ring(c,.075,.029,mint,8);
           }
           if(c.blast&&!c.block&&!c.occupant&&!c.selected)ring(c,.22,.034,gold,4);
           if(c.selected){
             if(surface){
               ring(c,.38,.045+2*px,edgeInk,6);
               if(!c.occupant)ring(c,.14,.05+2*px,edgeInk,4);
             }
             ring(c,.38,.045,gold,6);
             if(!c.occupant)ring(c,.14,.05,gold,4);
           }
         }
         if(state.path?.length&&units[active]){
           const route=state.path.map(step=>xy(step));
           const trace=(ink,pad)=>{
             let last=xy(units[active]);
             for(const next of route){
               line(last,next,.04+2*pad,ink);
               disc(next,.085+pad,ink);last=next;
             }
           };
           if(surface)trace(edgeInk,px);
           trace(mint,0);
         }
         for(const o of figures){
           const ink=color(o);
           const z=o.tread||0;
           disc(o,.69,[.01,.02,.04,.82],.52,z+.052,true);
           disc(o,.45,[ink[0]*.56,ink[1]*.56,ink[2]*.56,.6],.45,z+.094);
           ring(o,.45,.035,ink);
           if(o.id===active){
             const radius=.528+.013*Math.sin(t*4);
             if(surface)ring(o,radius,.045+2*px,edgeInk,32);
             ring(o,radius,.045,gold,surface?32:6);
           }
           if(aim?.target===o.id||aim?.targets?.includes(o.id)||state.affected?.includes(o.id))
             ring(o,.51,.07,gold);
           if(o.hit>0)ring(o,.46+(1-o.hit)*.29,.08,[1,.39,.18,o.hit]);
         }
       }});
   }
   let raf,last=0;
   // A settled square needs no continuous rendering. Gestures, resize and
   // restoration still explicitly redraw it. Keep moving scenes animated.
   const moving=!!floor?.rotor||actors.some(o=>o.fly);
   const settle=start+1000*Math.max(rewind?.duration||0,...motions.map(m=>m.delay+(m.delta?.76:m.strike?.4:0)));
   function frame(now){
     if(document.hidden||!host.isConnected||canvas.parentNode!==host)return;
     if(!moving&&now>=settle){draw(now);return}
     if(now-last>(now<settle?16:85)){last=now;draw(now)}
     raf=requestAnimationFrame(frame);
   }
   function visibility(){
     cancelAnimationFrame(raf);
     reduced=motion.matches||!!host.closest('.ar-still');
     if(reduced)transitionDone=true;
     if(!document.hidden){
       project();
       if(!reduced&&(moving||(!transitionDone&&performance.now()<settle)))raf=requestAnimationFrame(frame);
     }
   }
   document.addEventListener('visibilitychange',visibility);
   motion.addEventListener?.('change',visibility);
   // The initial projection already set the viewport. Repeating its expensive
   // geometry and label work in the first observer callback buys no new frame.
   const resize=new ResizeObserver(()=>{
     if(host.clientWidth!==cam.w||host.clientHeight!==cam.h||
        canvas.width!==Math.round(host.clientWidth*Math.min(devicePixelRatio||1,2.4)))project();
   });
   const detach=gestures(svg,reset,cam,project,surface?activate:null);
   current={state,cam,host,lastWalk:()=>lastWalk,refresh:project,stop(){
     document.removeEventListener('visibilitychange',visibility);
     motion.removeEventListener?.('change',visibility);
     cancelAnimationFrame(raf);resize.disconnect();detach();
     if(canvas.parentNode===host)canvas.remove();
   }};
   resize.observe(host);project();
   if(!reduced&&!document.hidden&&(moving||performance.now()<settle))raf=requestAnimationFrame(frame);
 }
 function gestures(svg,reset,cam,refresh,touchPick){
   const touches=new Map();
   let moved=false,pinch=0,ox=0,oy=0,lift=null;
   const distance=()=>dist(...touches.values());
   function focus(){
     if(!cam.pivot)return;
     // Wait until the gesture to measure the focus. Tapping a tile must
     // not move it out from under a second tap or a confirmation.
     const p=cam.xy(cam.pivot);
     cam.anchor={u:p.x/cam.w,v:p.y/cam.h,scale:cam.scale/(cam.zoom*Math.min(cam.w,cam.h))};
     cam.x=cam.pivot.x;cam.y=cam.pivot.y;cam.pivot=null;
   }
   function zoom(factor){focus();cam.zoom=clamp(cam.zoom*factor,.76,1.95);refresh()}
   function down(e){
     lift=null;
     if(!touches.size){ox=e.clientX;oy=e.clientY;moved=false}
     touches.set(e.pointerId,{x:e.clientX,y:e.clientY,touch:e.pointerType==='touch'});
     if(touches.size===2){pinch=distance();moved=true}
   }
   function move(e){
     const p=touches.get(e.pointerId);
     if(!p)return;
     if(!moved&&Math.hypot(e.clientX-ox,e.clientY-oy)<8)return;
     moved=true;
     const dx=e.clientX-p.x;
     p.x=e.clientX;p.y=e.clientY;
     if(touches.size===1&&dx){focus();cam.angle-=dx*.009;refresh()}
     else if(touches.size===2){const d=distance();if(pinch>1)zoom(d/pinch);pinch=d}
   }
   function up(e){
     const start=touches.get(e.pointerId);
     if(!start)return;
     touches.delete(e.pointerId);
     const {clientX,clientY}=e;
     if(e.type!=='pointerup'||Math.hypot(clientX-ox,clientY-oy)>=8)moved=true;
     if(!touchPick||!start.touch)return;
     if(!moved&&!touches.size)lift={clientX,clientY,detail:1,
       target:document.elementFromPoint(clientX,clientY),time:performance.now()};
   }
   svg.addEventListener('pointerdown',down);
   svg.addEventListener('click',e=>{
     // Android can move a synthesized click into an adjacent polygon. Let
     // the browser decide whether this was a tap, then pick the actual lift.
     // One lift belongs to this SVG only. Keyboard activation has no offset.
     const tap=lift;lift=null;
     if(!e.detail)return;
     if(touchPick&&(tap||e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents)){
       e.stopImmediatePropagation();e.preventDefault();
       if(tap&&!moved&&svg.isConnected&&svg.contains(tap.target)&&performance.now()-tap.time<700&&
          Math.hypot(tap.clientX-e.clientX,tap.clientY-e.clientY)<=32&&
          document.elementFromPoint(tap.clientX,tap.clientY)===tap.target)touchPick(tap);
     }else if(moved||touches.size){e.stopImmediatePropagation();e.preventDefault()}
   },true);
   svg.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-.001*e.deltaY))},{passive:false});
   reset.onclick=e=>{
     e.stopPropagation();
     Object.assign(cam,{x:0,y:0,pivot:null,anchor:null,zoom:1,angle:-.16});
     refresh();
   };
   function cancel(){touches.clear();lift=null;moved=true}
   window.addEventListener('blur',cancel);
   document.addEventListener('visibilitychange',cancel);
   window.addEventListener('pointermove',move);
   window.addEventListener('pointerup',up);
   window.addEventListener('pointercancel',up);
   return ()=>{
     window.removeEventListener('blur',cancel);
     document.removeEventListener('visibilitychange',cancel);
     window.removeEventListener('pointermove',move);
     window.removeEventListener('pointerup',up);
     window.removeEventListener('pointercancel',up);
   };
 }
 // Animate witnessed changes only. Never run another AI step or commit a
 // second movement during a redraw, device rotation or save restoration.
 function prepare(prev,state,xy,grid){
   const actors=Object.values(state.units);
   return actors.map(u=>{
     const prior=prev?.units[u.id],pos=xy(u),wolf=hostile(u);
     const enemies=actors.filter(v=>v.hp&&hostile(v)!==wolf);
     const target=state.units[state.aim?.target]||state.units[state.aim?.targets?.[0]];
     const other=state.active===u.id&&target&&target!==u?target:
       enemies.sort((a,b)=>grid.distance(u,a)-grid.distance(u,b))[0];
     const yaw=other?facing(pos,xy(other)):wolf?0:Math.PI-.28;
     const points=[];
     const stairs=state.explore&&state.active===u.id&&state.stairs;
     if(stairs){
       points.push(...stairs,{...pos,z:0});
     }else if(state.explore&&state.active===u.id&&state.path?.length){
       points.push(pos,...state.path.map(xy));
     }else if(prior&&!(state.surface&&prev.explore&&prev.path?.length)&&!same(prior,u)){
       const route=prev.active===u.id&&prev.path?.length?prev.path:grid.route(prev,u.id,u)?.path;
       points.push(xy(prior));
       if(route)for(const c of route){points.push(xy(c));if(same(c,u))break}
       if(!route?.length||dist(points.at(-1),pos)>.001)points.push(pos);
     }
     const delta=prior&&Number.isFinite(prior.hp)&&Number.isFinite(u.hp)?u.hp-prior.hp:0;
     const hit=delta<0,healed=delta>0;
     const strike=prior&&(prior.action&&!u.action||prior.extra>u.extra||prior.reaction&&!u.reaction);
     const delay=stairs?landingSeconds+treadSeconds*(stairs.length-1):
       points.length?state.duration/1000||Math.min(.56,.16*(points.length-1)):0;
     return {u,pos:points.at(-1)||pos,wolf,yaw,points,delay,hit,healed,strike,delta,stairs,walking:state.surface&&state.explore};
   });
 }
 function pose({u,pos,wolf,yaw,points,delay,hit,healed,strike,walking,stairs},elapsed,time){
   const age=elapsed-delay;
   const attack=strike&&age>=0&&age<.36?Math.sin(age/.36*Math.PI):0;
   const o={...pos,cls:u.cls,id:u.id,scale:wolf?.74:.83,yaw,hit:hit?Math.max(0,1-elapsed/.49):0,
     z:u.fly?.21+.04*Math.sin(time*3):0,crouch:!u.hp?1:u.prone?.7:attack*.25};
   o.light=(u.hp?1.11:.57)+o.hit*.84+(healed&&elapsed<.5?.56*Math.sin(Math.PI*elapsed*2):0);
   o.crouch=Math.max(o.crouch,o.hit*.43);
   if(age<0){
     // One beat per tread, then a longer step out onto the landing.
     const f=!stairs?elapsed/delay*(points.length-1):
       age < -landingSeconds?elapsed/treadSeconds:stairs.length+age/landingSeconds;
     const k=Math.min(points.length-2,Math.floor(f)),a=points[k],b=points[k+1];
     o.x=a.x+(b.x-a.x)*(f-k);o.y=a.y+(b.y-a.y)*(f-k);
     const angle=facing(a,b),next=k+2<points.length?facing(b,points[k+2]):yaw;
     const turn=stairs&&k===stairs.length-1?f-k:Math.max(0,(f-k-.72)/.28);
     o.yaw=angle+Math.atan2(Math.sin(next-angle),Math.cos(next-angle))*turn;
     o.stride=Math.min(1,(age*-1)*15);o.phase=f*Math.PI*2;
     // Counter the root's travel at a constant rate during sole contact.
     // Scale by actual segment length so a diagonal does not slide.
     if(stairs){
       const p=f-k,rise=p*p*(3-2*p);
       o.z=o.tread=a.z+(b.z-a.z)*rise;
       o.phase=f*Math.PI;
       o.stepOffset=Math.sin(o.phase)*o.stride*.119;
     }else if(walking)o.stepOffset=Math.asin(Math.sin(o.phase))*o.stride*dist(a,b)/(TAU*o.scale);
   }else if(attack){
     o.x+=Math.sin(yaw)*.31*attack;o.y-=Math.cos(yaw)*.31*attack;
   }
   return o;
 }
 // The foundations, race and wheel stay fixed to world coordinates as the
 // camera turns. Tactical obstacles are built from the actual map cells.
 let yard;
 function millYard(cells){
   if(yard)return yard;
   const vertices=[];
   let seed=174;
   const rand=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
   function face(a,b,c,d,col,light){
     const r=(col>>16)*light/255,g=((col>>8)&255)*light/255,h=(col&255)*light/255;
     for(const p of [a,b,c,c,d,a])vertices.push(...p,r,g,h,1);
   }
   function box(x,y,z,w,d,h,col,light=1,turn=0,tilt=0){
     const ct=Math.cos(turn),st=Math.sin(turn),cr=Math.cos(tilt),sr=Math.sin(tilt);
     function p(i,j,k){
       const a=(i*w*cr-k*h*sr)*.5,b=j*d*.5;
       return [x+a*ct-b*st,y+b*ct+a*st,z+(k*h*cr+i*w*sr)*.5];
     }
     const a=p(-1,-1,-1),b=p(1,-1,-1),c=p(1,1,-1),f=p(-1,1,-1);
     const A=p(-1,-1,1),B=p(1,-1,1),C=p(1,1,1),F=p(-1,1,1);
     face(A,B,C,F,col,light);
     face(a,b,B,A,col,light*.76);
     face(b,c,C,B,col,light*.56);
     face(c,f,F,C,col,light*.49);
     face(f,a,A,F,col,light*.87);
     if(tilt)face(a,b,c,f,col,light*.58);
   }
   function grass(x,y,size){
     for(let j=0;j<5;j++){
       const dx=(rand()-.5)*size,dy=(rand()-.5)*size;
       const a=[x+dx,y+dy,.018],b=[x+dx+.056,y+dy+.022,.02];
       const v=[x+dx*2,y+dy*2,(.56+rand())*size];
       face(a,b,v,v,j%2?0xbea962:0x849352,.58+rand()*.67);
     }
   }
   const oak=0x975430,pine=0xd0904b,dark=0x492b27,iron=0x39363e;
   // Dressed slate paving breaks into moss, shale and scattered straw
   // outside the run of the cart wheels.
   box(0,0,-.15,30,32,.21,0x20303a);
   for(let j=-38;j<=16;j++){
     for(let i=-16;i<=16;i++){
       const x=(i+.5*(j%2))*.46,y=j*.265;
       const moss=Math.abs(x)>.6+rand()*2.6;
       const near=Math.hypot(x*.72,y*.58);
       const sun=Math.min(1.13,1.27-near*.095);
       const light=(.72+rand()*.29)*sun;
       box(x,y,-.034,.449,.256,.074+rand()*.014,moss?0x485749:0x736561,light);
       if(rand()<.69){
         box(x+.13*rand(),y-.08+rand()*.16,.017,.02+rand()*.13,.027,.008,
           moss?0x98a064:0xc2a481,light*(.5+rand()*.39),6*rand());
       }
     }
   }
   for(let n=0;n<280;n++){
     const x=(n%2?1:-1)*(3.14+rand()*2.9),y=rand()*11-6.8;
     grass(x,y,.09+.18*rand());
   }
   // Timber revetment, millrace, bridge and trail beyond the ford.
   box(0,5.06,-.08,23,2.08,.175,0x28586c);
   for(let i=0;i<360;i++){
     const x=rand()*18-9,y=4.06+rand()*1.93;
     box(x,y,.015,.06+rand()*.59,.014+rand()*.038,.012,0x67b4ba,.45+rand()*.48,.035-rand()*.07);
   }
   for(const y of [3.9,6.18]){
     for(let i=-10;i<=10;i++){
       box(i*.95,y,.078,.931,.33,.26,0x807977,.64+rand()*.26);
       box(i*.95,y,.23,.949,.354,.066,0xa99c86,.74+rand()*.22);
     }
   }
   for(let j=0;j<13;j++)box(-1.45,3.64+.226*j,.29,1.91,.214,.14,oak,.75+rand()*.49);
   for(const x of [-2.31,-.58]){
     for(const y of [3.7,4.98,6.3]){
       box(x,y,.56,.15,.15,1.09,oak);
       box(x,y,1.03,.17,.17,.07,iron);
       box(x,y,1.13,.16,.16,.043,pine);
     }
     box(x,5,.81,.092,2.85,.12,pine);
   }
   for(let j=0;j<22;j++){
     const y=6.6+j*.34;
     box(0,y,-.08,20,.34,.13,0x3a4742,.81+rand()*.14);
     for(let i=-3;i<4;i++)box(-1.3+i*.39,y,0,.379,.325,.08,0x726761,.57+rand()*.27);
   }
   // Masonry, timber cover and difficult terrain correspond exactly to
   // the line-of-sight and movement costs of the encounter.
   for(const c of cells){
     const {x,y}=hexXY(c);
     if(c.terrain==='rough'){
       for(let i=0;i<44;i++){
         const theta=TAU*rand(),r=Math.sqrt(rand())*.45;
         const a=x+r*Math.cos(theta),b=y+r*Math.sin(theta);
         box(a,b,.032,.19,.13,.04,0x766738,.76+rand()*.36,theta);
         grass(a,b,.08+rand()*.18);
       }
     }
     if(c.terrain==='wall'||c.terrain==='low'){
       const rows=c.terrain==='wall'?5:2;
       const turn=rows===5?-Math.PI/3:0;
       for(let j=0;j<rows;j++){
         for(let k=0;k<2;k++){
           const dx=(k-.5)*.482;
           box(x+dx*Math.cos(turn),y+dx*Math.sin(turn),j*.204+.1,.47,.56,.196,
             j%2?0xa3937f:0x938679,.85+rand()*.24,turn);
         }
       }
       box(x,y,rows*.204+.055,1.02,.64,.106,0xbcb39d,1,turn);
       for(let j=0;j<7;j++)grass(x-.45+rand()*.9,y-.28+rand()*.19,.12);
     }
     if(c.terrain==='fence'){
       for(let j=-2;j<=2;j++){
         const h=j%2?.75:.88;
         box(x+j*.196,y,h*.5,.148,.13,h,oak,.79+rand()*.51);
         box(x+j*.196,y,h,.146,.145,.085,pine);
       }
       for(const z of [.24,.65]){
         box(x,y-.102,z,1.04,.096,.118,pine);
         for(const dx of [-.4,.4])box(x+dx,y-.16,z,.045,.026,.045,iron);
       }
     }
   }
   // On the near side of a reversed camera cut back the high mill facade
   // and wheel. Retain the stone footings and water in both directions.
   const base=new Float32Array(vertices);
   for(let i=-5;i<=5;i++){
     const x=i*.73;
     if(Math.abs(x+1.4)<1.48)continue;
     for(let j=0;j<6;j++)box(x,6.81,.17+j*.34,.719,1.06,.329,0x7c7168,.68+rand()*.26);
     box(x,6.72,2.61,.731,.84,1.2,0xb48761,.6);
     box(x-.33,6.22,2.53,.13,.16,1.44,dark);
     box(x,6.13,2.99,.74,.41,.18,oak);
     box(x,6.74,3.35,.751,1.9,.32,0x4d4052);
   }
   for(const x of [-3.1,.34,3.02]){
     box(x,6.1,2.53,.45,.12,.59,0xffad4d);
     box(x,6.01,2.53,.06,.09,.66,dark);
     box(x,6.01,2.53,.46,.09,.06,dark);
   }
   // Waterwheel with two timber hoops, braced spokes, brass pins and
   // paddles crossing the race. The axle rests in a freestanding oak frame.
   const cx=1.65,cz=1;
   box(cx,5.48,cz,.32,2.79,.32,iron);
   box(cx,4.05,.51,.238,.246,1.1,oak);
   for(const side of [-1,1])box(cx+.34*side,4.028,.48,.13,.22,1.13,oak,1,0,side*.68);
   box(cx,3.96,cz,.34,.21,.34,iron,1,0,.78);
   box(cx,3.85,cz,.144,.117,.144,pine);
   const rotor={first:vertices.length/7,x:cx,z:cz,speed:.34};
   for(const y of [4.53,5.56]){
     for(let i=0;i<24;i++){
       const a=TAU*(i+.5)/24,x=cx+1.15*Math.cos(a),z=cz+1.15*Math.sin(a);
       box(x,y,z,.312,.16,.166,oak,1.19+rand()*.22,0,a+Math.PI/2);
       box(x,y-.086,z,.036,.032,.045,0xfacc7b);
       if(i%2===0){
         if(y===4.53)box(x,y+.5,z,.28,1.33,.086,pine,1,0,a);
         box(cx+.52*Math.cos(a),y,cz+.52*Math.sin(a),1.17,.11,.095,pine,.89,0,a);
       }
     }
   }
   yard={base,full:new Float32Array(vertices),rotor};
   return yard;
 }

 // A preview belongs to one mounted board. A finger held across the
 // deadline can still be starting a drag or pressing Stop. Let the camera
 // finish its gesture before replacing the board to cancel the walk.
 function approach(scope,duration,finish,cancel,{saved=false}={}){
   const events=new AbortController(),held=new Map();
   const on=(target,event,fn)=>target.addEventListener(event,fn,{signal:events.signal});
   let moved=false,expired=false,suspended=false;
   const timer=setTimeout(()=>{
     if(document.hidden)return suspend();
     if(held.size){expired=true;return}
     settle(finish);
   },duration);
   function dispose(){clearTimeout(timer);events.abort();held.clear()}
   function settle(action){
     if(events.signal.aborted)return;
     dispose();
     if(scope.isConnected)action();
   }
   function interrupt(){settle(cancel)}
   // A saved approach survives a cold reopen. Do not write a new revision
   // while unloading. Returning to this same document stops it in place.
   function suspend(){
     if(!saved)return interrupt();
     clearTimeout(timer);held.clear();suspended=true;
   }
   function resume(){if(suspended&&!document.hidden)interrupt()}
   on(window,'blur',suspend);
   on(window,'pagehide',suspend);
   on(window,'focus',resume);
   on(window,'pageshow',resume);
   on(document,'visibilitychange',()=>document.hidden||!saved?suspend():resume());
   on(scope,'pointerdown',e=>{
     held.set(e.pointerId,[e.clientX,e.clientY]);
     if(held.size>1)moved=true;
   });
   function drag(e){
     const p=held.get(e.pointerId);
     if(p&&Math.hypot(e.clientX-p[0],e.clientY-p[1])>=8)moved=true;
   }
   on(window,'pointermove',drag);
   on(window,'pointerup',e=>{
     drag(e);
     if(held.delete(e.pointerId)&&!held.size&&(moved||expired))interrupt();
   });
   on(window,'pointercancel',interrupt);
   // Normal touch implicitly releases capture *after* pointerup.
   on(window,'lostpointercapture',e=>{if(held.has(e.pointerId))interrupt()});
   if(document.hidden)suspend();
   return dispose;
 }
 return {view,mount,unmount,approach};
})();
