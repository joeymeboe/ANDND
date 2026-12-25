// All coordinates and timelines here are authored samples. No session input,
// network fetch, persistence, game clock or live campaign is required.
const MagicGallery=(()=>{
  'use strict';
  const $=id=>document.getElementById(id),cap=s=>s[0].toUpperCase()+s.slice(1);
  const shapes={
    wall:['earth','ice','Compare one wall across materials. Switch off frost to isolate the palette.'],
    aura:['radiant','force','The halo follows the moving crystal.'],
    heal:['nature','radiant','A single healing bloom rises from the recipient.'],
    ward:['force','ice','Two wards overlap. The first expires while the second stays attached.'],
    vines:['nature','poison','The ground remains after the left crystal escapes its coil.'],
    glyph:['radiant','psychic','Only the observer who sees the seal can see it activate.'],
    field:['water','acid','Both surfaces are clipped to the same ground outline.'],
    teleport:['shadow','air','Watch the departure and arrival as two separate cues.'],
    layers:['earth','ice','A broken wall, ground vines, a moving aura, a revealed seal and a burst.'],
    ray:['ice','acid','Compare a single trajectory with two color treatments.'],
    beam:['lightning','force','Both endpoints follow the same moving anchors.'],
    missile:['force','fire','Four darts split three to one between two recipients.'],
    arc:['lightning','psychic','One hit forks toward two more visible targets.'],
    spray:['poison','fire','A cone opens toward its approved front.'],
    wave:['water','thunder','The front moves across the same distance in both views.'],
    burst:['fire','ice','Light and debris expand from one point of impact.'],
    splash:['water','acid','Only the impact plays. No lingering ground effect follows.']
  };
  const bent=[[.105,.655],[.20,.705],[.30,.765],[.40,.82],[.50,.875],[.60,.815],[.70,.755],[.8,.695],[.895,.64]];
  const flat=bent.map(([x])=>[x,.775]);
  const patch=[[.17,.71],[.36,.48],[.60,.45],[.78,.55],[.86,.75],[.67,.89],[.30,.89]];
  const floor=[[.115,.79],[.30,.67],[.58,.71],[.79,.64],[.89,.82],[.74,.97],[.27,.96]];
  const during=(t,a,b)=>Math.max(0,Math.min(1,(t-a)/(b-a)));
  const pt=(x,y)=>({x,y}),center=pt(160,68),total=2400;
  const keyframes=[0,600,1200,1800,2400];
  const defaults={detail:2,reduced:false,gray:false,bend:true,breach:false,wrap:true,frost:true,reveal:true};
  function sample(kind,material,ms,options={}){
    const opt={...defaults,...options},frames=[],markers=[];
    const time=ms/total,age=ms/1000,move=opt.reduced?.5:time;
    const moving=pt(102+116*move,69+5*Math.sin(move*Math.PI*2));
    function add(k,m,id,phase,t,to=center,extras={},props={}){
      const seed=6201+id;
      const cue={id:seed.toString(16).padStart(16,'0'),kind:k,material:m,phase,
        count:1,from:'source',to:'target',...extras};
      frames.push({cue,t,age,from:center,to,w:320,h:130,scale:1,
        detail:opt.detail,reduced:opt.reduced,seed,...props});
    }
    function lasting(k,m,id,to,extras={},props={}){
      if(ms===total)return;
      const phase=ms<840?'cast':ms<2000?'hold':'end';
      const t=phase==='cast'?ms/1050:phase==='hold'?.64:(ms-2000)/400;
      add(k,m,id,phase,t,to,extras,props);
    }
    if(kind==='wall'||kind==='layers'){
      lasting('wall',material,1,center,{segments:opt.bend?bent:flat,
        gap:opt.breach||kind==='layers'?4:-1,frost:opt.frost});
    }
    if(kind==='layers'){
      if(ms<2010)add('vines','nature',2,'hold',.6,center,{segments:floor});
      const owner=pt(62+95*move,86);
      markers.push(owner);
      if(ms<1860)add('aura','radiant',3,'hold',.6,owner);
      if(ms<1320&&opt.reveal)add('glyph','force',4,ms<900?'hold':'hit',during(ms,900,1320),pt(214,88));
      if(ms>=1220&&ms<1880&&opt.reveal)add('burst','fire',5,'hit',during(ms,1220,1880),pt(214,83));
    }else if(kind==='aura'||kind==='ward'){
      markers.push(moving);
      if(kind==='ward'&&ms<1150)add('ward','radiant',2,'hold',.6,pt(moving.x+22,moving.y-6));
      lasting(kind,material,3,moving);
    }else if(kind==='glyph'){
      if(opt.reveal&&ms<2000)add(kind,material,1,ms<1150?'hold':'hit',during(ms,1150,2000));
    }else if(kind==='vines'||kind==='field'){
      const wraps=[];
      if(kind==='vines'){
        markers.push(pt(125,84),pt(194,85));
        if(opt.wrap&&ms>=520&&ms<1550)wraps.push(markers[0]);
      }
      lasting(kind,material,1,center,{segments:patch});
      if(wraps.length)add(kind,material,2,'hold',.64,markers[0],{segments:patch},{wraps});
    }else if(kind==='teleport'){
      if(ms<1100)add(kind,material,1,'cast',during(ms,0,1100),pt(227,69),{},{from:pt(93,69)});
      if(ms>=1200&&ms<total)add(kind,material,2,'hit',during(ms,1200,total),pt(227,69));
    }else if(['heal','burst','splash'].includes(kind)){
      if(kind==='heal')markers.push(center);
      if(ms<total)add(kind,material,1,'hit',time);
    }else if(kind!=='wall'){
      const from=pt(54,72),to=pt(249,kind==='beam'?50+move*32:66);
      const targets=kind==='arc'?[pt(175,72),pt(249,46),pt(267,94)]:
        kind==='missile'?[to,to,to,pt(212,91)]:[to];
      markers.push(from,...new Set(targets));
      if(ms<total)add(kind,material,1,kind==='beam'?'hold':'hit',time,targets[0],
        {count:targets.length},{from,targets});
    }
    return {frames,markers};
  }
  function paint(canvas,kind,material,ms,options={}){
    const ctx=canvas.getContext('2d'),scale=canvas.width/320;
    const scene=sample(kind,material,ms,options);
    if(options.activeOnly)scene.frames=scene.frames.filter(f=>f.cue.phase==='hold');
    ctx.setTransform(scale,0,0,scale,0,0);ctx.clearRect(0,0,320,130);
    if(!options.transparent)GalleryScene.paint(ctx);
    const behind=f=>f.cue.kind==='wall'||f.cue.kind==='vines'&&!f.wraps;
    for(const frame of scene.frames)if(behind(frame))MagicDraw.draw(ctx,frame);
    if(!options.transparent)for(const pt of scene.markers)GalleryScene.marker(ctx,pt);
    for(const frame of scene.frames)if(!behind(frame))MagicDraw.draw(ctx,frame);
    return scene;
  }
  function tile(width=640){
    const c=document.createElement('canvas');
    c.width=width;c.height=width*130/320;return c;
  }
  function sheet(kind,swatches,options={},times=[240,720,1370,1800,2220]){
    const w=480,h=195,bar=33,canvas=document.createElement('canvas');
    canvas.width=w*times.length;canvas.height=(h+bar)*swatches.length;
    const ctx=canvas.getContext('2d'),mini=tile(960);
    ctx.fillStyle='#0c1017';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.font='15px system-ui';ctx.fillStyle='#e8d7b7';
    swatches.forEach((m,i)=>times.forEach((ms,j)=>{
      const x=j*w,y=i*(h+bar);
      paint(mini,kind,m,ms,options);
      ctx.fillText(cap(kind)+'   /   '+cap(m)+'     ·     '+ms+' ms',x+12,y+22);
      ctx.save();if(options.gray)ctx.filter='grayscale(1)';
      ctx.drawImage(mini,x,y+bar,w,h);ctx.restore();
    }));
    return canvas;
  }
  let recipe='wall',job=null,previous=0,clock=1370;
  const controls=['bend','breach','gray','wrap','reveal','reduced','frost'];
  const options=()=>Object.fromEntries([...controls.map(k=>[k,$(k).checked]),['detail',Number($('detail').value)]]);
  const slots=[$('a'),$('b')];
  const colors=()=>slots.map(s=>s.value);
  function scrub(value){
    clock=value;
    const ms=Math.round(value),opt=options();
    $('stamp').value=(ms/1000).toFixed(2)+' s';$('clock').value=ms;
    for(const slot of slots){
      const article=slot.closest('article'),canvas=article.querySelector('canvas');
      paint(canvas,recipe,slot.value,ms,opt);
    }
  }
  function refresh(){
    const wall=recipe==='wall'||recipe==='layers';
    $('bendLabel').hidden=!wall;$('breachLabel').hidden=recipe!=='wall';
    $('wrapLabel').hidden=recipe!=='vines';
    $('revealLabel').hidden=!['glyph','layers'].includes(recipe);
    $('frostLabel').hidden=!wall||!colors().includes('ice');
    for(const slot of slots){
      const box=slot.closest('article'),m=slot.value;
      box.querySelector('i').style.backgroundColor=MagicMaterials.get(m).base;
      box.querySelector('small').textContent=cap(recipe)+(wall&&m==='ice'&&$('frost').checked?' + frost':'');
      box.querySelector('canvas').style.filter=$('gray').checked?'grayscale(1)':'';
    }
    scrub(clock);
  }
  function stop(){
    if(job!==null)cancelAnimationFrame(job);job=null;
    $('play').setAttribute('aria-label','Play');$('play').title='Play';
    $('play').querySelector('path').setAttribute('d','M5 2.5v15L17 10z');
  }
  function choose(k){
    stop();recipe=k;
    slots.forEach((s,i)=>s.value=shapes[k][i]);
    document.querySelectorAll('#recipes button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.recipe===k)));
    $('note').textContent=shapes[k][2];
    $('others').value=document.querySelector('[data-recipe="'+k+'"]')?'':k;
    $('others').classList.toggle('chosen',!!$('others').value);
    clock=k==='teleport'?1700:k==='layers'?1460:k==='ward'?920:1370;refresh();
  }
  function tick(now){
    const elapsed=(now-previous)*Number($('speed').value);
    previous=now;scrub((clock+elapsed)%total);
    job=requestAnimationFrame(tick);
  }
  function seek(ms){stop();scrub(ms)}
  for(const k of Object.keys(shapes)){
    if(['ray','beam','missile','arc','spray','wave','burst','splash'].includes(k)){
      $('others').add(new Option(cap(k),k));continue;
    }
    const button=document.createElement('button');button.dataset.recipe=k;
    button.textContent=cap(k);button.onclick=()=>choose(k);$('recipes').append(button);
  }
  $('others').onchange=()=>choose($('others').value||'wall');
  for(const slot of slots){
    for(const m of MagicMaterials.names)slot.add(new Option(cap(m),m));
    slot.onchange=refresh;
  }
  for(const k of [...controls,'detail'])$(k).onchange=()=>{if(k==='reduced')stop();refresh()};
  $('reduced').checked=matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('clock').oninput=()=>seek(Number($('clock').value));
  $('back').onclick=()=>seek(keyframes.findLast(n=>n<clock)??0);
  $('next').onclick=()=>seek(keyframes.find(n=>n>clock)??total);
  keyframes.forEach(ms=>{
    const b=document.createElement('button');b.textContent=Number((ms/1000).toFixed(1))+'s';
    b.onclick=()=>seek(ms);$('ticks').append(b);
  });
  $('play').onclick=()=>{
    if(job!==null)return stop();
    $('play').setAttribute('aria-label','Pause');$('play').title='Pause';
    $('play').querySelector('path').setAttribute('d','M4 3h4v14H4zM12 3h4v14h-4z');
    previous=performance.now();job=requestAnimationFrame(tick);
  };
  $('export').onclick=()=>{
    const link=document.createElement('a');link.download=recipe+'-'+colors().join('-')+'.png';
    link.href=sheet(recipe,colors(),options()).toDataURL('image/png');link.click();
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  window.addEventListener('pagehide',stop);
  choose('wall');
  return Object.freeze({sample,paint,sheet,tile});
})();
