'use strict';
// Invoked only by production-room39.py. Authenticated comparisons travel
// on two inherited private pipes. Chromium sees only the anonymous frame.
const a=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const {fixtures}=require('./world-crossing38.cjs');
const {mount}=require('../campaign/room-touch31.cjs');
const {open,show}=require('../campaign/room-host39.cjs');
const stats={images:0,manual:0,taps:0,labels:0,stopped:0,stale:0,guarded:0,named:0};
let phase=0;

function compareRuntime(){
  // The prior comparison independently replays the 0.37 scripts. Check
  // exactly those dependencies in the succeeding signed game as well.
  const html=require('./pinned-android-html.cjs');
  const parts=v=>{
    const content=html(v);
    return content.slice(content.indexOf('// D&D 5e (2014) spell choices')).split('\n;\n');
  };
  const [from,to]=['0.37','0.38'].map(parts);
  const scripts=['D&D 5e (2014) spell choices','Spell slots, preparation','2014 checks on a host',
    'Reviewed data, never code','The 2014 Bell Lane subset','Bell Lane combat uses the same flat',
    '2014 encounter transitions','Validated, measured square','The same five-foot cells',
    'One bounded document contract','Local dialogue gets only','Local speech, version 1',
    'The sole writer for story commands','Stage 6 candidate. The host owns','Synchronous dual-generation vault',
    'Shared phone and desktop contract'];
  for(const prefix of scripts){
    const start=p=>p.startsWith('// '+prefix);
    a.equal(from.filter(start).length,1);a.deepEqual(to.filter(start),from.filter(start));
  }
}

function channel(){
  const [r,w]=process.argv.slice(2).map(Number);
  for(const fd of [r,w])a(fd>=3&&fs.fstatSync(fd).isFIFO());
  return (op,data=null)=>{
    const body=JSON.stringify([op,data])+'\n';
    a(body.length<2048&&!body.includes('canary_'));
    a.equal(fs.writeSync(w,body),body.length);
    const buffer=Buffer.alloc(2048);
    let n=0;
    do{
      a(n<buffer.length);const read=fs.readSync(r,buffer,n,buffer.length-n);
      a(read>0);n+=read;
    }while(buffer[n-1]!==10);
    return JSON.parse(buffer.toString('utf8',0,n));
  };
}

async function setup(browser,width,errors){
  const page=await browser.newPage({viewport:{width,height:width===320?568:844},
    offline:true,isMobile:true,hasTouch:true,serviceWorkers:'block'});
  page.on('pageerror',()=>errors.push('script'));
  page.on('request',r=>{if(!r.url().startsWith('data:'))errors.push('network')});
  page.setDefaultTimeout(5000);
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><body style="margin:0"><main></main>');
  await page.addScriptTag({content:mount.toString()+'\n'+show.toString()});
  await page.evaluate(()=>{
    const frames=new Map();let count=0;
    window.requestAnimationFrame=cb=>{frames.set(++count,cb);return count};
    window.cancelAnimationFrame=i=>frames.delete(i);
    window.flush=()=>{
      for(let i=0;frames.size;i++){
        if(i>60)throw new Error('Blocked frame');
        const batch=[...frames.values()];frames.clear();batch.forEach(fn=>fn(10*i));
      }
    };
  });
  return page;
}

// Real DOM gestures. Use one promise per draw, with no global selector,
// ticket, reader handle or host binding made available to the document.
async function attempt(host,page,id,mode){
  let displayed=false,settled=false;
  let failure;
  const ok=await host.present(async(frame,signal)=>{
    displayed=true;stats.images++;
    const target=frame.portals[id];
    a(target.available);
    const response=page.evaluate(frame=>{
      const root=document.querySelector('main');
      window.aborter=new AbortController();
      return show(root,frame,mount,aborter.signal);
    },frame);
    const abort=()=>{page.evaluate(()=>aborter.abort()).catch(()=>{})};
    signal.addEventListener('abort',abort,{once:true});
    try{
      const canvas=page.locator('canvas');
      await canvas.waitFor();
      const rect=await canvas.boundingBox();
      const tap=async p=>{
        const [x,y]=frame.views[0].points[p];
        await page.touchscreen.tap(rect.x+rect.width*x/frame.width,rect.y+rect.height*y/frame.height);
      };
      if(mode==='manual'&&target.at!==null){
        await tap(target.at);
        await page.evaluate(()=>flush());
        a.equal(await canvas.count(),1);
        stats.manual++;
      }
      if(mode==='label'){
        await page.getByRole('button',{name:'Passage '+(id+1),exact:true}).tap();
        stats.labels++;
      }else{
        await tap(target.point);
        if(mode==='tap'||mode==='manual')stats.taps++;
      }
      const stop=page.getByRole('button',{name:'Stop',exact:true});
      a(await stop.isVisible());
      if(mode==='stop')await stop.tap();
      if(mode==='rotate'){
        await page.mouse.move(rect.x+20,rect.y+20);await page.mouse.down();
        await page.mouse.move(rect.x+90,rect.y+20);await page.mouse.up();
      }
      if(mode==='replace')await page.evaluate(()=>document.querySelector('main').replaceChildren(document.createTextNode('replacement')));
      if(mode==='interrupt')host.discard();
      if(mode==='pointercancel')await canvas.dispatchEvent('pointercancel');
      if(['blur','pagehide','resize'].includes(mode))await page.evaluate(name=>window.dispatchEvent(new Event(name)),mode);
      await page.evaluate(()=>flush());
      const result=await response;
      a.equal(await canvas.count(),0);
      if(mode==='replace')a.equal(await page.locator('main').textContent(),'replacement');
      a.equal(result,['manual','tap','label'].includes(mode)?id:null);
      settled=true;
      return result;
    }catch(error){failure=error;return null}
    finally{signal.removeEventListener('abort',abort)}
  });
  a(displayed);
  for(let n=0;mode==='interrupt'&&!settled&&!failure&&n<100;n++)
    await new Promise(resolve=>setTimeout(resolve,10));
  if(failure)throw failure;
  a(settled);
  return ok;
}

async function run(){
  compareRuntime();
  const request=channel(),rows=fixtures(),errors=[];
  const browser=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',
    args:['--disable-gpu','--disk-cache-size=1']});
  try{
    const pages=await Promise.all([320,390].map(width=>setup(browser,width,errors)));
    a.throws(()=>open('player',()=>{},()=>{}),/Room review unavailable/);
    for(const trial of [0,1,2])for(const order of [0,1]){
      const end=trial===0?41:[8,12][order];
      let writes=0,revision=0;
      const page=pages[order];
      const latest=()=>{
        const scope=request('read');
        a.equal(scope.order,order);
        const row=rows[order*41+scope.checkpoint.cursor];
        return {scope,sample:{...row.sample,viewRevision:revision},named:row.named};
      };
      const host=open('editor',latest,packet=>{
        const ok=request('publish',packet);
        if(ok)writes++;
        return ok;
      });
      await page.emulateMedia({reducedMotion:trial===2?'reduce':'no-preference'});
      let interrupted=false;
      for(let n=0;n<end;n++){
        phase=trial*100+order*41+n;
        const row=rows[order*41+n],id=row.frame.portal;
        const before=request('read');
        a.equal(before.checkpoint.cursor,n);
        if(trial===0&&!interrupted){
          // A traversal remains provisional until the last animation callback.
          for(const mode of ['stop','rotate','replace','pointercancel','pagehide','blur','resize','interrupt']){
            a.equal(await attempt(host,page,id,mode),false);
            a.equal(writes,0);a.deepEqual(request('read'),before);stats.stopped++;
          }
          let stale;
          const old=host.present(()=>new Promise(resolve=>{stale=resolve}));
          for(let n=0;!stale&&n<500;n++)await new Promise(resolve=>setTimeout(resolve,10));
          a(stale);
          const superseding=host.present(()=>{revision++;return id});
          stale(id);
          a.equal(await old,false);a.equal(await superseding,false);
          a.equal(await host.present(()=>{throw new Error('Detached surface')}),false);
          a.equal(await host.present(()=>({id})),false);
          a.equal(writes,0);stats.stale+=4;
          interrupted=true;
        }
        const mode=trial===2?'label':trial===1?'manual':n%2===0?'tap':'label';
        a.equal(await attempt(host,page,id,mode),true);a.equal(writes,n+1);
        if(row.named)stats.named++;
        if(row.gate)stats.guarded++;
      }
      host.discard();
      a.equal(request('finish'),true);
    }
    a.deepEqual(errors,[]);
    a.equal(stats.taps+stats.labels,122);a.equal(stats.guarded,4);
    a.equal(stats.named,14);a.equal(stats.stopped,16);
    a.equal(request('stats',stats),true);
  }finally{await browser.close()}
}
run().catch(e=>{
  const lines=String(e.stack).match(/(?:production-room39|room-host39)\.cjs:\d+/g)||[];
  console.error('HOLD room surface',phase,e.name,lines.slice(0,5).join(' '));
  process.exitCode=1;
});
