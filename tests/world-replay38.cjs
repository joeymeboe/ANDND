// Isolated W6 comparison. Patch temporary copies of two signed modules only.
// Never open a player save or change the shared runtime or its save schema.
'use strict';
const a=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto'),{chromium}=require('playwright');
const hash=x=>createHash('sha256').update(x).digest('hex');
const signed=require('./pinned-android-html.cjs')('0.38');
const sample=require('../evidence/production/29/trace38.json');
const patch=path.resolve(__dirname,'../evidence/production/29/replay38.patch');

function prepare(dir){
 const pieces=signed.split('\n;\n');
 a.equal(hash(signed),sample.game);
 a.equal(hash(fs.readFileSync(patch)),'3a9909bcb20752dba12d8782097e3b7bd977c4a482929ea948cbdc548fdfc115');
 const files=[[37,'area-play.js'],[40,'area-store.js']];
 for(const [i,name] of files)fs.writeFileSync(path.join(dir,name),pieces[i],{flag:'wx'});
 execFileSync('patch',['--batch','--forward','--fuzz=0','-p2','-i',patch],{cwd:dir,timeout:5000});
 for(const [i,name] of files){
   const next=fs.readFileSync(path.join(dir,name),'utf8');
   console.log(name,hash(pieces[i]),'to',hash(next));pieces[i]=next;
 }
 return pieces.join('\n;\n');
}

async function profile(browser,dir,html,prior){
 const file=path.join(dir,'test.html');
 fs.writeFileSync(file,html);
 const p=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:320,height:568}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.name));
 p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push('network')});
 await p.goto(pathToFileURL(file).href);await p.waitForSelector('#beginQuest');
 const result=await p.evaluate(async input=>{
   const P=AreaPlay,V=AreaStore,a=Area.read(FerryData),check=x=>{if(!x)throw Error('Wrong restoration')};
   const sig=x=>Area.hash(Area.canonical(x)),gen=()=>P.create(a,{seed:1832,play:'a3'.repeat(12),rng:2});
   let raw=input;
   if(!raw){
     let s=gen();
     for(let i=0;i<5999;i++)s=P.step(a,s,P.request(a,s,i===5998?{verb:'consult',text:'I climb'}:{verb:'switch'}));
     raw=await V.backup({area:a,play:s,board:null,draft:''});
   }
   const initial=performance.now();
   const storage=['',''],d={read:i=>storage[i],write(i,prior,body){
     if(prior.some((b,j)=>b!==storage[j]))return false;
     storage[i]=body;return true;
   }};
   const v=V.open(d),slot=await V.restore(raw,undefined,[a]),elapsed=performance.now()-initial;
   v.commit(V.add(v.data,slot));
   const reopened=V.open(d),restoreMs=performance.now()-initial;
   const before=sig(reopened.current.play),cmd=P.request(a,reopened.current.play,{verb:'confirm'});
   reopened.send(cmd);
   const last=reopened.current.play,after=sig(last),once=storage.slice();
   reopened.send(cmd);
   check(storage.every((b,i)=>once[i]===b)&&sig(reopened.current.play)===after);
   const proof=sig(storage);
   let refused=0;
   const reject=f=>{try{f()}catch{refused++;return}throw Error('Unexpected acceptance')};
   let small=gen();
   for(const id of ['one','two','three','four']){
     const prev=small,request=P.request(a,prev,{verb:'switch'},id),before=sig(prev);
     small=P.step(a,prev,request);
     check(sig(prev)===before&&prev.history!==small.history);
     const backup=P.replay(a,prev,small.history.at(-1),null,new Set());
     check(sig(backup)===sig(small)&&sig(prev)===before);
     check(P.step(a,small,request,null,new Set())===small);
     reject(()=>P.step(a,small,{...request,action:{verb:'confirm'}}));
   }
   const original=Area.freeze({area:a,board:null,play:small,draft:''});
   const prior=sig(original);V.inspect(original,true);check(sig(original)===prior);
   for(const change of [s=>s.history[1].id=s.history[0].id,s=>s.history.reverse(),s=>s.history[2].words+='!',
     s=>s.history[2].body='f'.repeat(64),s=>s.history[1].action.verb='confirm',s=>s.history[0].line+='x',
     s=>s.history[0].audience=['hero'],s=>s.history[1].checkAt=1,s=>s.history[2].actor='ally',s=>s.epoch++,
     s=>s.history[0].turn++,s=>s.history.push(s.history[1]),s=>s.random++,s=>s.actor='ally']){
     const copy=structuredClone(original);change(copy.play);reject(()=>V.inspect(copy,true));
   }
   check(sig(original)===prior);
   if(P.reconstruct){
     const rebuilt=P.reconstruct(a,small,null);
     check(sig(rebuilt)===sig(small)&&!Object.isFrozen(rebuilt.history)&&rebuilt.history!==small.history);
     rebuilt.history[0].action.verb='bad';check(sig(original)===prior);
   }
   return {raw,before,after,proof,elapsed,restoreMs,refused,history:last.history.length};
 },prior);
 a.deepEqual(errors,[]);await p.close();
 const [expected,confirmed]=sample.checkpoints.slice(-2);
 a.deepEqual([result.before,result.after,result.history],[expected.sha,confirmed.sha,6000]);
 return result;
}
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-replay-'));
 let b;
 try{
   const candidate=prepare(dir);
   b=await chromium.launch({executablePath:process.env.CHROME||'/tmp/chromium',args:['--disable-background-networking','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
   const ref=await profile(b,dir,signed,null);
   const test=await profile(b,dir,candidate,ref.raw);
   a.equal(test.proof,ref.proof);a.equal(test.refused,ref.refused);a.equal(test.refused,18);
   console.log('PASS Chromium',b.version(),'signed 0.38 and isolated proposal',hash(candidate));
   console.log('PASS original portable save, 5999 pending, 6000 confirmed, equal two-generation bytes, retry, no shared mutable replay history and 18 refusals for each');
   console.log('Portable restore ms',ref.elapsed.toFixed(1),'to',test.elapsed.toFixed(1),'including in-memory publish and reopen',ref.restoreMs.toFixed(1),'to',test.restoreMs.toFixed(1));
   console.log('HOLD single paired component check only. No physical storage, full workload bound, device or release claim.');
 }finally{await b?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e.message,e.stack?.split('\n').slice(1,6).join('\n'));process.exitCode=1});
