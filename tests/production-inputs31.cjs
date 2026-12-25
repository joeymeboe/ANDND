// Public movement and combat fixtures. Activate the real controls, without
// sending commands to the rules engine in place of a gesture.
'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const a=require('node:assert/strict'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const file=path.resolve(process.argv[2]||'ANDND-Play.html'),dir=process.argv[3];
const sha=b=>createHash('sha256').update(b).digest('hex'),digest=sha(fs.readFileSync(file));
const save=(name,data)=>{if(dir)fs.writeFileSync(path.join(dir,name),data)};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
   args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
   const p=await browser.newPage({isMobile:true,hasTouch:true,offline:true,reducedMotion:'reduce',
     deviceScaleFactor:1,viewport:{width:390,height:844}});
   const err=[];
   p.on('pageerror',e=>err.push(e.message));
   p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))err.push(r.url())});
   p.setDefaultTimeout(4800);
   await p.goto(pathToFileURL(file).href);
   console.log('Offline 390x844 DPR 1 Chromium '+browser.version()+' · muted · reduced motion · HTML '+digest);
   await p.evaluate(()=>{
     const host=document.createElement('div'),root=document.getElementById('areaRoot');
     root.hidden=false;root.replaceChildren(host);
     host.style.cssText='position:fixed;inset:0;z-index:99';
     window.setup31=name=>{
       const map=structuredClone(SquareDemo);
       const combat=name==='turn';
       if(name==='locked'){
         map.floors[0].links[0].locked=true;
         map.floors[0].links[1].hidden=true;
       }
       if(name==='hidden'){
         map.floors[0].links[0].hidden=true;map.floors[0].rows[2]='######';
       }
       const state=combat?Square.create(map,10804,'fighter',Characters.defaults('fighter')):Square.create(map,1,'wizard');
       window.saves31=[structuredClone(state)];
       SquareUI.mount(host,{map,state,save(s){saves31.push(structuredClone(s));return true},close(){}});
     };
   });
   const start=id=>p.evaluate(id=>setup31(id),id),loc=s=>p.locator('.sq-root '+s);
   const sq=id=>loc('[data-sq="'+id+'"]'),tac=id=>loc('[data-tac="'+id+'"]');
   const tile=(x,y)=>loc('.sq-cell[data-q="'+x+'"][data-r="'+y+'"]');
   const key=s=>p.keyboard.press(s),trace=()=>p.evaluate(()=>saves31);
   const state=()=>p.evaluate(()=>SquareUI.current.state);
   const focused=node=>node.evaluate(e=>e===document.activeElement);
   async function enter(node){
     await node.focus();a(await focused(node));await key('Enter');
   }
   const methods=['focus','model','label'],ax={};
   const receipt=(action,m,steps,detail)=>{
     console.log(action+' '+m+' · '+detail+' · '+(steps.length-1)+' writes · full trace '+sha(JSON.stringify(steps)));
   };
   async function touchBody(kind){
     const [x,y]=await p.evaluate(k=>{
       const {state:s,surface:sf}=SquareUI.current;
       const door=k==='door',v=door?sf.targets.find(t=>t.id==='enter'):sf.xy(s.battle.units.guardian);
       const pt=sf.cam.xy(v,door?v.height/2:.52),b=document.querySelector('.sq-board canvas').getBoundingClientRect();
       return [b.x+pt.x,b.y+pt.y];
     },kind);
     await p.touchscreen.tap(x,y);
   }
   async function door(m){
     if(m==='focus')await enter(loc('.b3-opening').first());
     else if(m==='label')await sq('go-enter').tap();
     else await touchBody('door');
   }
   async function compare(task,run){
     let baseline;
     for(const m of methods){
       const detail=await run(m),steps=await trace();
       a.deepEqual(await state(),steps.at(-1));
       if(baseline)a.deepEqual({detail,steps},baseline,task+' '+m);else baseline={detail,steps};
       receipt(task,m,steps,detail);
     }
   }
   await compare('LOCKED',async m=>{
     await start('locked');
     a.equal(await loc('.b3-opening').count(),1);
     a.equal(await sq('go-ascend').count(),0);
     const label=await loc('.b3-opening').getAttribute('aria-label');
     a.match(label,/Locked/);a.equal(label,await sq('go-enter').getAttribute('aria-label'));
     await door(m);const msg=await loc('.sq-notice').innerText();
     a.match(msg,/locked/i);a.equal((await trace()).length,1);
     if(m==='focus')ax.locked=await loc('.sq-tools').locator('..').ariaSnapshot();
     return label+' · '+msg;
   });
   await start('hidden');ax.hidden=await loc('.sq-tools').locator('..').ariaSnapshot();
   a(!/wolf|watch room/i.test(ax.hidden));a.equal(await loc('[data-unit=guardian]').count(),0);
   a.equal(await sq('go-enter').count(),0);
   console.log('HIDDEN occluded actor and hidden door absent from accessible tree and control set');
   await compare('STOP',async m=>{
     await start('open');await door(m);
     const walk=(await trace())[1]?.walk;a(walk?.path.length);
     if(m==='focus'){a(await focused(sq('stop')));await key('Enter');a(await focused(loc('.sq-cell[tabindex="0"]')))}
     else await sq('stop').tap();
     await p.waitForTimeout(Math.max(560,190*walk.path.length)+65);
     const saves=await trace();a.equal(saves.length,3);
     a.equal(saves[2].floor,saves[0].floor);a(!saves[2].walk);
     a.equal(saves[0].selected,saves[2].selected);
     a.deepEqual(saves[2].actors,saves[0].actors);
     return walk.path.map(o=>o.q+','+o.r).join(' → ')+' · stopped · no crossing';
   });
   await compare('TURN',async m=>{
     await start('turn');
     const keyboard=m==='focus',activate=keyboard?enter:n=>n.tap();
     await activate(sq('engage'));
     const next=tile(3,2);a.match(await next.getAttribute('aria-label'),/Reachable.*15 ft to move/);
     if(keyboard){
       ax.before=await loc('.t-layout').ariaSnapshot();
       const cursor=loc('.sq-cell[tabindex="0"]');await cursor.focus();
       for(const arrow of ['Up','Up','Up','Right'])await key('Arrow'+arrow);
       a(await focused(next));await key('Enter');
     }else await next.tap();
     async function confirm(){
       if(keyboard){a(await focused(tac('cancel')));await key('Tab');a(await focused(tac('confirm')));await key('Enter')}
       else await tac('confirm').tap();
     }
     a.equal(await tac('confirm').innerText(),'Move 15 ft');
     const route=await loc('.sq-cell[aria-label*="On route"]').evaluateAll(nodes=>nodes.map(e=>[+e.dataset.q,+e.dataset.r]));
     a.deepEqual(route,[[3,2],[2,3],[2,4]]);
     await confirm();
     const moved=(await state()).battle.units.hero;
     a.deepEqual([moved.q,moved.r,moved.move,moved.action],[3,2,15,true]);
     await activate(tac('strike'));
     const enemy=loc('.sq-cell[data-unit="guardian"]');
     if(keyboard){
       a(await focused(tile(3,2)));await key('ArrowUp');a(await focused(enemy));await key('Enter');
     }else if(m==='model')await touchBody('guardian');
     else{
       const name=loc('.t-board text').filter({hasText:/^Wolf$/}),b=await name.boundingBox();
       await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
     }
     const aimed=(await state()).battle;
     a.equal(aimed.aim?.target,'guardian');a.equal(aimed.units.hero.action,true);
     const prompt=await loc('.t-prompt').innerText();
     if(keyboard)ax.target=await loc('.t-layout').ariaSnapshot();
     await confirm();
     const hit=(await state()).battle;a.equal(hit.units.hero.action,false);
     a(hit.units.guardian.hp<aimed.units.guardian.hp);a.equal(hit.units.hero.move,15);
     await activate(tac('end'));
     const end=(await trace()).at(-1).battle;a.equal(end.active,'guardian');
     await p.waitForFunction(()=>{const b=SquareUI.current.state.battle;return b.pending||b.active!=='guardian'});
     const nextTurn=(await state()).battle;
     if(keyboard)ax.next=await loc('.t-layout').ariaSnapshot();
     return 'hero · route '+JSON.stringify(route.reverse())+' · 15 ft spent · '+prompt.replaceAll('\n',' ')+
       ' · action spent · hit '+(aimed.units.guardian.hp-hit.units.guardian.hp)+' · enemy → '+(nextTurn.pending?.kind||nextTurn.active);
   });
   save('inputs31.json',JSON.stringify({digest,ax},null,2)+'\n');
   a.deepEqual(err,[]);a.equal(sha(fs.readFileSync(file)),digest);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
