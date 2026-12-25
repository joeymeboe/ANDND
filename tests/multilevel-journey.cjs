'use strict';
// MULTILEVEL_WALK=1 node tests/local-first-journey.cjs
// Only aggregate measurements leave this disposable profile.
const assert=require('node:assert/strict');
const travel=require('../game/room-travel.js');

function seed({journal,engine,dm,campaign,width}){
 const play='c'.repeat(32),K=campaign('game-runtime').Characters.house43.creator;
 const mystic=K.adjust({...K.adjust({...K.defaults('mystic'),origin:'Elf'}),
   picks:{'mystic-order':['faceless'],'mystic-disciplines':['exp-soul-reaper']}});
 const draft=K.party(mystic,{...mystic,name:'Testa'});
 const input=(n,q)=>({play,width,operation:n.toString(16).padStart(32,'0'),...q});
 let cp=engine.entry(null,input(0,{op:'new',draft,seed:3})).next;
 journal.create(play,cp.snapshot);
 const rooms=campaign('dm-house-sources43').sources().rules.rooms,cur=()=>engine.inspect(cp);
 function choose(match){
   const {view,stamp}=cur(),choice=view.actions.find(match)?.id;
   assert(choice,'Missing fixture choice');
   const q=input(cp.revision+1,{op:'choose',choice,stamp,routine:0});
   cp=engine.entry(cp,q).next;
   journal.commit(play,cp.revision-1,q.operation,cp.snapshot);
 }
 function go(name){
   const id=dm.scene(cur().state).actions.find(a=>a.verb==='go'&&rooms[a.destination].name===name)?.id;
   choose(a=>a.id===id);choose(a=>a.verb==='confirm');
 }
 choose(a=>a.verb==='follow');
 const places=['Portico','Foyer','Main hall','Upper hall'];
 for(const name of [...places,'Third-floor landing'])go(name);
 for(let i=0;i<80&&cur().state.play.fight;i++){
   const {actions}=cur().view;
   const a=actions.find(a=>/^Soul Harvest.*2 psi/.test(a.label))||
     actions.find(a=>a.verb==='confirm')||actions.find(a=>/^Attack · (?!Unarmed)/.test(a.label))||
     actions.find(a=>/^Attack|^Acid Splash|^End Turn/.test(a.label));
   assert(a,'Fixture combat needs an available action');
   choose(b=>a.id===b.id);
 }
 assert(!cur().state.play.fight);
 for(const name of places.reverse())go(name);
 assert(cur().view.place==='Portico');
 return {play,stamp:cur().stamp,revision:cp.revision,prefs:cp.prefs};
}

function observe(){
 const board=document.querySelector('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
 const first=fixture.view.frame,home=first.walk.key;
 const point=f=>f.orbit.points[f.actors[0]].map((n,i)=>n+(f.floor.offset[i]||0));
 const same=(a,b)=>a?.length===b?.length&&a.every((n,i)=>n===b[i]);
 const homeCell=point(first).slice(0,2).map(Math.floor),lens=roomJourney.lens();
 const mounted=()=>board.isConnected&&board===document.querySelector('#session-room .rv-room:not([hidden]):not([inert]) .rv-board');
 const stop=()=>!!document.querySelector('.rv-stop:not([hidden]):enabled');
 const state={draws:[],frames:[],plays:[],reaches:[],limits:[],strokes:[]};
 let recording=false,route,from,rev,tapTime;
 // Observe the completed preview stroke, including off-screen vertices.
 const ctx=CanvasRenderingContext2D.prototype;
 let line=[];
 for(const name of ['beginPath','moveTo','lineTo','stroke']){
   const fn=ctx[name];
   ctx[name]=function(...args){
     if(recording&&this.canvas===board){
       if(name==='beginPath')line=[];
       else if(name!=='stroke')line.push(args.slice(0,2));
       else if(this.strokeStyle==='#a9f6dc'&&!state.strokes.length)
         state.strokes.push({line,draw:state.draws.length-1});
     }
     return fn.apply(this,args);
   };
 }
 function frame(t){
   if(!recording)return;
   state.frames.push({t,stop:stop(),mounted:mounted()});
   requestAnimationFrame(frame);
 }
 window.journeyTrace={
   arm(back){
     if(!mounted()||fixture.view.rulePreferences?.values.fastRun)throw Error('Expected mounted board at 1x');
     for(const a of Object.values(state))a.length=0;
     const v=fixture.view,f=v.frame,F=f.floor;
     const choices=F.waypoints.flatMap(t=>{
       const level=F.levels.find(l=>!l.preview&&l.key===t.deck);
       if(!level||level.offset[2]!== (back?-5:5)||back&&t.room!==home)return [];
       const last=t.path.at(-1),prior=t.path.at(-2);
       if(!prior||last[2]!==prior[2])return [];
       const [x,y]=roomJourney.project([last[0]+.5,last[1]+.5,last[2]*2.6]).map(Math.round);
       return document.elementFromPoint(x,y)===board?[{t,x,y,home:back&&same(t.cell,homeCell)}]:[];
     }).sort((a,b)=>b.home-a.home||a.y-b.y);
     if(!choices.length)throw Error('No visible remote destination beyond both flights');
     const {t,x,y}=choices[0];
     route=t;from=F.world;rev=v.revision;
     tapTime=undefined;
     board.addEventListener('pointerup',()=>{tapTime=performance.now()},{capture:true,once:true});
     recording=true;
     requestAnimationFrame(frame);
     return {x,y,origin:point(f),path:t.path.map(([x,y,z])=>[x+.5,y+.5,z]),joins:F.joins,from};
   },
   sent(m){
     if(!recording)return;
     if(m.op==='play'){
       const {op,target,choice}=m.command;
       state.plays.push({op,t:performance.now(),correct:choice===route.via&&target?.deck===route.deck&&
         target.room===route.room&&same(target.cell,route.cell)});
     }
     if(m.op==='reach')state.reaches.push({n:m.count,end:m.end});
   },
   received(m){
     if(recording&&Number.isInteger(m.limit))state.limits.push(m.limit);
   },
   blit({board:b,p,t,phase,stride},cam,drawn){
     if(!recording)return;
     const v=fixture.view,offset=v.revision===rev?from:v.frame?.floor?.world;
     if(!offset)throw Error('Missing rendered registration');
     const absolute=p.map((x,i)=>offset[i]+(i===2?x/2.6:x));
     const buddy=drawn.find(q=>q!==p)?.map((x,i)=>offset[i]+(i===2?x/2.6:x));
     const {target,right,up,scale}=cam;
     state.draws.push({t,raf:document.timeline.currentTime,absolute,phase,stride,buddy,
       mounted:b===board&&mounted(),target,right,up,scale,w:b.width,h:b.height});
   },
   done(){
     if(tapTime&&performance.now()-tapTime>1500&&!state.plays.length)
       throw Error('Board tap did not start the selected walk');
     return fixture.fault||fixture.forbidden||CampaignApp.screen==='sessionRetry'||
       fixture.view.revision!==rev&&!stop()&&(roomJourney.centered()||fixture.view.encounter||fixture.view.pending);
   },
   finish(back){
     recording=false;
     const v=fixture.view,f=v.frame;
     if(!mounted()||v.encounter||v.pending||v.place!==(back?'Portico':'Third-floor landing')||
        f?.walk?.key!==route.room||f.floor.key!==route.deck||!same(point(f).slice(0,2).map(Math.floor),route.cell))
       throw Error('Wrong final room, level, or square');
     const rows=v.trail??[];
     return {...state,held:fixture.held,decisions:v.revision-rev,
       lineage:rows.length===v.revision-rev-1&&rows.every((r,i)=>r.revision===rev+i+1),
       orientation:lens.slice(1,3),scale:lens[0]};
   }
 };
}

const dist=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]));
const rounded=x=>Math.round(x*100)/100;
function analyze({path,origin,from,joins},s){
 const line=travel.timeline(origin,path,joins);
 assert.equal(path.filter((p,i)=>p[2]!== (i?path[i-1]:origin)[2]).length,2,'Expected two flights');
 assert(s.lineage&&s.decisions>=path.length&&s.plays.length===1&&s.plays[0].op==='walk'&&s.plays[0].correct,
   'Expected one uninterrupted walk to the tapped endpoint');
 assert(!s.limits.length&&s.reaches.at(-1)?.end&&s.reaches.at(-1).n===path.length);
 assert(s.frames.some(r=>r.stop)&&s.frames.every(r=>r.mounted)&&s.draws.every(r=>r.mounted));
 const first=s.strokes[0],camera=s.draws[first?.draw];
 assert(camera&&first.line.length===line.points.length,'Incomplete preview stroke');
 for(let i=1;i<line.points.length;i++){
   const [x,y,z]=line.points[i],p=[x,y,z*2.6];
   const dot=v=>v.reduce((sum,n,j)=>sum+(p[j]-camera.target[j])*n,0);
   const projected=[camera.w*(1+dot(camera.right)*camera.scale[0])/2,
     camera.h*(1-dot(camera.up)*camera.scale[1])/2];
   assert(dist(projected,first.line[i])<.05,'Preview did not follow the complete route');
 }
 const moving=s.draws.filter(d=>d.stride);
 assert(moving.length>2,'No motion trace');
 const start=moving[0].raf-355*moving[0].phase/(2*Math.PI);
 const samples=s.draws.slice(s.draws.indexOf(moving[0]));
 let maxError=0,jumps=0,stalls=0,maxBlit=0,maxRaf=0,late=0,previous,followerJumps=0;
 for(const r of samples){
   assert(!r.stride||r.buddy,'Missing follower during walk');
   const elapsed=r.raf-start,d=Math.min(elapsed/355,line.total);
   const expected=travel.along(line,d,true,0,false).position.map((x,i)=>x+from[i]);
   maxError=Math.max(maxError,dist(expected,r.absolute));
   assert(dist(r.right,s.orientation[0])<1e-5&&dist(r.up,s.orientation[1])<1e-5&&
     dist(r.scale.slice(0,2),s.scale.slice(0,2))<1e-5,'Camera orientation or zoom changed');
   if(previous){
     const gap=r.raf-previous.raf,blit=r.t-previous.t,moved=dist(r.absolute,previous.absolute);
     if(gap>100)late++;
     if(moved>gap/355+.02)jumps++;
     if(previous.buddy&&r.buddy&&dist(previous.buddy,r.buddy)>3*gap/355+.05)followerJumps++;
     if(gap>0&&moved<.0001&&d<line.total)stalls++;
     maxBlit=Math.max(maxBlit,blit);maxRaf=Math.max(maxRaf,gap);
   }
   previous=r;
 }
 const result={landings:path.length,drawVertices:line.points.length,decisions:s.decisions,
   expectedMs:rounded(line.total*355),frames:s.frames.length,blits:samples.length,
   firstDrawMs:rounded(moving[0].t-s.plays[0].t),maxRafMs:rounded(maxRaf),maxBlitMs:rounded(maxBlit),
   gapsOver100ms:late,jumps,followerJumps,stalls,maxError:rounded(maxError)};
 assert(maxError<.002&&!jumps&&!followerJumps&&!stalls&&!late,'Motion discontinuity '+JSON.stringify(result));
 assert(dist(samples.at(-1).absolute,path.at(-1).map((x,i)=>x+from[i]))<.001,'Incorrect final rendered position');
 return result;
}

async function run(page){
 await page.tap('[data-oh=menu]');
 await page.locator('.oh-panel .rv-levels').first().tap();
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 await page.evaluate(observe);
 async function tap(back){
   const target=await page.evaluate(back=>journeyTrace.arm(back),back);
   await page.touchscreen.tap(target.x,target.y);
   await page.waitForFunction(()=>journeyTrace.done(),null,{timeout:60000});
   const trace=await page.evaluate(back=>journeyTrace.finish(back),back);
   if(back)assert.equal(trace.held,'batch','Sync reply must remain held during return');
   return analyze(target,trace);
 }
 const out=await tap(false);
 await page.waitForFunction(()=>fixture.held==='batch'||fixture.fault||fixture.forbidden);
 assert.equal(await page.evaluate(()=>fixture.held),'batch');
 const back=await tap(true);
 await page.evaluate(()=>fixture.release());
 return {out,back,rate:1,heldBatch:true};
}
module.exports={seed,run};
