'use strict';
// The native runner is the only producer. Import receipts, never commands,
// account paths, selected campaigns, free-form filenames or player input.
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const {createHash}=require('node:crypto'),{isDeepStrictEqual:same}=require('node:util');
const {compare,digest}=require('../house41-compare.cjs'),{memory}=require('./house-metrics.cjs');
const root=path.resolve(__dirname,'../../private/house-parity-v2');
const pairs=['linked-A','linked-B','air-A','air-B'],cases=[...pairs,'flight-A','flight-B','extras-A','extras-B'];
const hash=data=>createHash('sha256').update(data).digest('hex');
function read(name){
 A(/^[\w.-]+(?:\/[\w.-]+)?$/.test(name));
 const file=path.resolve(root,name);
 A(file.startsWith(root+'/')&&fs.realpathSync(file)===file&&fs.statSync(file).isFile());
 return fs.readFileSync(file);
}
function json(name){return JSON.parse(read(name))}
function latest(){
 const work=fs.existsSync(root)?fs.readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()):[];
 return Object.fromEntries(cases.map(id=>{
   const keys=work.filter(e=>new RegExp('^'+id+'-[A-Za-z0-9]{6}$').test(e.name))
     .map(e=>[fs.statSync(path.join(root,e.name)).birthtimeMs,e.name]).sort((a,b)=>b[0]-a[0]);
   // A failed, interrupted or newer trial must not fall back to an older pass.
   return [id,keys[0]?.[1]??null];
 }));
}
function stats(values){
 const v=values.filter(n=>Number.isFinite(n)&&n>=0).sort((a,b)=>a-b);
 const p=q=>v[Math.ceil(v.length*q)-1]??null;
 return {n:v.length,median:p(.5),p95:p(.95),peak:p(1)};
}
function profile(r){
 const m=r.starts.map(s=>s.measured).filter(Boolean),rows=m.flatMap(s=>s.commands),ev=r.events;
 const samples=r.samples||[];
 return {starts:stats(r.starts.map(s=>s.native.totalMs)),ready:stats(r.starts.map(s=>s.readyMs)),
  reopens:stats(rows.filter(v=>v.op==='resume').map(v=>v.workerResponseMs)),
  worker:stats(rows.filter(v=>v.op!=='resume').map(v=>v.workerResponseMs)),
  writes:stats(m.flatMap(s=>s.completedStrictPrimaryMs)),durable:stats(rows.map(v=>v.dispatchToCleanMs)),
  input:stats(ev.map(e=>e.input)),visible:stats(ev.map(e=>e.replyMs)),settled:stats(ev.map(e=>e.ms)),
  slow:[...ev].sort((a,b)=>b.ms-a.ms).slice(0,5).map(e=>[e.checkpoint,e.ms,e.verb]),
  mostTaps:[...ev].sort((a,b)=>b.input-a.input).slice(0,5).map(e=>[e.checkpoint,e.input,e.verb]),
  linked:stats(samples.map(s=>s.linkedKiB)),...memory(samples)};
}
function combined(views){
 const primary=pairs.map(k=>views[k]).filter(Boolean),starts=primary.flatMap(r=>r.starts);
 const observers=starts.map(s=>s.measured).filter(Boolean),rows=observers.flatMap(m=>m.commands);
 const events=primary.flatMap(r=>r.events),samples=primary.flatMap(r=>r.samples||[]);
 return {
   cold:stats(starts.filter(s=>s.native.state==='COLD').map(s=>s.native.totalMs)),
   ready:stats(starts.map(s=>s.readyMs)),
   reopens:stats(rows.filter(v=>v.op==='resume').map(v=>v.workerResponseMs)),
   worker:stats(rows.filter(v=>v.op!=='resume').map(v=>v.workerResponseMs)),
   writes:stats(observers.flatMap(s=>s.completedStrictPrimaryMs)),durable:stats(rows.map(v=>v.dispatchToCleanMs)),
   settled:stats(events.map(e=>e.ms)),input:stats(events.map(e=>e.input)),
   linked:stats(samples.map(s=>s.linkedKiB)),app:stats(samples.map(s=>s.appKiB)),group:stats(samples.map(s=>s.groupKiB)),
   foreground:views['flight-A']?.foreground
 };
}
function facts(ev){
 // The same decision must expose the same actor, costs, offers, light,
 // floor and branch. Gesture, elapsed time and connectivity are measured
 // separately. The full save comparison below drops no snapshot fields.
 return ev.map(({input,ms,replyMs,...rest})=>rest);
}
function action(events,name,cost){
 const i=events.findIndex(e=>e.quoted===name&&e.move==='commit');
 if(i<1)return false;
 const before=events[i-1],after=events[i];
 return before.pending&&before.move===name&&!after.pending&&after.actor===before.actor&&
   before.revision===after.prior&&after.revision===before.revision+1&&
   before[cost]===after[cost]+1&&(cost!=='wind'||after.health[0]>before.health[0]);
}
function sameRestore(e,r){
 return !!e&&Object.entries(r).every(([key,val])=>same(e[key],val));
}
function restored(r){
 return r.reopens.every(re=>sameRestore(r.events.find(e=>e.revision===re.revision),re));
}
function recovered(name,r){
 if(!r.diagnosticResume)return true;
 // A forced turn may split an approach into a confirmed single step. Only
 // accept this extra cold stop if the actual tap, saved decision, resumed
 // offer, and the next still-required crossing can all be accounted for.
 if(r.id!=='air-B'||r.previous?.length!==1||r.previous[0]?.length!==1)return false;
 const {s,v}=json(name+'/next.json'); // final command is never used as an input
 const m=json(name+'/mismatch.json'),e=m.ev;
 const i=r.events.findIndex(row=>row.revision===e.revision);
 return s.checkpoint===r.at&&v.revision===r.events.at(-1).prior&&
  r.previous[0][0].startsWith('Error: checkpoint '+e.checkpoint+'\n')&&e.verb==='confirm'&&
  m.s.checkpoint===e.checkpoint&&m.next.stamp===e.stamp&&m.s.expected.changedPlace===true&&
  i>0&&r.events[i-1].pending&&r.events[i-1].room===e.room&&r.events[i-1].actor===e.actor&&
  r.events[i-1].verb==='go'&&r.events[i+1].verb==='go'&&
  same({...r.events[i],checkpoint:e.checkpoint},e)&&r.reopens.some(re=>sameRestore(e,re));
}
function journal(cp){return {snapshot:cp.snapshot,revision:cp.revision}}
function summarize(r){
 const ev=r.events,last=ev.at(-1),b=r.id.endsWith('B');
 const pay=ev.filter(e=>e.verb==='advance').map(e=>e.by+'/'+e.level);
 const previews=ev.every((e,i)=>{
   if(e.verb!=='cancel'||!e.quoted)return true;
   const pending=ev[i-1];
   return pending?.move===e.quoted&&!!pending.pending&&!e.pending&&pending.sheet===e.sheet;
 });
 return {chain:ev.every((e,i)=>e.input>=1&&e.prior===(i?ev[i-1].revision:0)&&e.revision>e.prior)&&
    last.revision===r.checked.steps&&r.desktop===last.stamp,
   opening:r.initial.revision===0&&r.initial.level===1&&r.initial.ally===1,
   switches:ev.filter(e=>e.checkpoint.endsWith('v0')||e.checkpoint.endsWith('v1')).length===8,
   combat:r.aimCheck?.selfRefused===true&&r.aimCheck.back&&['hero','ally'].every(a=>ev.some(e=>e.by===a&&e.verb==='tactic')),
   recovery:!!r.rested&&ev.some(e=>e.health.includes(0)),spell:action(ev,'Magic Missile','slots'),
   martial:action(ev,'Second Wind','wind'),
   cancellations:!b||previews&&['Magic Missile','Second Wind'].every(k=>r.cancellations?.includes(k)),
   advancement:same(pay,['hero/2','ally/2','hero/3','ally/3']),
   conclusion:!!r.checked.completed&&last.ally===3&&last.level===3&&!last.combat&&!last.pending&&
    r.reopens.at(-1)?.stamp===last.stamp,
   recoveryPoints:b?r.reopens.some(e=>e.pending)&&r.reopens.some(e=>e.level===2&&e.ally===2):r.reopens.length===1,
   hiddenRoute:!b||!!r.obscured?.length};
}
async function run({dir,controls=false}){
 const index=latest(),out={id:'house',cases:[]},views={},cp={},metrics={},digests={},joins={};
 const check=(id,observed,expected=true,layer='session')=>{
   if(layer==='controls'&&!controls)return;
   out.cases.push({id,layer,expected,observed:observed??null,status:'passed'});
 };
 const open=(id,cause,layer='session',status='unavailable')=>{
   if(controls||layer!=='controls')out.cases.push({id,layer,status,cause});
 };
 const save=(file,obj)=>fs.writeFileSync(path.join(dir,file),JSON.stringify(obj,null,2)+'\n',{mode:0o600,flag:'wx'});
 const missing=[];
 let pins=null;
 for(const key of cases){
   const name=index[key];
   if(!name||!fs.existsSync(path.join(root,name,'run.json'))){missing.push(key);continue}
   const bytes=read(name+'/run.json'),r=JSON.parse(bytes);digests[key]=hash(bytes);
   if(!pins)pins=r;
   const ok=r.finished===true&&!r.errors.length&&r.id===key&&recovered(name,r);
   check(key+'.finished',ok);
   check(key+'.build',r.apk===pins.apk&&same(r.pins.artifacts,pins.pins.artifacts));
   if(!ok)continue;
   views[key]=r;metrics[key]=profile(r);
   const shots=r.shots.every(s=>s.width===r.width*2&&s.hash===hash(read(name+'/'+s.file)));
   check(key+'.captures',shots&&r.shots.length>0,true,'controls');
   if(key.startsWith('extras-')){
     check(key+'.camera',['rotated','pan','zoom','overhead','recenter'].every(k=>r.camera?.[k]),true,'controls');
     check(key+'.stop',!!(r.stop?.stop&&r.stop.cold&&r.stop.changes===0&&r.stop.retained<r.stop.requested&&
       r.reopens.some(e=>e.revision===r.stop.revision&&e.stamp===r.stop.cold)),true,'controls');
     check(key+'.prop',!!(r.prop?.sameLabel&&r.prop.spent&&r.cancelled?.returned&&r.inventory?.back&&
       r.denied&&r.revisited?.changed),true,'controls');
     const sounds=r.starts.reduce((n,s,i)=>n+(json(name+'/activity-'+(i+1)+'.json').sounds||0),0);
     metrics[key].runningAudioStarts=sounds;
     check(key+'.sound',!!r.audio?.enabled&&sounds>0,true,'controls');
   }
   if(!pairs.includes(key))continue;
   const state=json(name+'/earned.json');cp[key]=journal(state);
   check(key+'.sealed',digest(cp[key]),r.checked.terminal);
   const values=summarize(r);
   check(key+'.route',values,Object.fromEntries(Object.keys(values).map(k=>[k,true])));
   const taps=r.starts.map((s,i)=>json(name+'/activity-'+(i+1)+'.json'));
   check(key+'.touch',taps.every(t=>!t.errors.length&&t.inputs.every(b=>b.type==='touch'))&&
     taps.reduce((n,t)=>n+t.inputs.length,0)>=r.events.length,true,'controls');
   if(key.startsWith('air')){
     check(key+'.offline',r.disconnectedThrough===state.revision&&r.starts.slice(1).every(s=>!s.online)&&
       taps.every(t=>t.attempts.every(op=>op==='hello')));
     metrics[key].locallyRejectedProbes=taps.flatMap(t=>t.attempts).length;
   }
   if(r.layout)check(key+'.hud',['turn','aim'].every(k=>r.layout[k]?.visible),true,'controls');
 }
 if(missing.length){
   for(const k of missing)open(k+'.missing','No recorded Android case');
   if(!pins||!out.cases.some(t=>t.status==='passed'&&t.layer==='controls')&&controls)
      check('native-input',false,true,controls?'controls':'session');
 }
 for(const suffix of ['A','B']){
   const k='linked-'+suffix,t='air-'+suffix,a=views[k],b=views[t];
   if(!a||!b)continue;
   const result=joins[suffix]=compare(cp[k],cp[t]);
   check(suffix+'.full-snapshot',result.equal);
   check(suffix+'.same-inputs',a.initial,b.initial);
   check(suffix+'.history',a.checked,b.checked);
   const x=facts(a.events),y=facts(b.events);
   const diff=x.findIndex((e,i)=>!same(e,y[i]));
   result.events=x.length;result.firstEvent=diff<0&&x.length===y.length?null:diff<0?x.length:diff;
   check(suffix+'.every-view',result.firstEvent===null);
   const reopens=[...a.reopens,...b.reopens];
   check(suffix+'.return',restored(a)&&restored(b)&&reopens.every(re=>
      sameRestore(a.events.find(e=>e.revision===re.revision),re)&&
      sameRestore(b.events.find(e=>e.revision===re.revision),re)));
   result.extraStops=[a,b].filter(r=>r.diagnosticResume).map(r=>r.id);
   if(suffix==='B')check('continued-offline',a.outage?.from===a.events.find(e=>e.checkpoint==='B018')?.revision&&
      a.outage?.to===a.events.find(e=>e.checkpoint==='B099')?.revision&&a.outage.to>a.outage.from);
 }
 if(views['linked-A']&&views['linked-B'])check('both-outcomes',views['linked-A'].checked.resolution!==views['linked-B'].checked.resolution);
 metrics.primary=combined(views);
 const first=views['extras-A'],second=views['extras-B'];
 if(first&&second)check('prop-and-label',!!(first.prop?.via==='object'&&second.prop?.via==='list'&&
   first.prop.offer&&first.prop.offer===second.prop.offer),true,'controls');
 const f=views['flight-A'],g=views['flight-B'];
 if(f){
  check('cold-boot',!!(f.reboot&&f.cold&&f.coldAfterBoot&&f.foreground?.sameProcess));
  check('two-slots',!!(f.lost&&f.restored?.length===2&&f.stats.unreachable&&f.stats.reviews===1&&f.context?.facts>0&&f.onlineNext));
 }
 if(g)check('storage-and-conflict',!!(g.recovered&&g.failedWrites&&g.snapshotConflict&&g.conflict?.choiceRequired&&g.starts[0]?.absent));
 require('./house-evidence.cjs').exportCases({pins,index,views,read,check,save,dir,cp,metrics,joins});
 open('installed-phone','Disposable Android emulator, no physical phone or live bridge in this run','device');
 save('parity.json',{schema:1,index,digests,apk:pins?.apk,artifacts:pins?.pins.artifacts,joins,metrics});
 return out;
}
module.exports={run,profile,stats,summarize,latest,facts};
