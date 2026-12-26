'use strict';
// An isolated host for the current creator, renderer, party and rules worker.
// Only this application's secure origin is allowed by the Android activity.
const DMConnect=Object.freeze({available:false,playable:()=>true,ruleEffects:false,
  status:()=>'Development campaign · Local storage only'});
(()=>{
 const el=k=>document.getElementById(k), board=el('board'),pen=board.getContext('2d');
 const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
 const button=(key,label,style='')=>'<button data-area="'+esc(key)+'" class="'+style+'">'+esc(label)+'</button>';
 const page=(heading,html)=>'<div class="ar-inner"><header><h1>'+esc(heading)+'</h1>'+button('areaBack','Back','ar-line')+'</header>'+html+'</div>';
 const devData=fetch('map.json').then(r=>r.json()),worker=new Worker('worker.js');
 let back,look,game,view,renderer,tracker,price=null,aim=null,models,waiting=true,connected=false,backup,noticeTimer;
 let follow=true,overhead=false,openPanel=null,generation=0,animation=0,trip=null,redirect=null;
 const pair=['hero','ally'];
 const lensKey=()=>'dev74.camera.'+view.id;
 function note(message){
   el('notice').textContent=message;el('notice').hidden=false;
   clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{el('notice').hidden=true},5000);
 }
 const show=(_,html,leave)=>{back=leave;el('editor').innerHTML=html;el('editor').scrollTop=0};
 const creator=CampaignCreator({show,page,button,esc,savedBuild:()=>null,
   editOptionalRules:()=>note('This development build uses standard first-level rules.')});
 function welcome(){
   show(null,'<div id="welcome" class="ar-inner"><span class="eyebrow">ANDND · Development</span>'+
    '<h1>The way to<br>Barovia</h1><p>Try Exaltation in Death House, on the road and in battle. Choose a Mystic in either party slot. The Avatar order grants Mantle of Pride automatically.</p>'+
    button('create','Create a party','ar-main')+
    '<p>Separate local campaign. This route supports basic melee, Exaltation, Mind Thrust, Energy Beam and selected damage focuses. Other powers and desktop sync are unavailable here.</p></div>',null);
 }
 function post(message){if(!waiting){waiting=true;worker.postMessage(message)}}
 el('editor').onclick=e=>{
   const key=e.target.closest('[data-area]')?.dataset.area;
   if(!key||waiting)return;
   if(key==='create')creator.open(welcome);
   else if(key==='retry')post({op:'resume'});
   else if(key==='areaBack')back?.();
   else if(key==='session-start'){
     const draft=creator.submission();
     if(draft){look=creator.appearance();post({op:'new',draft})}
   }else if(key.startsWith('session-'))creator.act(key.slice(8));
 };
 function send(action){
   if(waiting)return;
   el('notice').hidden=true;
   close();price=null;aim=null;
   post({op:'decision',request:{id:'input.n'+crypto.randomUUID(),at:view.head,action}});
 }
 function approach(action){
   close();
   if(trip)return stop(action);
   if(matchMedia('(prefers-reduced-motion: reduce)').matches)return send(action);
   post({op:'plan',at:view.head,action});
 }
 const area=()=>game.house[view.place]||game.areas[view.place];
 const point=([x,y],height=0)=>[x+.5,y+.5,(area().land?.tiles?.[[x,y]]?.z??0)+height];
 function scene(){
   const a=area(),p=point(view.positions[view.actor]);
   if(a.visible)return HouseScene(a.visible,[p.map(n=>n*10)]);
   const props=view.options.filter(r=>Object.hasOwn(a.anchors,r.id));
   const portals=props.filter(r=>!r.locked).map(r=>({choice:r.id}));
   const {orbit}=CampaignScenery.scenery(a,{grid:game.grids[view.place],props},game.assets,portals,WorldGeometry,true);
   orbit.points=[p];orbit.focus=point(view.positions[view.actor],.45);
   return orbit;
 }
 function initMap(){
   const old=renderer;
   let lens=old?.camera(),restored=null;
   if(!old)try{
     const saved=JSON.parse(localStorage.getItem(lensKey()));
     if(saved?.place===view.place&&saved.lens.width===board.clientWidth&&
       ['scale','yaw','tilt'].every(k=>Number.isFinite(saved.lens[k]))&&saved.lens.scale>0&&
       Array.isArray(saved.lens.target)&&saved.lens.target.length===3&&saved.lens.target.every(n=>Number.isFinite(n)&&Math.abs(n)<=512)){
       lens=saved.lens;overhead=lens.topDown===true;follow=saved.follow!==false;restored=lens.target;
     }
   }catch{}
   el('mode').textContent=overhead?'◇':'▦';
   board.width=board.clientWidth;board.height=board.clientHeight;
   renderer=RoomOrbit.create(scene(),board.width,board.height,null,null,true,overhead,old);
   old?.dispose();
   const p=point(view.positions[view.actor],.45);
   renderer.recenter(p,true);
   renderer.track(restored||p,lens);
   board.dataset.generation=String(++generation);
 }
 function draw(walking=trip?.pose){
   const poses=pair.map(k=>({position:walking?.[k]?.position||point(view.positions[k]),yaw:walking?.[k]?.yaw??.32,
     phase:walking?.phase??0,stride:walking?1:0,selected:k===view.actor,model:models[k]}));
   if(view.turn&&view.positions.enemy){
     const [x,y]=view.positions.enemy,[u,v]=view.positions[view.actor];
     poses.push({position:point([x,y]),yaw:Math.atan2(u-x,v-y),phase:0,stride:0,selected:false,model:'rogue'});
   }
   if(follow){
     const at=poses[pair.indexOf(view.actor)].position.slice();at[2]+=.45;renderer.track(at);
   }
   const feet=poses.map(p=>p.position);
   if(!renderer.draw(pen,poses,[],[],feet[pair.indexOf(view.actor)],feet))throw Error('Party mesh unavailable');
   if(!walking)try{localStorage.setItem(lensKey(),JSON.stringify({place:view.place,lens:renderer.camera(),follow}))}catch{}
   const layer=el('markers');
   layer.replaceChildren();
   if(trip){
     const at=feet[pair.indexOf(view.actor)],p=renderer.project(at);
     pen.save();pen.beginPath();pen.moveTo(p[0],p[1]);
     let end=p;
     for(let i=trip.done+1;i<trip.path.length;i++){
       end=renderer.project(point(trip.path[i],.04));pen.lineTo(end[0],end[1]);
     }
     pen.lineJoin='round';pen.strokeStyle='#092424bc';pen.lineWidth=5;pen.stroke();
     pen.strokeStyle='#8ff3de';pen.lineWidth=2.5;pen.stroke();
     pen.beginPath();pen.arc(end[0],end[1],7,0,Math.PI*2);pen.fillStyle='#0c252f';pen.fill();
     pen.strokeStyle='#ffdc97';pen.stroke();pen.restore();
     return;
   }
   if(view.pending)return;
   const {scale}=renderer.camera(),pad=scale*.44;
   const camera=el('camera').getBoundingClientRect();
   const used=feet.map(foot=>{
     const [x,b]=renderer.project(foot),[,top]=renderer.project([foot[0],foot[1],foot[2]+1.6]);
     return [x-pad,top-pad*.48,x+pad,b+pad*.66];
   });
   used.push([camera.left-6,camera.top-6,camera.right,camera.bottom+6]);
   const minY=el('roster').offsetHeight-12,maxY=el('result').getBoundingClientRect().top-6;
   function pin(at,h,tag,title,style=''){
     const [x,y]=renderer.project(point(at,h));
     if(x<0||x>board.width||y<minY||y>maxY)return;
     const btn=document.createElement('button');
     btn.dataset.do=tag;btn.className=style;btn.textContent=title;
     layer.append(btn);
     const w=btn.offsetWidth/2+5,b=btn.offsetHeight/2+5;
     for(let radius=0;radius<=150;radius+=12)for(const angle of [0,-1,1,-2,2,-3,3,4]){
       const u=x+radius*Math.sin(angle*Math.PI/4),v=y-radius*Math.cos(angle*Math.PI/4);
       if(u<w||u>board.width-w||v<minY+b||v>maxY-b||
         used.some(([l,t,r,d])=>u+w>l&&u-w<r&&v+b>t&&v-b<d))continue;
       used.push([u-w,v-b,u+w,v+b]);
       btn.style.left=u+'px';btn.style.top=v+'px';
       if(radius>16){
         pen.save();pen.beginPath();pen.moveTo(x,y);pen.lineTo(u,v);pen.strokeStyle='#ffddaac0';pen.lineWidth=1.5;pen.stroke();
         pen.beginPath();pen.arc(x,y,3,0,Math.PI*2);pen.fillStyle='#ffe5b2';pen.fill();pen.restore();
       }
       return;
     }
     btn.remove();
   }
   if(price){
     for(const id of price.targets)pin(view.positions[id],1.7,'target/'+id,view.actors[id].name,'target');
   }else if(view.turn){
     pin(view.positions.enemy,1.65,'enemy',view.turn.foe.name,'enemy');
   }else for(const r of view.options)if(!r.locked)pin(r.at,.22,'use/'+r.id,r.name);
 }
 function finishTravel(){
   cancelAnimationFrame(animation);
   trip=null;el('roster').inert=false;
   controls();
 }
 function stop(next){
   if(!trip)return;
   // Discard the passage/encounter intent. The only possible write is the
   // completed prefix, revalidated as ordinary movement at this same head.
   const {done,path}=trip;
   finishTravel();
   if(done){
     redirect=next;
     send({op:'walk',at:path[done]});
   }else{
     draw();
     if(next)approach(next);
   }
 }
 function travel({at,action,route}){
   if(at!==view.head||document.hidden)return;
   if(!route.length)return send(action);
   const k=view.actor,other=k==='hero'?'ally':'hero';
   const path=[view.positions[k],...route];
   let start;
   trip={path,done:0,pose:null};
   el('roster').inert=true;
   el('bar').innerHTML=btn('stop','Stop','primary');
   const button=el('bar').firstElementChild;
   function frame(t){
     start??=t;
     const p=(t-start)/150,i=Math.floor(p),f=p-i;
     if(i>=route.length){finishTravel();send(action);return}
     function step(a,b){
       const u=point(a),v=point(b);
       return {position:u.map((x,j)=>x+(v[j]-x)*f),yaw:Math.atan2(v[0]-u[0],v[1]-u[1])};
     }
     const moving={[k]:step(path[i],path[i+1]),phase:p*2*Math.PI};
     if(!view.turn)moving[other]=step(i?path[i-1]:view.positions[other],path[i]);
     trip.done=i;trip.pose=moving;
     button.dataset.steps=i;
     draw();animation=requestAnimationFrame(frame);
   }
   animation=requestAnimationFrame(frame);
 }
 function btn(id,label,style='',disabled=false){
   return '<button data-do="'+esc(id)+'" class="'+style+'"'+(disabled?' disabled':'')+'>'+esc(label)+'</button>';
 }
 function close(){openPanel=null;el('shade').hidden=true;el('panel').replaceChildren()}
 function panel(title,body,key){
   openPanel=key||'sheet';
   el('panel').innerHTML='<section><h2>'+esc(title)+'</h2><button aria-label="Close" data-do="back">×</button></section>'+body;
   el('shade').hidden=false;el('panel').scrollTop=0;
 }
 const status=()=>!backup?'Checking local storage…':backup.held?'Replica held. Your campaign is still here.':
   backup.matched&&!backup.count?'Replica matches this campaign.':backup.count+' decisions waiting for the local replica.';
 function controls(){
   const v=view,t=v.turn,k=v.actor,a=v.actors[k],p=v.pending;
   const name=id=>v.actors[id].name;
   const stat=u=>u.hp+'/'+u.max+' HP'+(u.temp?' · +'+u.temp:'');
   tracker?.dispose();tracker=null;
   const top=el('roster');top.replaceChildren();
   if(t){
     const combat={active:k,order:t.order,round:t.round,units:[...Object.values(v.actors),
       {id:'enemy',name:t.foe.name,side:'enemy',hp:t.foe.hp,max:t.enemyMax}]};
     tracker=CombatTracker.mount(top,{v:{actor:k,place:v.name,combat},play:v.id,models:[models[k],models[pair.find(id=>id!==k)]],
       select:id=>menu(id==='enemy'?'enemy':'seat',id)});
   }else{
     top.innerHTML='<div class="party"><h1>'+esc(v.name)+'</h1>'+pair.map(id=>{
       const actor=v.actors[id];
       return '<button data-do="seat/'+id+'" class="'+(id===k?'active':'')+'"><b>'+esc(name(id))+'</b><small>'+stat(actor)+'</small><i><span style="width:'+100*actor.hp/actor.max+'%"></span></i></button>';
     }).join('')+'</div>';
   }
   const headline=esc(a.name)+(a.cls==='mystic'?' · '+a.psi+' psi':'')+(t?' · '+t.feet+' ft · '+t.actions+(t.actions===1?' action':' actions')+(a.cls==='mystic'?' · '+t.bonus+' bonus':''):'');
   const latest=v.log.at(-1)||'Tap a destination or choose a passage.';
   const output=p?'Give '+esc(name(p.target))+' '+p.benefit+' temporary HP for '+p.price+' psi?':
     price?'Choose a target for '+price.benefit+' temporary HP.':
     aim?esc(aim.label+' · '+aim.damage+' · Tap '+t.foe.name+' to target.'):esc(latest);
   el('result').innerHTML='<span class="eyebrow">'+headline+'</span>'+output;
   el('bar').innerHTML=p?btn('cancel','Cancel')+btn('confirm','Confirm · '+p.price+' psi','primary'):
    price?btn('clear','Back')+btn('roster','Choose target','primary'):
    aim?btn('clear','Back')+btn('enemy','Target '+t.foe.name,'primary'):
    (v.ended?'':(v.instants.length||v.focus.length?btn('abilities','Abilities','primary'):v.powers.length?btn('power','Exaltation','primary'):'')+
      (t?(t.actions&&t.canHit?btn('attack','Attack',v.powers.length||v.instants.length?'':'primary'):'')+btn('end','End turn'):
        btn('places','Places',v.powers.length?'':'primary')))+btn('more','More')+btn('log','Log');
   el('follow').setAttribute('aria-pressed',String(follow));
   el('table').dataset.place=v.place;el('table').dataset.serial=v.serial;
 }
 function menu(op,id,element){
   const v=view,k=v.actor,t=v.turn,p=v.pending;
   if(trip){if(op==='stop')stop();return}
   if(op==='back')return close();
   if(p){
     if(op==='cancel'||op==='confirm')send({op,decision:p.decision});
     return;
   }
   if(op==='clear'){price=null;aim=null;controls();draw();return}
   if(aim){
     if(op==='enemy')send({op:'cast',id:aim.id,target:aim.target,damage:aim.damage});
     return;
   }
   if(op==='abilities'){
     return panel('Abilities',v.instants.map(r=>btn('talent/'+r.id,r.label+' · '+r.count+'d'+r.die+
       ' · '+r.save.toUpperCase()+' save · '+r.feet+' ft · 0 psi')).join('')+
       (v.powers.length?btn('power','Exaltation · Temporary HP'):'')+
       (v.actors[k].focus?'<p>Focus · '+esc(v.actors[k].focus.label)+'</p>':'')+
       v.focus.map(r=>btn('focus/'+r.id,'Focus · '+r.label+' · '+r.effects+' · Bonus action')).join(''));
   }
   if(op==='focus')return send({op,id});
   if(op==='talent'||op==='element'){
     const r=v.instants.find(row=>row.id===id);
     if(!r)return;
     if(op==='talent'&&r.types.length>1)return panel(r.label,'<p>Choose damage</p>'+
       r.types.map(t=>btn('element/'+r.id+'/'+t,t[0].toUpperCase()+t.slice(1))).join(''));
     const damage=op==='element'?element:r.types[0];
     if(!r.types.includes(damage))return;
     aim={...r,damage};close();controls();draw();return;
   }
   if(op==='seat'){
     const a=v.actors[id];
     panel(a.name,'<p>'+esc(a.cls)+' · '+a.hp+'/'+a.max+' HP · '+a.temp+' temporary HP · '+a.psi+' psi</p>'+
      (a.focus?'<p>Focus · '+esc(a.focus.label)+' · '+esc(a.focus.effects)+'</p>':'')+
      '<p>'+esc(a.gear.join(' · '))+'</p>'+(!t&&k!==id?btn('control','Control '+a.name,'primary'):''));
   }else if(op==='enemy'){
     panel(t.foe.name,t.actions&&t.canHit?btn('attack','Attack','primary'):'<p>Move into reach with an available action to attack.</p>');
   }else if(op==='places'){
     panel('Passages & encounters',v.options.map(r=>btn('use/'+r.id,r.name+(r.locked?' · Locked':''),'',r.locked)).join(''));
   }else if(op==='power'){
     panel('Exaltation','<p>Grant temporary HP until a long rest. Only a larger amount can replace existing protection.</p>'+
       v.powers.map(r=>btn('price/'+r.choice,r.amount+' psi · '+r.benefit+' temporary HP')).join(''));
   }else if(op==='price'){
     price=v.powers.find(r=>r.choice===id);
     close();controls();draw();
   }else if(op==='roster'){
     panel('Choose target',price.targets.map(a=>btn('target/'+a,v.actors[a].name)).join(''));
   }else if(op==='target')send({op:'select',target:id,price:price.choice});
   else if(op==='use')approach({op,id});
   else if(op==='more'){
     panel('Campaign','<p>Development build · Device only</p><p id="backup">'+esc(status())+'</p>'+
       btn('replica',connected?'Pause local replica':'Connect local replica')+
       (!v.ended&&!t?btn('control','Switch character')+btn('rest','Long rest'):'')+
       btn('new','Create another party'),'more');
   }else if(op==='new'){el('table').hidden=true;el('editor').hidden=false;creator.open(()=>{el('editor').hidden=true;el('table').hidden=false})}
   else if(op==='replica'){close();post({op,enabled:!connected})}
   else if(op==='log'){
     panel('Game Log',v.log.map(line=>'<p class="line">'+esc(line)+'</p>').join('')||'<p>Journey started.</p>');
     el('panel').scrollTop=el('panel').scrollHeight;
   }else if(['control','attack','rest','end'].includes(op))send({op});
 }
 el('table').onclick=e=>{
   if(e.target===el('shade'))return close();
   const id=e.target.closest('[data-do]')?.dataset.do;
   if(id&&!waiting)menu(...id.split('/'));
 };
 window.addEventListener('keydown',e=>{
   if(e.key==='Escape'){
     if(trip)stop();
     else if(!el('editor').hidden)back?.();
     else if(openPanel)close();
     else if(price||aim)menu('clear');
   }
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 function repaint(){if(renderer)draw()}
 el('follow').onclick=()=>{follow=!follow;el('follow').setAttribute('aria-pressed',String(follow));repaint()};
 el('mode').onclick=()=>{overhead=!overhead;renderer.setTopDown(overhead);el('mode').textContent=overhead?'◇':'▦';repaint()};
 for(const id of ['plus','minus'])el(id).onclick=()=>{renderer.zoom(id==='plus'?1.25:.8,board.width/2,board.height/2,follow);repaint()};
 const fingers=new Map();
 let dragged=false;
 board.onpointerdown=e=>{
   board.setPointerCapture(e.pointerId);
   dragged=fingers.size>0;
   fingers.set(e.pointerId,[e.clientX,e.clientY]);
 };
 board.onpointermove=e=>{
   const prior=fingers.get(e.pointerId);
   if(!prior||!renderer)return;
   const dx=e.clientX-prior[0],dy=e.clientY-prior[1];
   if(!dragged&&Math.hypot(dx,dy)<6)return;
   dragged=true;
   fingers.set(e.pointerId,[e.clientX,e.clientY]);
   if(fingers.size===2){
     const [x,y]=[...fingers.values()].find(p=>p!==fingers.get(e.pointerId));
     const factor=Math.hypot(e.clientX-x,e.clientY-y)/Math.max(1,Math.hypot(prior[0]-x,prior[1]-y));
     if(factor>0)renderer.zoom(factor,board.width/2,board.height/2,follow);
   }else if(follow&&!overhead)renderer.rotate(dx,dy);
   else{follow=false;el('follow').setAttribute('aria-pressed','false');renderer.pan(dx,dy)}
   repaint();
 };
 board.onpointercancel=e=>fingers.delete(e.pointerId);
 board.onpointerup=e=>{
   if(!fingers.delete(e.pointerId)||dragged||waiting||!view||view.pending||view.ended)return;
   if(!trip&&(price||view.turn)){
     const hits=(price?price.targets:['enemy']).map(id=>{
       const [x,y]=renderer.project(point(view.positions[id],.75));
       return {id,d:Math.hypot(x-e.clientX,y-e.clientY)};
     }).sort((a,b)=>a.d-b.d);
     if(hits[0]?.d<=Math.max(22,renderer.camera().scale*.66))return menu(price?'target':'enemy',hits[0].id);
     if(price||aim)return;
   }
   let best=null,distance=Math.max(25,Math.min(72,renderer.camera().scale*.85));
   for(const at of area().cells){
     const [x,y]=renderer.project(point(at)),d=Math.hypot(x-e.clientX,y-e.clientY);
     if(d<distance){distance=d;best=at}
   }
   if(best)approach({op:'walk',at:best});else note('Choose a point nearer the path.');
 };
 window.onresize=()=>{
   if(renderer&&!el('table').hidden){
     board.width=board.clientWidth;board.height=board.clientHeight;renderer.resize(board.width,board.height);repaint();
   }
 };
 worker.onerror=()=>{waiting=false;note('The development worker could not start.')};
 worker.onmessage=async e=>{
   const m=e.data;
   if(m.type==='backup'){
     if(view?.id===m.id){backup=m;if(el('backup'))el('backup').textContent=status()}
     return;
   }
   waiting=false;
   if(m.type==='error'){
     redirect=null;
     if(!view&&m.opening){
       show(null,'<div class="ar-inner"><h1>Campaign paused</h1><p>The saved campaign could not be opened. Its data has been kept on this device.</p>'+
         button('retry','Try again','ar-main')+'</div>',null);
     }else{note(m.message);if(view){controls();draw()}}
     return;
   }
   if(m.type==='plan')return travel(m);
   if(!m.view){welcome();return}
   game??=await devData;
   const prev=view;
   view=m.view;connected=m.connected;
   if(m.refreshed){
     price=null;aim=null;redirect=null;close();
     note(view.pending?'The choice changed. Review the new cost before confirming.':'Campaign updated. Choose again to continue.');
   }
   if(prev?.id!==view.id){
     backup=null;close();
     const id=view.id.slice(-32);
     if(look){HeroAppearance.write(id,look);look=null}
     const rows=HeroAppearance.read(id);
     models=Object.fromEntries(pair.map(k=>{
       const a=view.actors[k],gear=HeroEquipment.inventory(a.gear.map(type=>({type,equipped:true})));
       return [k,HeroEquipment.compose(HeroAppearance.resolve(a.cls,rows[k].pick),gear)];
     }));
   }
   el('editor').hidden=true;el('table').hidden=false;
   if(prev?.place!==view.place||prev?.id!==view.id)initMap();
   controls();draw();
   const next=redirect;redirect=null;
   if(next&&prev?.id===view.id&&prev.place===view.place&&prev.actor===view.actor)approach(next);
 };
 worker.postMessage({op:'resume'});
})();
