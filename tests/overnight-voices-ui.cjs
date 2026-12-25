'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {ready,play}=require('./overnight-voices.cjs');
async function test(){
  const dir=fs.mkdtempSync('/tmp/andnd-audio-ui-'),file=path.join(dir,'index.html');
  fs.writeFileSync(file,'<!doctype html><p id="line"></p><div id="settings"></div>');
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/tmp/chromium',args:['--mute-audio','--no-sandbox']});
  try{
    const page=await browser.newPage({offline:true,viewport:{width:320,height:568}});
    const errors=[];page.on('pageerror',err=>errors.push(err.message));
    await page.goto(pathToFileURL(file).href);
    for(const name of ['scene-score','scene-sound','speech-player'])
      await page.addScriptTag({path:path.join(__dirname,'../game/'+name+'.js')});
    await page.evaluate(({play,views})=>{
      window.trace=[];
      const duck=SceneSound.duck;
      SceneSound.duck=x=>{trace.push(x);duck(x)};
      settings.innerHTML=SceneSound.panel();
      window.say=(i,transform=()=>{},current=()=>true)=>{
        const view=structuredClone(views[i]);transform(view);
        SceneSound.commit(play,view,true);
        line.textContent=view.speech.cue.slot==='last'?view.journal.at(-1):view.text;
        return SceneSpeech.reveal(play,view,line,current);
      };
      SceneSound.commit(play,{revision:0,actor:'hero'},false);
    },{play,views:[0,1,2,3,0,2,3,1,2,3,1].map((i,n)=>ready(i,n+1))});
    const master=page.locator('[data-mix=sound]');
    assert.equal(await page.evaluate(()=>say(0)),false);
    await master.click();
    await page.waitForFunction(()=>SceneSound.context?.state==='running',null,{timeout:3000});
    assert.equal(await page.evaluate(()=>say(0)),false);
    assert.equal(await page.evaluate(()=>say(1)),true);
    await page.waitForFunction(()=>trace.length===2,null,{timeout:4000});
    assert.deepEqual(await page.evaluate(()=>trace),[true,false]);
    assert.equal(await page.evaluate(()=>say(1)),false);
    assert.equal(await page.evaluate(()=>say(2)),true);
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>say(3)),true);
    await master.click();
    assert.deepEqual(await page.evaluate(()=>trace),[true,false,true,false,true,false]);
    await master.click();
    await page.waitForFunction(()=>SceneSound.context?.state==='running',null,{timeout:3000});
    assert.equal(await page.evaluate(()=>{const result=say(4);SceneSpeech.stop();return result}),false);
    assert.equal(await page.evaluate(()=>say(5,v=>v.journal[0]+=' changed')),false);
    assert.equal(await page.evaluate(()=>say(6,v=>v.speech.bytes=v.speech.bytes.replace(/^./,'X'))),false);
    assert.equal(await page.evaluate(()=>say(7,()=>{},()=>false)),false);
    assert.equal(await page.evaluate(()=>say(8,v=>v.speech.cue.actor='ally')),false);
    assert.equal(await page.evaluate(()=>say(9)),true);
    await page.evaluate(()=>dispatchEvent(new Event('blur')));
    assert.equal(await page.evaluate(()=>say(10)),false);
    assert.deepEqual(await page.evaluate(()=>trace),[true,false,true,false,true,false,true,false]);
    assert.equal(await page.evaluate(()=>line.textContent),ready(1).journal.at(-1));
    assert.deepEqual(errors,[]);
    console.log('Offline Web Audio, both roles, end, replacement, mute, blur, cancellation, duplicate and stale refusals passed');
  }finally{await browser.close();fs.unlinkSync(file);fs.rmdirSync(dir)}
}
test().catch(e=>{console.error(e);process.exitCode=1});
