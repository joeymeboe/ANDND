// Presentation only. The host has already resolved each occurrence. No save,
// choice, game clock, dice stream or service is accessible from this player.
const MagicPlayer=(()=>{
  'use strict';
  const mounted=new WeakMap(),receipts=new WeakMap();
  const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
  const seed=id=>(parseInt(id.slice(0,8),16)^parseInt(id.slice(-8),16))>>>0;
  const drawAPI=()=>typeof MagicDraw!=='undefined'?MagicDraw:null;
  function valid(view){
    try{return drawAPI()?.valid(view?.magic,view?.stamp)===true}
    catch{return false}
  }

  // Groups run in order. Their members share a start. A single queued
  // callback services all tracks. Every crossed boundary is observable
  // in order even on a slow display. There are no completion actions.
  function timeline({now,request,cancel,paint,edge}){
    const tracks=new Map();
    let time=0,previous=now(),pending=null,paused=false,closed=false,serial=0;
    function stop(){
      if(pending!==null)cancel(pending);
      pending=null;
    }
    function advance(){
      const sample=now();
      if(!paused)time+=Math.max(0,sample-previous);
      previous=Math.max(previous,sample);
    }
    function render(){
      if(closed)return;
      const frames=[],edges=[];
      for(const [name,jobs] of tracks){
        for(const job of jobs){
          if(time<job.start)continue;
          if(!job.started){
            job.started=true;edges.push({job,at:job.start,phase:'start'});
          }
          if(time>=job.end)edges.push({job,at:job.end,phase:'finish'});
          else frames.push({track:name,item:job.item,t:(time-job.start)/(job.end-job.start),
            age:(time-job.start)/1000});
        }
        const left=jobs.filter(j=>time<j.end);
        if(left.length)tracks.set(name,left);else tracks.delete(name);
      }
      if(edge)for(const e of edges.sort((a,b)=>a.at-b.at||a.job.order-b.job.order))
        edge(e.job.track,e.job.item,e.phase,e.at);
      paint(frames);
      if(!tracks.size||closed||paused)stop();
      else if(pending===null)pending=request(tick);
    }
    function tick(){
      pending=null;
      if(!closed&&!paused){advance();render()}
    }
    function play(track,groups){
      if(closed)return;
      advance();
      let start=time;
      const jobs=[];
      for(const group of groups){
        let end=start;
        for(const item of group){
          if(!Number.isFinite(item.duration)||item.duration<=0)throw new RangeError('Invalid duration');
          const until=start+item.duration;
          jobs.push({track,item,start,end:until,order:serial++});
          end=Math.max(end,until);
        }
        start=end;
      }
      tracks.set(track,jobs);render();
    }
    function remove(track,skip){
      if(closed||!tracks.has(track))return;
      advance();
      const jobs=tracks.get(track);
      tracks.delete(track);
      if(edge)for(const j of jobs)edge(track,j.item,skip?'skip':'cancel',time);
      render();
    }
    return {play,skip:name=>remove(name,true),cancel:name=>remove(name,false),
      pause(){if(closed||paused)return;advance();paused=true;stop();render()},
      resume(){if(closed||!paused)return;advance();paused=false;render()},
      dispose(){closed=true;stop();tracks.clear()},
      get pending(){return pending!==null},get size(){return tracks.size}};
  }

  // Only local, already-authorized references may reach this adapter.
  // Source and target remain symbolic in this legacy projection.
  function projection(frame,w,h){
    if(!frame||![frame.width,frame.height,w,h].every(n=>Number.isFinite(n)&&n>0))return null;
    function point(ref){
      const actor=ref==='actor'?0:ref?.actor;
      const id=Number.isInteger(actor)&&actor>=0?
        (frame.actor?frame.actor(actor):frame.actors?.[actor]):ref?.point;
      if(!Number.isInteger(id)||id<0)return null;
      const pair=frame.point?frame.point(id):frame.points?.[id];
      if(!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isFinite))return null;
      return {x:pair[0]*w/frame.width,y:pair[1]*h/frame.height};
    }
    function path(refs){
      if(!Array.isArray(refs)||!refs.length)return null;
      const vertices=refs.map(point);
      return vertices.every(Boolean)?vertices:null;
    }
    return {point,path};
  }

  // Reusable Canvas drawing commands. The typed buffer is a per-frame
  // scratch pad, never an animation clock or a retained particle system.
  function layers(cap=64){
    const limit=clamp(Math.floor(cap)||0,0,64);
    let count=0,peak=0,buffer=new Float32Array(limit*4);
    function path(c,vertices,closed){
      c.beginPath();
      for(let i=0;i<vertices.length;i++){
        const p=vertices[i];
        if(i)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y);
      }
      if(closed)c.closePath();
    }
    function mask(c,polygon,paint){
      if(!polygon||polygon.length<3)return;
      c.save();
      try{path(c,polygon,true);c.clip();paint(c)}
      finally{c.restore();c.beginPath()}
    }
    function segment(c,a,b,color,width){
      path(c,[a,b],false);c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
    function particle(x,y,r,alpha){
      if(!buffer||count>=limit)return false;
      const i=4*count++;
      buffer[i]=x;buffer[i+1]=y;buffer[i+2]=r;buffer[i+3]=clamp(alpha,0,1);
      peak=Math.max(peak,count);
      return true;
    }
    function dots(c,color){
      const opacity=c.globalAlpha;
      c.fillStyle=color;
      for(let i=0;i<4*count;i+=4){
        c.globalAlpha=opacity*buffer[i+3];c.beginPath();
        c.arc(buffer[i],buffer[i+1],buffer[i+2],0,Math.PI*2);c.fill();
      }
      c.globalAlpha=opacity;
    }
    return {path,mask,segment,particle,dots,reset(){count=0},
      get peak(){return peak},get bytes(){return buffer?.byteLength??0},
      dispose(){buffer=null;count=0}};
  }

  const names={actor:'You',source:'Source',target:'Target'};
  const phase={cast:'Cast',hit:'Hit',miss:'Miss',block:'Blocked',hold:'Active',end:'Ended'};
  function title(c){
    return c.material[0].toUpperCase()+c.material.slice(1)+' '+c.kind+
      (c.count>1?' × '+c.count:'')+' · '+phase[c.phase];
  }
  function describe(c){
    return title(c)+'. '+names[c.from]+(c.to===c.from?'':' to '+names[c.to])+'.';
  }
  function html(view){
    if(!valid(view))return '';
    return '<figure class="magic-strip" hidden>'+
      '<canvas aria-hidden="true" width="1" height="1"></canvas>'+
      '<figcaption><span class="magic-from"></span><strong></strong><span class="magic-to"></span></figcaption>'+
      '</figure>';
  }
  function position(key,ends,w,h){
    let offset=.5;
    if(ends.length>1){
      const i=ends.indexOf(key);
      offset=ends.length===3?[.18,.5,.82][i]:[.19,.81][i];
    }
    return {x:w*offset,y:h*.53};
  }
  function roomCue(c){
    return c.from==='actor'&&c.to==='actor'&&(!c.targets||c.targets.every(x=>x==='actor'))&&
      ['aura','ward','heal','glyph','burst','splash'].includes(c.kind);
  }
  function draw(c,ctx,w,h,frame,positionOf,detail,tools){
    const from=positionOf(c.from),to=positionOf(c.to),targets=c.targets?.map(positionOf);
    if(!from||!to||targets?.some(p=>!p))return;
    const reduced=!frame||frame.reduced===true;
    const shape={cue:c,from,to,t:frame?.t??.68,age:frame?.age??0,w,h,
      seed:seed(c.id),scale:Math.min(w/320,h/130),detail:reduced?0:detail,reduced,layers:tools};
    if(targets)shape.targets=targets;
    drawAPI().draw(ctx,shape);
  }


  // Only the validated optional attachment can supply geometry. Poses
  // and points are already in RoomOrbit world space. Never join missing
  // endpoints or turn a clipped face into an unbounded impact sprite.
  function locate(cue,item,poses,points){
    const xyz=p=>Array.isArray(p)&&p.length===3&&[0,1,2].every(i=>Number.isFinite(p[i]));
    if(Object.hasOwn(item,'actor')){
      const p=poses?.[item.actor]?.position;
      if(xyz(p))return {point:[p[0],p[1],p[2]+.48]};
    }else if(Object.hasOwn(item,'point')){
      const point=points?.[item.point];
      if(xyz(point))return {point};
    }else if(item.legs&&['arc','ray','beam','missile'].includes(cue.kind)){
      const [start,first]=item.legs[0];
      // MagicDirected supports one root, or a primary followed by direct
      // forks. Deeper chains require another recipe and must stay compact.
      if(!item.legs.every(([i],n)=>i===(n&&cue.kind==='arc'?first:start)))return;
      const from=points?.[start],targets=item.legs.map(([,i])=>points?.[i]);
      if(xyz(from)&&targets.every(xyz))return {from,targets};
    }else if(item.faces&&['wall','field','vines'].includes(cue.kind)){
      const pieces=item.faces.map(tri=>tri.map(i=>points?.[i]));
      if(pieces.every(tri=>tri.every(xyz)))return {pieces};
    }
  }

  function mount(root,view,{fresh=false,room=null,still=false,detail=2}={}){
    const empty={dispose(){}};
    if(!root?.querySelector)return empty;
    mounted.get(root)?.dispose();
    const strip=root.querySelector('.magic-strip');
    if(!strip||!valid(view))return empty;
    const doc=strip.ownerDocument,win=doc.defaultView;
    const seen=receipts.get(doc)||new Set();
    receipts.set(doc,seen);
    const {events,active}=view.magic;
    // IDs are opaque occurrences, not positions or spell names. A restored
    // event is consumed too. Replaying its old reply cannot make it fresh.
    const play=[];
    for(const cue of events){
      const key=(view.actor??'')+'/'+cue.id;
      if(seen.has(key)||seen.size>=16384)continue;
      seen.add(key);
      if(fresh===true&&!doc.hidden)play.push(cue);
    }
    if(!play.length&&!active.length)return empty;
    const map=typeof MagicMap!=='undefined'?MagicMap.read(view):null;
    const items=new Map(map?.items.map(item=>[item.id,item]));
    const frameRef=view.frame,floorKey=frameRef?.floor?.key,walkKey=frameRef?.walk?.key,battleKey=frameRef?.battle?.key;
    const stamp=view.stamp,viewer=view.actor,identity=map?.frame;
    // A replacement view normally remounts the player. Invalidate the
    // old layer even if the room changes while ready or a tick is pending.
    function sameView(){
      return !map||view.frame===frameRef&&view.actor===viewer&&view.stamp===stamp&&
        view.magicMap===map&&map.frame===identity&&frameRef.floor?.key===floorKey&&frameRef.walk?.key===walkKey&&frameRef.battle?.key===battleKey;
    }
    const wantsRoom=[...active,...play].some(c=>items.has(c.id)||roomCue(c));
    const media=win.matchMedia('(prefers-reduced-motion: reduce)');
    const page=strip.closest('#areaRoot')||strip.closest('.ar-page');
    const canvas=strip.querySelector('canvas'),caption=strip.querySelector('strong');
    const left=strip.querySelector('.magic-from'),right=strip.querySelector('.magic-to');
    const tools=layers(),signal=new AbortController();
    let disposed=false,attached=false,quiet=still===true,interrupted=false;
    let activeLayer=null,resize=null,observer=null,ctx=null,current=null;
    let inRoom=[],inStrip=[],lastStrip=null,width=0,height=0;
    let preset=[0,1,2].includes(detail)?detail:1;
    const reduced=()=>quiet||media.matches||page?.classList.contains('ar-still')===true;
    const connected=()=>strip.isConnected&&!disposed;
    const legacy=c=>roomCue(c)&&(!items.has(c.id)||items.get(c.id).actor===0);
    const shown=new Set(),offered=new Set();
    let stripPainted=false,actorAnchor=true,toolbar=null,barHeight=0,home=null;
    const projectable=c=>activeLayer&&(shown.has(c.id)||actorAnchor&&legacy(c));
    if(items.size)paintRoom.worldFrames=(poses,points)=>{
      offered.clear();
      if(!connected()||doc.hidden||!attached)return [];
      if(!sameView()){dispose();return []}
      const frames=[];
      function append(cue,sample){
        const item=items.get(cue.id);
        if(!item)return;
        const geometry=locate(cue,item,poses,points);
        if(!geometry)return;
        const reduced=!sample||sample.reduced===true;
        frames.push({cue,...geometry,t:sample?.t??.68,age:sample?.age??0,reduced,detail:reduced?0:preset});
        offered.add(cue.id);
      }
      for(const cue of active)append(cue,null);
      if(current)append(current.item.cue,current);
      return frames;
    };
    const clock=timeline({now:()=>win.performance.now(),
      request:fn=>win.requestAnimationFrame(fn),cancel:id=>win.cancelAnimationFrame(id),
      paint(frames){current=frames[0]??null;redraw()}});
    function paintRoom(pen,frame){
      if(!connected()||doc.hidden)return;
      if(!sameView()){dispose();return}
      const {width:w,height:h}=room.board.getBoundingClientRect();
      const scene=projection(frame,w,h);
      if(items.size){
        // The room supplies a fresh draw receipt even on context loss.
        // A culled or occluded pass still owns its cue if it was submitted.
        shown.clear();
        for(const id of frame.mapShown??[])if(offered.has(id))shown.add(id);
        offered.clear();
        actorAnchor=!!scene?.point('actor');
        inStrip=active.filter(c=>!projectable(c));
        const event=current?.item.cue;
        if(event&&items.has(event.id)){
          if(!projectable(event))lastStrip=event;
          else if(lastStrip===event)lastStrip=null;
        }
        paintStrip();
        stripPainted=true;
      }
      if(!scene||!actorAnchor)return;
      pen.scale(frame.width/w,frame.height/h);
      for(const cue of inRoom)if(!shown.has(cue.id))draw(cue,pen,w,h,null,scene.point,0,tools);
      if(current&&legacy(current.item.cue)&&!shown.has(current.item.cue.id))
        draw(current.item.cue,pen,w,h,current,scene.point,preset,tools);
    }
    // Engraved anchors are diagram labels only. They do not express
    // distance, facing, terrain, count of unseen creatures or hit testing.
    function marks(c,w,h,ends,point){
      tools.reset();
      const s=Math.min(w/320,h/130),r=19*s;
      for(let j=0;j<ends.length;j++){
        const {x,y}=point(ends[j]);
        const ink=j?'#92d8ca':'#eed199';
        c.strokeStyle=ink+'55';c.lineWidth=1;
        c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.stroke();
        c.beginPath();c.arc(x,y,r+4,Math.PI*.64,Math.PI*1.36);c.stroke();
        c.beginPath();c.arc(x,y,r+4,-Math.PI*.36,Math.PI*.36);c.stroke();
        c.fillStyle=ink;
        const d=3.5*s;
        tools.path(c,[{x,y:y-d*1.7},{x:x+d,y},{x,y:y+d*1.7},{x:x-d,y}],true);
        c.fill();
        if(preset>0)for(let i=0;i<12;i++){
          const a=Math.PI*i/6;
          tools.particle(x+(r+4)*Math.cos(a),y+(r+4)*Math.sin(a),i%3?.7:1.3,.65);
        }
      }
      tools.dots(c,'#d4ddce');
    }
    function paintStrip(){
      const event=current&&!projectable(current.item.cue)?current.item.cue:null;
      const main=event??inStrip[0]??lastStrip;
      const onMap=strip.classList.contains('magic-on-map');
      // A lost GL context retires the camera controls. Keep the walk tray
      // and Stop where they were. If a newly compact cue needs a receipt,
      // use only the vacated bar, without covering any room or input.
      if(toolbar?.hidden&&!home){
        if(main&&onMap&&barHeight&&toolbar.parentElement&&win.getComputedStyle(toolbar.parentElement).flexDirection==='column'){
          home=doc.createComment('magic receipt');
          strip.before(home);
          strip.style.setProperty('--magic-bar-height',barHeight+'px');
          strip.classList.add('magic-dock');
          toolbar.classList.remove('magic-reserve');
          toolbar.after(strip);
        }else toolbar.classList.add('magic-reserve');
      }
      if(onMap===!!main)strip.classList.toggle('magic-on-map',!main);
      if(!main)return;
      if(!ctx){
        ctx=canvas.getContext('2d');
        if(!ctx)throw Error('No magic surface');
        resize.observe(canvas);
      }
      if(onMap||!width||!height)sizeStrip();
      if(!width||!height)return;
      const ends=Array.from(new Set([main.from,main.to,...(main.targets||[])]));
      const point=k=>position(k,ends,width,height);
      ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
      ctx.clearRect(0,0,width,height);
      marks(ctx,width,height,ends,point);
      for(const cue of inStrip){
        const roles=Array.from(new Set([cue.from,cue.to,...(cue.targets||[])]));
        draw(cue,ctx,width,height,null,k=>position(k,roles,width,height),0,tools);
      }
      if(event)draw(event,ctx,width,height,current,point,preset,tools);
      // A settled receipt keeps its caption and endpoints. Never draw the
      // last impact before its turn, after skip, or on a later resize.
      const label=title(main)+(inStrip.length>1?' · '+inStrip.length+' active':'');
      if(caption.textContent!==label)caption.textContent=label;
      const a=ends.length===1?'':names[main.from],b=ends.length===1?'':names[main.to];
      if(left.textContent!==a)left.textContent=a;
      if(right.textContent!==b)right.textContent=b;
    }
    function redraw(){
      if(!attached||disposed||doc.hidden)return;
      if(!connected()||!sameView()){dispose();return}
      try{
        tools.reset();
        stripPainted=false;
        activeLayer?.redraw();
        if(!stripPainted)paintStrip();
      }catch{dispose()}
    }
    function sizeStrip(){
      if(ctx){
        const rect=canvas.getBoundingClientRect();
        width=rect.width;height=rect.height;
        const ratio=Math.min(2,win.devicePixelRatio||1);
        const w=clamp(Math.round(width*ratio),1,640),h=clamp(Math.round(height*ratio),1,260);
        if(canvas.width!==w)canvas.width=w;
        if(canvas.height!==h)canvas.height=h;
      }
    }
    function measure(){
      if(!connected()||doc.hidden)return;
      if(!strip.classList.contains('magic-on-map'))sizeStrip();
      redraw();
    }
    function skip(){
      interrupted=true;
      if(clock.size)clock.skip('magic');
      else if(current){current=null;redraw()}
    }
    function visibility(){
      if(doc.hidden)skip();
      else measure();
    }
    function motion(){if(reduced())skip()}
    function start(ready){
      if(!connected()||!sameView()){dispose();return}
      try{
        if(ready&&view.frame&&wantsRoom&&room?.effects&&
          (items.size||Number.isInteger(view.frame.actors?.[0])))activeLayer=room.effects(paintRoom);
        inRoom=active.filter(c=>activeLayer&&legacy(c));
        inStrip=active.filter(c=>!projectable(c));
        lastStrip=play.filter(c=>!projectable(c)&&!(activeLayer&&items.has(c.id))).at(-1);
        if(active.length>4)preset=0;
        strip.setAttribute('role','img');
        strip.setAttribute('aria-label',[...play,...active].map(describe).join(' '));
        strip.classList.toggle('magic-on-map',!lastStrip&&!inStrip.length);
        strip.hidden=false;
        if(activeLayer){
          resize.observe(room.board);
          const bar=room.board.closest?.('.rv-room')?.querySelector('.rv-tools');
          if(bar&&!bar.hidden){
            toolbar=bar;
            barHeight=bar.getBoundingClientRect().height;
          }
        }
        attached=true;
        measure();
        if(!play.length||interrupted||doc.hidden)return;
        if(reduced()){
          current={item:{cue:play.at(-1)},reduced:true,t:.68,age:0};
          redraw();
          return;
        }
        const duration=Math.min(880,2700/play.length);
        clock.play('magic',play.map(cue=>[{cue,duration}]));
      }catch{dispose()}
    }
    function dispose(){
      if(disposed)return;
      disposed=true;
      clock.dispose();signal.abort();observer?.disconnect();resize?.disconnect();
      activeLayer?.dispose();activeLayer=null;
      tools.dispose();shown.clear();offered.clear();items.clear();
      strip.hidden=true;canvas.width=canvas.height=1;
      toolbar?.classList.remove('magic-reserve');
      if(home){
        strip.style.removeProperty('--magic-bar-height');
        strip.classList.remove('magic-dock');
        home.replaceWith(strip);
      }
      home=toolbar=null;
      ctx=current=lastStrip=null;inRoom=[];inStrip=[];
      if(mounted.get(root)===instance)mounted.delete(root);
    }
    const instance={dispose,skip,setReduced(value){quiet=value===true;motion()}};
    mounted.set(root,instance);
    try{
      const options={signal:signal.signal};
      doc.addEventListener('visibilitychange',visibility,options);
      win.addEventListener('pagehide',skip,options);
      media.addEventListener('change',motion,options);
      resize=new ResizeObserver(measure);
      observer=new MutationObserver(()=>{
        if(!connected())dispose();
        else if(page?.classList.contains('ar-still'))motion();
      });
      for(let node=strip;node;node=node.parentNode)
        observer.observe(node,{childList:true,...(node===page?{attributes:true,attributeFilter:['class']}:{})});
      if(room?.ready&&view.frame&&wantsRoom)
        room.ready.then(start,()=>start(false));
      else start(false);
    }catch{dispose()}
    return instance;
  }
  return Object.freeze({html,mount,timeline,projection,layers,seed});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MagicPlayer;
