'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--mute-audio','--disable-background-networking']});
 try{
   const p=await b.newPage({offline:true});
   await p.setContent('<main></main>');
   await p.addScriptTag({path:'game/scene-score.js'});
   await p.addScriptTag({path:'game/scene-sound.js'});
   await p.evaluate(()=>{
     document.querySelector('main').innerHTML=SceneSound.panel();
     SceneSound.commit('example',{actor:'hero',revision:1,place:'Hall'},false);
   });
   await p.locator('[data-mix="sound"]').click();
   await p.waitForFunction(()=>SceneSound.context?.state==='running');
   const result=await p.evaluate(async()=>{
     const c=SceneSound.context,start=c.currentTime;
     let stops=0;
     const suspend=c.suspend.bind(c);
     c.suspend=()=>{stops++;return suspend()};
     for(const [actor,revision] of [['ally',2],['hero',3]])SceneSound.commit('example',{actor,revision,place:'Hall'},true);
     await new Promise(r=>setTimeout(r,180));
     return [stops,c===SceneSound.context,c.state,c.currentTime>start,SceneSound.speechEnabled];
   });
   assert.deepEqual(result,[0,true,'running',true,true]);
   console.log('PASS two rapid actor changes, one running context, advancing clock, speech available');
 }finally{await b.close()}
})();
