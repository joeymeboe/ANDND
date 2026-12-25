'use strict';
// Disposable public surfaces. Exercise real WebGL cuts, the frame index
// filter and the same gesture handler used by exploration. No save or host.
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const game=name=>fs.readFileSync(path.join(__dirname,'../game',name),'utf8');
async function exercise(){
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 const equal=(a,b,msg)=>check(JSON.stringify(a)===JSON.stringify(b),msg+' '+JSON.stringify(a));
 const key='c'.repeat(24),origin=[7,-3],offset=([x,y,z])=>[x+7,y-3,z];
 const floor={v:1,key,offset:origin,cells:[[10,-1],[5,-3]],walls:[],
   passages:[{id:'door',path:[[9,-2,0],[9,-3,0],[8,-3,0],[7,-3,0],[6,-3,0],[5,-3,0]]}],
   waypoints:[{cell:[10,-1],room:'f'.repeat(16),path:[[10,-1,0]],via:'door'}]};
 const lens=width=>({key,width,target:offset([1,1.5,.5]),yaw:0,tilt:.82,scale:width/7});
 const pts=[[2.5,2.5,0],[2.5,1.5,0],[-.5,.5,0],[-1,.5,.3],[.5,1.5,.7],[1.5,1.5,.7],[.5,3.3,1]];
 const sheet=(x,y,z,a,b)=>[[x,y,z],[a,y,z],[a,b,z],[x,b,z]];
 const ground=sheet(-1,0,0,3,4),table=sheet(0,1,.7,2,2),stand=sheet(.1,3,1,.9,3.6);
 const wall=[[-1,2.1,0],[3,2.1,0],[3,2.1,3],[-1,2.1,3]];
 const mesh=(...faces)=>({v:1,points:pts,xyz:faces.flat(),rgb:[[100,120,140]],lights:[],cuts:[[0,-1]],
   tri:faces.flatMap((p,i)=>[[0,1,2],[0,2,3]].map(t=>[...t.map(j=>i*4+j),0,p===wall?0:-1]))});
 const center=[1,1.5,.7],edge=[1.96,1.5,.7],w=320;
 const c=document.createElement('canvas');c.width=w;c.height=660;
 const cut=mesh(ground,table,stand,wall),solid=structuredClone(cut);
 solid.tri.slice(-2).forEach(t=>t[4]=-1);
 const memory=RoomMesh.capture(mesh(sheet(3,2,0,4,3),sheet(3.1,2.1,.65,3.9,2.9)),floor);
 check(memory?.length===1,'remembered furniture');
 const sight=[];
 for(const source of [solid,cut]){
   const o=RoomOrbit.create(source,w,c.height,floor,lens(w));
   check(o.remember(memory),'memory accepted');
   for(const angle of [0,.23]){
     o.rotate(w*angle/(2*Math.PI),0);o.draw(c.getContext('2d'));
     const hit=p=>o.surfaceAt(...o.project(offset(p)))?.index??-1;
     const hits=[hit(center),hit(edge),hit(pts[1]),hit([3.5,2.5,.65])];
     sight.push(hits);
     check(hits.slice(0,2).every(i=>source===cut?i===2||i===3:i>=6),'wall/table '+hits);
     check(hits[3]===-1,'memory became live');
     if(source===cut)check([0,1].includes(hits[2]),'adjacent floor');
   }
   o.dispose();
 }
 const portal=(choice,point,at=null)=>({choice,point,label:choice,at,available:true});
 const frame={vector:1,width:390,height:276,floor,orbit:cut,actors:[0],
   portals:[{...portal('hidden',2),hidden:true},portal('glass',4),portal('door',3,2),portal('silver',5),portal('stand',6)],
   picks:[{label:'Table',portals:[1,3],ranges:[[2,2]]},{label:'Stand',portals:[4],ranges:[[4,2]]}],
   walk:{v:1,key:'b'.repeat(16),party:[{point:0,slot:'hero'}],routes:[{choice:'step',path:[1]}],
     links:[{choice:'door',near:2,far:[-1.5,.5]}]}};
 const host=document.querySelector('main'),slot=document.querySelector('aside');
 const cameras=new Map([[key,lens(w)]]),calls=[],motions=[],labels=[];
 let rv,card,locked=false;
 const hud={select(row){card=row},dismiss(){const closed=!!card;card=null;return closed},
   blocked:()=>locked,motion:(moving,done)=>motions.push([moving,done])};
 const ctx=CanvasRenderingContext2D.prototype,fill=ctx.fillText;
 ctx.fillText=function(text,x,y){if(this.canvas.classList.contains('rv-board'))labels.push([text,x,y]);return fill.apply(this,arguments)};
 const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 async function mount(f=frame,options={}){
   const view={actor:'hero',frame:f,actions:[{id:'door',verb:'go'},{id:'step',verb:'step'},
     {id:'glass',verb:'take'},{id:'silver',verb:'take'},{id:'stand',verb:'inspect'}]};
   rv=RoomView.mount(host,f,id=>calls.push([id]),{view,hud,cameras,immediate:memory,...options,
     allowed:c=>view.actions.some(a=>a.id===c.choice),
     submitRoute(route){calls.push(route.target?[route.choice,route.target.cell]:[route.choice]);return {reply:Promise.resolve(view),reach(){},release(){}}}});
   check(await rv.ready,'room mount');rv.board.setPointerCapture=()=>{};
   slot.replaceChildren(rv.stop,rv.tools);
   await tick();
 }
 function pointer(type,id,[x,y]){
   rv.board.dispatchEvent(new PointerEvent('pointer'+type,{button:0,pointerId:id,
     isPrimary:id===1,clientX:x,clientY:y,bubbles:true}));
 }
 const tap=xy=>{pointer('down',1,xy);pointer('up',1,xy)};
 const box=()=>rv.board.getBoundingClientRect();
 function project(p){
   const {target,yaw,tilt,scale}=cameras.get(key),b=box(),[x,y,z]=offset(p).map((v,i)=>v-target[i]);
   return [b.x+b.width/2+(x*Math.cos(yaw)+y*Math.sin(yaw))*scale*b.width/rv.board.width,
     b.y+b.height/2+((y*Math.cos(yaw)-x*Math.sin(yaw))*Math.sin(tilt)-z*Math.cos(tilt))*scale*b.height/rv.board.height];
 }
 const rounds=[];
 function roundtrip(){
   const b=box(),prior=cameras.get(key);
   check(Math.abs(b.width-rv.board.width)<=1&&Math.abs(b.height-rv.board.height)<=1&&b.height!==276,'host sizing');
   let error=0;
   const fx=rv.effects((pen,{point})=>{
     for(const i of [4,5,6]){
       const [x,y]=point(i),[u,v]=project(pts[i]);
       error=Math.max(error,Math.hypot(u-b.x-x*b.width/rv.board.width,v-b.y-y*b.height/rv.board.height));
     }
   });
   fx.redraw();fx.dispose();
   for(const p of [center,edge,[.25,1.8,.7]]){
     const xy=project(p);card=null;tap(xy);
     equal(card?.choices,['glass','silver'],'table choices');
     check(card.label==='Table','table heading');
     error=Math.max(error,Math.hypot(xy[0]-card.x,xy[1]-card.y));
   }
   check(error<=1,'card alignment');
   equal(cameras.get(key),prior,'overlay moved camera');
   rounds.push([b.width,b.height,Number(error.toFixed(4))]);
 }
 await mount();roundtrip();
 check(!labels.length,'persistent numbers');
 tap(project(pts[6]));equal(card?.choices,['stand'],'replace by single surface');
 tap(project(pts[1]));check(!card&&!calls.length,'dismiss consumed floor');
 tap(project(pts[1]));check(rv.walking&&!rv.stop.hidden&&motions.at(-1)[0],'missing Stop');
 rv.stop.click();await tick();
 check(!rv.walking&&!motions.at(-1)[0],'Stop failed');equal(calls.splice(0),[['step']],'unique floor route');
 rv.hints(true);check(labels.length===4,'visible hints');
 const [,x,y]=labels[0];tap([box().x+x,box().y+y-4]);equal(card?.choices,['glass','silver'],'hint card');
 rv.hints(false);
 pointer('down',1,[140,260]);pointer('move',1,[153,260]);pointer('up',1,[153,260]);
 check(!card&&cameras.get(key).yaw!==0,'drag must dismiss and rotate');roundtrip();
 const scale=cameras.get(key).scale;
 pointer('down',1,[120,335]);pointer('down',2,[200,335]);pointer('move',2,[214,335]);
 pointer('up',2,[214,335]);pointer('up',1,[120,335]);
 check(!card&&cameras.get(key).scale>scale,'pinch must dismiss and zoom');
 pointer('down',1,project(center));pointer('cancel',1,project(center));pointer('up',1,project(center));
 check(!card&&!calls.length,'gesture click-through');
 for(const [width,height] of [[390,770],[412,828]]){
   const {target,yaw,tilt}=cameras.get(key);
   host.style.width=width+'px';host.style.height=height+'px';await tick();await tick();
   check(cameras.get(key).width===width&&rv.board.height===height,'resize');
   const after=cameras.get(key);equal([after.target,after.yaw,after.tilt],[target,yaw,tilt],'resize aim');
   roundtrip();
 }
 card=null;locked=true;tap(project(center));tap(project(pts[2]));
 check(!rv.travelToChoice('door')&&!card&&!calls.length,'decision blocked');locked=false;
 const camera=cameras.get(key);
 for(const p of [pts[2],[-1.5,.5,0],[3.5,2.5,0]]){
   await mount();equal(cameras.get(key),camera,'remount after zoom');
   tap(project(p));check(!card,'door or memory became prop');
 }
 equal(calls.splice(0),[['door',null],['door',null],['door',[10,-1]]],'near, far and remembered');
 for(const picks of [undefined,[{...frame.picks[0],portals:[0]}],[{...frame.picks[0],ranges:[[2,20000]]}],
     [...frame.picks,{...frame.picks[0]}]]){
   await mount({...frame,picks});tap(project(center));
   check(!card&&rv.offers('glass')&&!calls.length,'invalid optional mapping changed action access');
 }
 await mount({...frame,picks:[{...frame.picks[0],portals:[3]}]});
 tap(project(center));equal(card?.choices,['silver'],'stale choice on cached surface');
 card=null;await mount();
 const state=()=>{const {target,yaw,tilt,scale}=cameras.get(key);return [...target,yaw,tilt,scale]};
 const close=(a,b,msg)=>check(a.every((x,i)=>Math.abs(x-b[i])<.0001),msg);
 const angled=state(),party=rv.sample().actors;
 check(!rv.topDown()&&rv.setTopDown(true)&&rv.board.ariaLabel.includes('Drag to pan'),'top-down control');
 const overhead=RoomOrbit.create(cut,412,828,floor,cameras.get(key));
 const fixed=overhead.project(offset(center));
 overhead.rotate(121,44);
 equal(overhead.project(offset([1,1.5,2.6])),fixed,'overhead rotation and height lock');
 overhead.dispose();
 tap(project(center));equal(card?.choices,['glass','silver'],'overhead surface');
 const from=project(center);
 pointer('down',1,from);pointer('move',1,[from[0]+17,from[1]-12]);pointer('up',1,[from[0]+17,from[1]-12]);
 close(project(center),[from[0]+17,from[1]-12],'overhead drag');
 const pinch=([x,y])=>{
   pointer('down',1,[x-40,y]);pointer('down',2,[x+40,y]);pointer('move',2,[x+50,y]);
   pointer('move',1,[x-50,y]);pointer('up',2,[x+50,y]);pointer('up',1,[x-50,y]);
 };
 const anchor=project(pts[5]),beforeZoom=state()[5];
 pinch(anchor);close(project(pts[5]),anchor,'off-center pinch anchor');
 close(state().slice(3),[0,Math.PI/2,beforeZoom*1.25],'overhead lens');
 check(!card&&!calls.length,'overhead gesture became action');
 const flat=state(),beforeLabels=labels.length;
 await mount(frame,{topDown:true,hints:true});
 check(rv.topDown()&&labels.length===beforeLabels+4,'initial hints and overhead');
 rv.hints(false);close(state(),flat,'same-floor overhead');
 check(!rv.setTopDown(false),'angled control');close(state(),angled,'return to original rotated lens');
 check(rv.setTopDown(true),'overhead again');close(state(),flat,'return to inspected tile');
 const cameraTool=name=>rv.tools.querySelector('.rv-'+name).click();
 cameraTool('follow');
 const feet=project(pts[0]),mid=[box().x+box().width/2,box().y+box().height/2];
 close(feet,mid,'Follow center');
 pinch(mid);check(!cameras.get(key).follow.paused,'centered pinch paused tracking');
 const tracked=state();
 pointer('down',1,[110,340]);pointer('move',1,[129,353]);pointer('up',1,[129,353]);
 check(cameras.get(key).follow.paused,'single drag should pause Follow');
 cameraTool('locate');close(state(),tracked,'Find me after drag');
 cameraTool('overview');check(cameras.get(key).follow.paused&&rv.topDown(),'Floor mode');
 cameraTool('locate');close(state(),tracked,'Find me after Floor');
 cameraTool('follow');cameraTool('overview');
 equal(rv.sample().actors,party,'camera changed selected party');
 tap(project(pts[1]));check(rv.walking&&rv.setTopDown(false),'walk or mode lock');
 rv.stop.click();await tick();
 tap(project([3.5,2.5,0]));
 equal(calls.splice(0),[['step'],['door',[10,-1]]],'overhead floor and memory');
 await mount(frame,{topDown:false});close(state(),angled,'explicit angled remount');
 const png=document.createElement('canvas');png.width=390;png.height=276;
 const view={image:png.toDataURL(),points:pts.map((_,i)=>[i*30,110]),
   hits:[{point:4,polygon:[[80,90],[160,90],[160,130],[80,130]]}]};
 const mixed={...frame,vector:undefined,views:[view,view]};
 await mount(mixed);check(rv.board.height===828,'desktop vector viewport');
 card=null;
 await mount({...mixed,orbit:{...cut,v:0}});
 check(!rv.setTopDown(true)&&!rv.topDown(),'raster offered an unsupported mode');
 const b=box();check(rv.board.height===276&&Math.abs(b.width/b.height-390/276)<.001,'raster aspect');
 tap([b.x+b.width*90/390,b.y+b.height*110/276]);
 equal(card?.choices,['glass','door'],'coincident targets must offer a chooser');
 tap([b.x+b.width*145/390,b.y+b.height*110/276]);
 equal(card?.choices,['glass'],'native raster silhouette');
 rv.dispose();check(!slot.children.length&&!host.children.length,'dispose moved controls');
 return {sight,rounds,doorEnds:2,dimmed:2,gestures:3,invalidOrLegacy:4,nativeRaster:true,overhead:true};
}
// --dining reuses snapshots from the disposable projection test. Replay
// one point on the largest horizontal dining-table face as
// visibility and offers change. Only the count of matching choices is logged.
async function dining(cases){
 const host=document.querySelector('main'),f=cases.full,o=f.orbit;
 const group=f.picks.find(g=>g.portals.length===2);
 const surfaces=group.ranges.flatMap(([i,n])=>o.tri.slice(i,i+n)).map(t=>t.slice(0,3).map(i=>o.xyz[i]));
 const area=([a,b,c])=>a[2]===b[2]&&a[2]===c[2]?
   Math.abs((a[0]-b[0])*(a[1]-c[1])-(a[0]-c[0])*(a[1]-b[1])):0;
 const face=surfaces.sort((a,b)=>area(b)-area(a))[0];
 const p=face[0].map((v,i)=>(v+face[1][i]+face[2][i])/3);
 const result={},expected={full:2,narrow:0,spent:1,cleared:0};
 for(const [name,count] of Object.entries(expected)){
   const frame=cases[name],actions=frame.portals.map(a=>({id:a.choice,verb:a.at===null?'take':'go'}));
   let chosen=null;
   const fail=()=>{throw Error('unexpected action '+name)};
   const cameras=new Map();
   const rv=RoomView.mount(host,frame,fail,{view:{frame,actor:'hero',actions},cameras,hud:{select:row=>{chosen=row}}});
   if(!await rv.ready)throw Error('frame rejected '+name);
   const board=rv.board,b=board.getBoundingClientRect();
   const projection=RoomOrbit.create(frame.orbit,board.width,board.height,frame.floor,cameras.get(frame.floor.key));
   const [u,v]=projection.project(projection.world(p));
   board.setPointerCapture=()=>{};
   for(const type of ['pointerdown','pointerup'])board.dispatchEvent(new PointerEvent(type,{button:0,
     pointerId:1,isPrimary:true,clientX:b.left+u*b.width/board.width,clientY:b.top+v*b.height/board.height}));
   result[name]=chosen?.choices.length??0;
   const required=frame.picks.find(g=>g.label===group.label)?.portals.map(i=>frame.portals[i].choice)??[];
   if(result[name]!==count||required.length!==count||!required.every(id=>chosen.choices.includes(id)))throw Error('wrong selection '+name);
   projection.dispose();rv.dispose();
 }
 return result;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking']});
 try{
   const page=await browser.newPage({offline:true,hasTouch:true,viewport:{width:460,height:860}});
   await page.setContent('<main></main><aside></aside>');
   await page.addStyleTag({content:game('minimap.css')+'main{width:320px;height:660px}.oh-vector .rv-board{width:100%;height:100%} .rv-room .rv-tools{display:none}'});
   await page.addScriptTag({content:['room-travel','room-mesh','room-orbit','minimap'].map(n=>game(n+'.js')).join('\n;\n')});
   console.log('PASS object picking '+JSON.stringify(await page.evaluate(exercise)));
   if(process.argv.includes('--dining')){
     const cases=Object.entries(require('./room-object-groups.cjs')).map(([state,{views,...frame}])=>
       [state,{...frame,vector:1}]);
     console.log('PASS disposable dining '+JSON.stringify(await page.evaluate(dining,Object.fromEntries(cases))));
   }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
