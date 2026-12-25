// Public practice tower and in-memory client. No bookmarks, game saves,
// campaign source, network transport or paid requests. Run one scope at a time.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const assembly=require('../game/build.cjs').assemble();
const {frame}=require('../campaign/room-surface43.cjs');
const {tower}=require('./square-handoff.cjs');
const {observation,project}=require('./house-map-tower.cjs');
const out=path.join(__dirname,'../evidence/production/animation-engine/v1');
const game=name=>fs.readFileSync(path.join(__dirname,'../game',name),'utf8');
const hash=src=>createHash('sha256').update(src).digest('hex').slice(0,12);
const stamp='f'.repeat(64);
function fixture(width){
  const {Square}=require('../campaign/game-runtime.cjs');
  const doc=tower(3),s=Square.create(doc,41,'wizard');
  const chart=project(observation(Square.chart(doc,s),s),'hero',s.revision);
  const {active:{q,r},floor,floors}=chart.chart;
  const here=floors.find(f=>f.id===floor),link=here.links.find(x=>!x.locked);
  const steps=Array.from({length:link.r-r},(_,i)=>({q,r:r+i+1}));
  const room=frame({width,actor:{q,r},cells:here.cells.map(({q,r,wall})=>({q,r,wall})),
    portals:[{id:link.id,kind:link.kind,label:'Stairs up',q:link.q,r:link.r,steps}]});
  assert(room);
  return {actor:'hero',frame:room,stamp,chart};
}
function sample(view,n,events=[],active=[],actor=view.actor){
  const magic={v:1,stamp:(''+n).padStart(64,'0'),events,active};
  return {...view,actor,stamp:magic.stamp,magic};
}
const cue=(n,kind,material,phase='hold',from='actor',to='actor',count=1)=>
  ({id:n.toString(16).padStart(16,'0'),kind,material,phase,from,to,count});
const ring=cue(1,'aura','radiant'),other=cue(2,'aura','radiant');
const approved=JSON.parse(fs.readFileSync(path.join(out,'approved.json')));
const ice=cue(4,'ray','ice','hit','actor','target');
const parts=['campaign.css','creator.css','minimap.css','magic.css','minimap.js',
  ...['materials','directed','area','burst','draw','player'].map(x=>'magic-'+x+'.js')];
const pins=()=>Object.fromEntries(parts.map(key=>[key,hash(game(key))]));
function install({manual,src}){
  const audit=window.audit={sent:[],records:[],times:[],stop:0,back:0,now:0};
  const nativeRAF=requestAnimationFrame.bind(window),nativeCancel=cancelAnimationFrame.bind(window);
  const queue=new Map(),visuals=new Set();
  let serial=0;
  if(manual)Object.defineProperty(performance,'now',{value:()=>audit.now});
  window.requestAnimationFrame=fn=>{
    if(fn.name!=='advance'&&fn.name!=='tick')return nativeRAF(fn);
    let id;
    const call=t=>{visuals.delete(id);fn(t)};
    if(manual){id=--serial;queue.set(id,call)}
    else id=nativeRAF(call);
    if(fn.name==='tick')visuals.add(id);
    return id;
  };
  window.cancelAnimationFrame=id=>{
    visuals.delete(id);
    if(!queue.delete(id))nativeCancel(id);
  };
  audit.tick=ms=>{
    audit.now+=ms;const callbacks=[...queue.values()];queue.clear();
    callbacks.forEach(fn=>fn(audit.now));return queue.size;
  };
  audit.pending=()=>visuals.size;
  const player=manual?new Function('MagicDraw',src+';return MagicPlayer;')({
    valid:MagicDraw.valid,draw(c,f){
      if(audit.records.length<500)audit.records.push({id:f.cue.id,phase:f.cue.phase,t:f.t,age:f.age,
        map:c.canvas.classList.contains('rv-board'),from:f.from,to:f.to,reduced:f.reduced,detail:f.detail});
      return MagicDraw.draw(c,f);
    }}):MagicPlayer;
  audit.P=player;
  const host=document.getElementById('areaRoot');
  audit.close=()=>{
    audit.magic?.dispose();audit.magic=null;
    audit.room?.dispose();audit.room=null;
    audit.chart?.destroy();audit.chart=null;
    host.replaceChildren();
  };
  audit.start=async({v,fresh=true,still=false,detail=2})=>{
    audit.close();audit.records=[];audit.data=v;
    const before=JSON.stringify(v);
    host.innerHTML='<main class="ar-page"><div class="ar-inner">'+
      '<header><h1>Watchtower</h1><button class="ar-line ar-small" id="go-back">Back</button></header>'+
      '<div class="ar-cap">Rowan · Wizard · Level 1</div><div id="session-map"></div><div id="session-room"></div>'+
      player.html(v)+'<p>Waves break against the tower below.</p>'+
      '<button class="ar-wide ar-line" id="next">Journal &amp; belongings</button></div></main>';
    document.querySelector('#go-back').onclick=()=>{audit.back++;audit.close()};
    if(v.chart){
      audit.chart=ContextMap.mount(document.querySelector('#session-map'),{onPassage:id=>audit.room.passage(id)});
      audit.chart.update(v.chart);
    }
    if(v.frame){
      audit.room=RoomView.mount(document.querySelector('#session-room'),v.frame,id=>audit.sent.push(id),
        {map:audit.chart,still});
      audit.room.stop.addEventListener('pointerdown',()=>{
        const time=performance.now();
        audit.stop++;
        nativeRAF(()=>nativeRAF(()=>audit.times.push(performance.now()-time)));
      },{capture:true});
    }
    audit.magic=player.mount(document,v,{fresh,room:audit.room,still,detail});
    if(audit.room)await audit.room.ready;
    await new Promise(resolve=>nativeRAF(()=>nativeRAF(resolve)));
    if(JSON.stringify(v)!==before)throw Error('player altered its input');
  };
  audit.hidden=flag=>{
    Object.defineProperty(document,'hidden',{value:flag,configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  };
  audit.sample=()=>{
    const board=audit.room.board,rect=board.getBoundingClientRect(),state=audit.room.sample();
    const [px,py]=audit.data.frame.views[state.angle].points[state.actors[0]];
    const point=audit.records.filter(r=>r.map&&r.phase==='hold').at(-1)?.to;
    const expected={x:px*rect.width/board.width,y:py*rect.height/board.height};
    return {x:rect.left,y:rect.top,w:rect.width,h:rect.height,angle:state.angle,
      busy:state.busy,expected,point,error:point?Math.hypot(point.x-expected.x,point.y-expected.y):null,
      pin:board.getContext('2d').getImageData(3,3,1,1).data.join(',')};
  };
}
async function prepare(browser,width,manual){
  const p=await browser.newPage({viewport:{width,height:width===320?568:844},isMobile:true,hasTouch:true,
    offline:true,deviceScaleFactor:1,reducedMotion:'no-preference'});
  const errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  p.on('request',r=>{if(!r.url().startsWith('data:'))errors.push('unexpected network')});
  p.setDefaultTimeout(3500);
  const styles=assembly.match(/<style>([\s\S]+?)<\/style>/)[1];
  for(const f of parts)assert(assembly.includes(game(f)),f);
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<style>'+styles+'</style><div id="areaRoot"></div>');
  for(const f of parts.filter(x=>x.endsWith('.js')))await p.addScriptTag({content:game(f)});
  await p.evaluate(install,{manual,src:manual?game('magic-player.js'):''});
  return {p,errors};
}
const start=(p,v,opts={})=>p.evaluate(args=>audit.start(args),{v,...opts});
const tick=(p,ms)=>p.evaluate(t=>audit.tick(t),ms);
const sampleNow=p=>p.evaluate(()=>audit.sample());
async function tap(p,key){
  const rect=await p.locator(key).boundingBox();
  assert(rect&&rect.width>0&&rect.height>0,key);
  await p.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);
}
async function capture(p,key){
  await p.screenshot({path:path.join(out,'chat2-'+key+'.png')});
}
const records=p=>p.evaluate(()=>audit.records);
const pending=p=>p.evaluate(()=>audit.pending());

async function phone(browser,width){
  const {p,errors}=await prepare(browser,width,true);
  try{
    const v=fixture(width),packet={...v,magic:approved,stamp:approved.stamp};
    const history=[];
    async function remember(step){
      const frames=await records(p);
      history.push({step,ids:[...new Set(frames.map(x=>x.id))],pending:await pending(p)});
    }
    await start(p,packet);
    await tick(p,310);
    await remember('fresh');
    const first=await sampleNow(p);
    assert(first.error!==null&&first.error<1);
    await capture(p,'room-'+width);
    const [x,y]=[first.x+40,first.y+55];
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+90,y);await p.mouse.up();
    const rotated=await sampleNow(p);
    assert.equal(rotated.angle,1);
    assert(rotated.error!==null&&rotated.error<1);
    await p.evaluate(async()=>{
      document.querySelector('#session-room').style.width='89%';
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    });
    const smaller=await sampleNow(p);
    assert(smaller.w<rotated.w&&smaller.error!==null&&smaller.error<1);
    const check=async ms=>{
      await tick(p,ms);
      const sc=await sampleNow(p);
      assert(sc.error!==null&&sc.error<1);
      assert.equal(sc.pin,smaller.pin);
      const drift=Math.max(...['x','y','w','h'].map(k=>Math.abs(smaller[k]-sc[k])));
      assert(drift<=.5);
      return drift;
    };
    const drift=[await check(80)];
    await tap(p,'.rv-action');
    await check(0);drift.push(await check(110));
    assert((await sampleNow(p)).busy);
    await tap(p,'.rv-stop');drift.push(await check(10));
    assert(!(await sampleNow(p)).busy);
    assert.deepEqual(await p.evaluate(()=>audit.sent),[]);
    await tap(p,'.cm-trigger');assert(await p.locator('.cm-sheet').isVisible());
    await tap(p,'.cm-close');assert(!await p.locator('.cm-sheet').isVisible());
    await p.evaluate(()=>document.querySelector('#areaRoot').classList.add('ar-still'));
    assert.equal(await pending(p),0);
    await p.evaluate(()=>document.querySelector('#areaRoot').classList.remove('ar-still'));
    await tick(p,60);assert.equal(await pending(p),0);
    await remember('motion interrupted');
    await start(p,packet);await remember('reply replay');
    assert.deepEqual(history.at(-1).ids,[approved.active[0].id]);
    await start(p,sample(v,1,[],[ring,other]),{fresh:false});
    await remember('two identical auras');
    assert.deepEqual(history.at(-1).ids,[ring.id,other.id]);
    await start(p,sample(v,2,[cue(7,'burst','fire','hit')],[other]),{fresh:false});
    await remember('lost reply and restore');
    assert.deepEqual(history.at(-1).ids,[other.id]);
    await start(p,sample(v,3,[],[ring],'ally'),{fresh:false});
    await remember('seat changed');assert.deepEqual(history.at(-1).ids,[ring.id]);
    await start(p,sample(v,4,[],[]));await remember('expired');
    assert.deepEqual(history.at(-1).ids,[]);
    const strip=sample({actor:'hero'},5,[ice],[]);
    await start(p,strip);await tick(p,355);
    assert.equal(await p.locator('.rv-board').count(),0);
    assert((await records(p)).every(r=>!r.map));
    assert.equal(await p.locator('.magic-from').textContent(),'You');
    assert.equal(await p.locator('.magic-to').textContent(),'Target');
    assert(!(await p.locator('.magic-strip').evaluate(f=>f.outerHTML)).includes(ice.id));
    assert(await p.evaluate(()=>document.querySelector('.ar-page').scrollWidth<=innerWidth));
    await capture(p,'strip-'+width);
    const r=await p.evaluate(()=>{
      const a=audit.records.length;
      audit.hidden(true);audit.tick(900);
      const hidden=audit.records.length-a;
      audit.hidden(false);audit.tick(100);
      return {hidden,pending:audit.pending()};
    });
    assert.deepEqual(r,{hidden:0,pending:0});
    await start(p,strip);assert.equal(await p.locator('.magic-strip').isVisible(),false);
    await p.emulateMedia({reducedMotion:'reduce'});
    const still=sample({actor:'hero'},6,[cue(9,'missile','force','hit','source','target',3)],[]);
    await start(p,still);
    assert.equal(await pending(p),0);
    assert((await records(p)).length&&(await records(p)).every(f=>f.reduced&&f.detail===0));
    await p.emulateMedia({reducedMotion:'no-preference'});
    assert.equal(await pending(p),0);
    await start(p,sample(v,7,[cue(10,'burst','radiant','hit')],[ring]));
    assert.equal(await pending(p),1);
    await tap(p,'#go-back');await tick(p,1800);
    assert.deepEqual(await p.evaluate(()=>[audit.back,audit.pending(),audit.sent.length]),[1,0,0]);
    const layers=await p.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=240;canvas.height=116;
      const c=canvas.getContext('2d'),L=audit.P.layers();
      const frame={width:240,height:116,points:[[10,12],[230,105],[10,105],[230,12]]};
      const proj=audit.P.projection(frame,240,116);
      const path=(a,b)=>proj.path([{point:a},{point:b}]);
      const polygon=[{x:30,y:10},{x:210,y:10},{x:210,y:106},{x:30,y:106}];
      L.mask(c,polygon,ctx=>{
        for(const [i,ink] of [[0,'#ffc878'],[2,'#91eeff']]){
          const [a,b]=path(i,i+1);
          L.segment(ctx,a,b,ink+'4d',11);L.segment(ctx,a,b,ink,2);
        }
        for(let i=0;i<80;i++)L.particle(6+3*i,58+25*Math.sin(i/7),1,.8);
        L.dots(ctx,'#f6ffd7');
      });
      const clipped=c.getImageData(0,0,29,116).data.every(v=>!v)&&
        c.getImageData(211,0,29,116).data.every(v=>!v);
      const inside=c.getImageData(119,57,3,3).data.some(v=>v>0);
      L.dispose();
      return {clipped,inside,bytes:L.bytes,png:canvas.toDataURL()};
    });
    assert(layers.clipped&&layers.inside&&!layers.bytes);
    if(width===320)fs.writeFileSync(path.join(out,'chat2-layers.png'),Buffer.from(layers.png.split(',')[1],'base64'));
    assert.deepEqual(errors,[]);
    return {width,first,rotated,smaller,maxDrift:Math.max(...drift),history,
      clipped:layers.clipped,hiddenDraws:r.hidden,stop:1,choices:0,back:1};
  }finally{await p.close()}
}

function busiest(v){
  const events=Array.from({length:12},(_,i)=>({...cue(100+i,i%2?'arc':'missile',i%2?'lightning':'force',
    'hit','source','target',12),targets:Array.from({length:12},()=> 'target')}));
  const active=Array.from({length:12},(_,i)=>{
    const kind=['ward','glyph','aura','wall','vines','field'][i%6];
    const material=['force','radiant','nature','ice','nature','water'][i%6];
    const anchor=i%6<3?'actor':'target';
    return cue(200+i,kind,material,'hold',anchor,anchor,12);
  });
  return sample(v,9,events,active);
}
async function profile(browser,width){
  const {p,errors}=await prepare(browser,width,false);
  try{
    const v=fixture(width),max=busiest(v);
    const session=await p.context().newCDPSession(p);
    const heap=async()=>{
      await session.send('HeapProfiler.collectGarbage');
      return (await session.send('Runtime.getHeapUsage')).usedSize;
    };
    const measure=async view=>{
      await start(p,view);
      const busy=!!view.magic;
      if(busy)assert.equal(await pending(p),1);
      await p.evaluate(()=>{
        audit.stop=0;audit.times=[];
        const samples=[];
        audit.sampled=new Promise(resolve=>{
          let last;
          function frame(t){
            if(last!==undefined)samples.push(t-last);
            last=t;
            if(samples.length<92)requestAnimationFrame(frame);else resolve(samples);
          }
          requestAnimationFrame(frame);
        });
      });
      const hits=[];
      for(let i=0;i<5;i++){
        await tap(p,'.rv-action');
        await tap(p,'.rv-stop');
        hits.push(await p.evaluate(()=>!audit.room.sample().busy&&!audit.sent.length));
      }
      const samples=await p.evaluate(()=>audit.sampled);
      const data=await p.evaluate(()=>{
        const canvas=document.querySelector('.magic-strip canvas');
        return {times:audit.times,received:audit.stop,choices:audit.sent.length,
          bytes:canvas?canvas.width*canvas.height*4:0,pending:audit.pending()};
      });
      const p95=a=>Number(a.slice().sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1].toFixed(2));
      assert.equal(data.times.length,5);
      assert(hits.every(Boolean)&&data.received===5&&!data.choices);
      assert(data.bytes<=665600);
      if(busy)assert(data.pending&&data.bytes>4);
      return {...data,frames:samples.length,intervalP95:p95(samples),touchP95:p95(data.times)};
    };
    const empty=await measure(v),busy=await measure(max);
    await p.evaluate(()=>audit.hidden(true));
    const hidden=await pending(p);
    await p.evaluate(()=>{audit.hidden(false);audit.close()});
    const baseline=await heap();
    const counts=await p.evaluate(async data=>{
      const live=[];
      for(let i=0;i<8;i++){
        const copy=structuredClone(data);
        copy.magic.events.forEach((c,j)=>c.id=(1000+i*12+j).toString(16).padStart(16,'0'));
        await audit.start({v:copy,detail:0});
        const before=audit.pending();
        audit.close();
        live.push([before,audit.pending(),document.querySelectorAll('canvas').length]);
      }
      audit.data=null;
      return live;
    },max);
    const retained=await heap()-baseline;
    assert.equal(hidden,0);
    assert(counts.every(([before,after,canvases])=>before===1&&!after&&!canvases));
    assert.deepEqual(errors,[]);
    const within=retained<=2*1024*1024&&[empty,busy].every(m=>m.intervalP95<=31.4&&m.touchP95<=131.6);
    return {width,empty,busy,hidden,retained,counts,within};
  }finally{await p.close()}
}
async function cycle(browser,width){
  const {p,errors}=await prepare(browser,width,true);
  try{
    // Two distinct moments on the same receipt. No early/second impact.
    const bolt=cue(81,'missile','force','cast','source','target',3);
    const burst=cue(82,'burst','fire','hit','source','target');
    await start(p,sample({actor:'hero'},12,[bolt,burst]));
    await tick(p,450);
    const flight=await records(p);
    assert(flight.length&&flight.every(r=>r.id===bolt.id&&!r.reduced));
    await tick(p,550);
    const impact=await records(p);
    assert.equal(impact.filter(r=>r.id===burst.id).length,1);
    await p.evaluate(()=>{audit.magic.skip();audit.hidden(true);audit.hidden(false)});
    await tick(p,2000);
    assert.equal((await records(p)).length,impact.length);
    assert.equal(await pending(p),0);
    const noMotion=sample({actor:'hero'},13,[cue(83,'splash','water','hit','source','target')]);
    await start(p,noMotion,{still:true});
    const still=await records(p);
    assert(still.length&&still.every(r=>r.reduced&&r.age===0));
    await p.evaluate(()=>audit.magic.skip());
    assert.equal((await records(p)).length,still.length);
    await p.evaluate(()=>audit.close());
    const scene=fs.readFileSync(path.join(__dirname,'../examples/magic/scene.js'),'utf8');
    await p.addScriptTag({content:scene});
    const demo=await p.evaluate(packet=>{
      const plate=document.createElement('canvas'),sheet=document.createElement('canvas');
      plate.width=640;plate.height=260;sheet.width=1280;sheet.height=520;
      const pen=plate.getContext('2d'),page=sheet.getContext('2d');
      const cuts=[],edges=[],jobs=new Map();
      const actor=[{x:99,y:68},{x:220,y:74}];
      let at=0,pointer=0,time=0,hold=null,previous;
      const clock=MagicPlayer.timeline({now:()=>time,request:f=>{jobs.set(++pointer,f);return pointer},
        cancel:i=>jobs.delete(i),edge:(track,item,phase,ms)=>edges.push([track,phase,ms]),
        paint(frames){
          const from=actor[at];
          pen.setTransform(2,0,0,2,0,0);
          GalleryScene.paint(pen);GalleryScene.marker(pen,from);
          const magic=frames.find(f=>f.track==='magic');
          const marker=frames.find(f=>f.track==='marker');
          if(marker)GalleryScene.marker(pen,{x:160,y:50+marker.t*10});
          const cue=magic?.item.cue??hold;
          if(cue)MagicDraw.draw(pen,{cue,from,to:from,w:320,h:130,t:magic?.t??1,age:magic?.age??0,
            scale:1,detail:1,reduced:!magic,seed:MagicPlayer.seed(cue.id)});
          previous={at,marker:!!marker,phase:cue?.phase??null,t:magic?.t};
        }});
      function cut(){
        const i=cuts.length;
        page.drawImage(plate,(i%2)*640,Math.floor(i/2)*260);
        cuts.push(previous);
      }
      function jump(ms){
        time+=ms;
        const todo=Array.from(jobs.values());jobs.clear();
        todo.forEach(fn=>fn());
      }
      clock.play('magic',[[{cue:packet.events[0],duration:880}]]);
      clock.play('marker',[[{duration:1250}]]);
      jump(177);cut();
      at=1;clock.cancel('marker');jump(263);cut();
      hold=packet.active[0];clock.skip('magic');cut();
      hold=null;clock.play('snapshot',[]);cut();
      clock.dispose();
      return {cuts,edges,callbacks:jobs.size,png:sheet.toDataURL()};
    },approved);
    assert.deepEqual(demo.cuts.map(x=>[x.at,x.marker,x.phase]),[
      [0,true,'cast'],[1,false,'cast'],[1,false,'hold'],[1,false,null]]);
    assert.equal(demo.cuts[1].t,.5);
    assert.equal(demo.callbacks,0);
    assert.equal(demo.edges.filter(([n,x])=>n==='magic'&&x==='start').length,1);
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,'chat2-cycle.png'),Buffer.from(demo.png.split(',')[1],'base64'));
    return {width,gallery:hash(scene),flight:bolt.kind,impact:burst.kind,impacts:1,afterSkip:0,
      still:still[0].reduced,cuts:demo.cuts,edges:demo.edges,callbacks:demo.callbacks};
  }finally{await p.close()}
}
async function main(){
  const scope=process.argv[2];
  assert(['phone','profile','cycle'].includes(scope));
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--disable-gpu','--disk-cache-size=1']});
  const receipts={version:browser.version(),assembly:hash(assembly),inputs:pins(),profiles:[]};
  try{
    for(const width of process.argv[3]?[Number(process.argv[3])]:scope==='cycle'?[320]:[320,390]){
      const measure={phone,profile,cycle}[scope];
      const result=await measure(browser,width);
      receipts.profiles.push(result);
      fs.writeFileSync(path.join(out,'chat2-'+scope+'-'+width+'.json'),
        JSON.stringify({...receipts,profiles:[result]},null,2)+'\n');
      console.log((result.within===false?'OVER LIMIT ':'PASS ')+scope+' '+width);
      if(result.within===false)process.exitCode=1;
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
