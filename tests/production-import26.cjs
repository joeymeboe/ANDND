'use strict';
// Independent, offline comparison. Only reviewed APK code runs in the VM.
// Local source files are read as data. Failures and totals are redacted.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {createHash}=require('node:crypto'),{isDeepStrictEqual}=require('node:util');
const {release,test}=require('./production-source-eligibility.cjs');
const pins=require('./production-dm-releases.cjs');
const read=name=>fs.readFileSync(path.join(__dirname,'../private/player-content',name));
const hash=x=>createHash('sha256').update(x).digest('hex');
const copy=x=>JSON.parse(JSON.stringify(x));
let stage='artifacts';
function check(ok){if(!ok)throw Error('audit mismatch')}
function eq(a,b){check(isDeepStrictEqual(copy(a),copy(b)))}
function denied(fn){try{fn()}catch{return}throw Error('unexpected grant')}
function local(){
 const raw=read('Pugilist-3.5.json'),index=read('pugilist-35-source-trace.json');
 check(hash(index)==='5fc25bdad4a729f05439439a1e81e4f531f313af5dcc48d5463d3a4a1f57c8e5');
 const trace=JSON.parse(index);
 check(hash(raw)===trace.packHash);
 const source=Array.from({length:11},(_,i)=>read('p'+String(i+1).padStart(2,'0')+'.txt').toString('utf8'));
 check(hash(source.join('\0'))===trace.extractionHash);
 const lines=source.map(t=>t.trimEnd().split(/\r?\n/));
 // Independent table scan, without the importer's line boundaries or trace
 // offsets. The digest is pinned from a separately worked arithmetic model
 // of level, proficiency, die and pool, so no private table is printed.
 const table=[];
 for(const line of lines[1]){
   const tokens=line.trim().split(/\s+/);
   if(!/^\d+(?:st|nd|rd|th)$/.test(tokens[0])||!tokens[1]?.startsWith('+'))continue;
   check(/^\+\d+$/.test(tokens[1])&&/^1d\d+$/.test(tokens[2]));
   table.push([parseInt(tokens[0],10),+tokens[1],+tokens[2].slice(2),tokens[3]==='—'?0:+tokens[3]]);
 }
 check(table.length===20&&hash(JSON.stringify(table))==='73b3bfcfda4c95ccfd57cab5b609fb4da6de5cd40fbc781a74ef5d25e931b280');
 eq(table,trace.progression.map(r=>[r.level,r.proficiency,r.die,r.points]));
 // A child without its own level inherits its parent. The printed class
 // training at creation starts at 1. Repeating grants each get their own
 // boundary. These are numeric thresholds, never a simulated level-up.
 stage='ordinal gates';
 const starts=new Map(),unlocks=Array.from({length:20},()=>[]),boundaries=new Map();
 for(const row of trace.rows){
   const body=lines[row.page-1].slice(row.lines[0],row.lines[1]).join(' ');
   const numbers=Array.from(body.matchAll(/\b(\d+)(?:st|nd|rd|th)\b/g),x=>+x[1]);
   let levels;
   if(row.page===2)levels=[1];
   else if(row.requires!=='base'&&!trace.clubs.some(c=>c.id===row.requires))levels=[starts.get(row.requires)];
   else levels=[...new Set(numbers)];
   eq(levels,[row.firstLevel,...row.alsoAt||[]]);
   starts.set(row.id,levels[0]);
   boundaries.set(row.id,levels);
   for(const n of levels)unlocks[n-1].push(row.id);
 }
 const deltas=trace.progression.map(row=>row.grants);
 let adjacent=0,initial=0;
 for(let i=0;i<table.length;i++){
   const level=i+1;
   eq(unlocks[i],trace.progression[i].grants);
   const count=(id,n)=>deltas.slice(0,n).filter(x=>x.includes(id)).length;
   for(const [id,levels] of boundaries)
     check(count(id,level)===levels.filter(l=>l<=level).length);
   for(const id of unlocks[i]){
     if(level===1){check(count(id,1)===1);initial++}
     else{check(count(id,level)===count(id,level-1)+1);adjacent++}
   }
 }
 const blocked=trace.rows.filter(r=>r.status==='unsupported');
 const partial=trace.rows.filter(r=>r.status==='partial');
 const clubs=trace.clubs.filter(r=>!r.enabled);
 eq([trace.rows.length,blocked.length,partial.length,clubs.length],[84,63,11,6]);
 console.log('PASS 20 class rows match the extraction, arithmetic digest and private index. 19 numeric level transitions and 1,680 row/level comparisons.');
 console.log('PASS',trace.rows.length,'indexed rows,',initial,'starting thresholds and',adjacent,'later or recurring thresholds. Counts are data checks only.');
 return {raw:raw.toString('utf8'),trace,table,blocked,partial,clubs};
}
function audit(version,d,previous){
 stage='release';
 const strict=version!=='0.25',js=release(version);
 console.log('Verified',version,'embedded HTML SHA-256',pins[version][1]);
 test(version,js);
 const program=new vm.Script(js+'\n;({K:PlayerContent,L:PartyLedger,C:Characters,A:Area,S:BellSave,P:Party,E:Explore,Q:BellQuest})');
 const fresh=()=>program.runInNewContext({window:{},hero:{},game:{steps:[]},story:0,paused:'',TextEncoder});
 const {K,L,C,A,P,Q,S,E}=fresh();
 stage='selection';
 const pack=K.read(d.raw),cls=pack.id,draft=C.defaults(cls,pack);
 eq(pack.options[0].progression,d.table);
 eq(pack.options.map(o=>o.kind),['class','subclass']);
 check(pack.revision===d.trace.revision&&pack.digest===d.trace.sourceHash);
 const picks=Object.fromEntries(pack.options.map(o=>[o.kind,o.id]));
 const base={id:'bell',revision:1,level:5,classes:[cls],capacity:2,packs:[L.pin(pack)]};
 const actor=L.actor(base,draft,pack);
 let builds=0;
 for(const background of Object.keys(C.backgrounds)){
   const options=C.options(cls,background,pack);
   const skills=pack.options[0].skills.filter(x=>!C.backgrounds[background].includes(x));
   eq(skills,options.skills);
   for(const scores of options.scores)for(let i=0;i<skills.length;i++)for(let j=i+1;j<skills.length;j++){
     const chosen={...draft,background,scores,skills:[skills[i],skills[j]]};
     const five=L.actor(base,chosen,pack),six=C.levelUp(five),con=Math.floor((scores.con-10)/2);
     for(const actual of [five,six]){
       const n=actual.level,profile=C.profile(actual),row=d.table[n-1];
       eq([profile.proficiency,profile.die,profile.maxMoxie,profile.ac,profile.maxHp],
          [row[1],row[2],row[3],12+con,8+5*(n-1)+n*con]);
       eq([actual.cls,actual.skills,actual.scores,actual.custom],[cls,chosen.skills,scores,pack]);
     }
     builds++;
   }
 }
 check(builds>0);console.log('PASS',version,builds,'score, background and unordered skill combinations at both enabled levels.');
 for(const choices of [undefined,{},picks,{class:cls},{subclass:picks.subclass}])eq(K.select(pack,cls,choices),pack);
 const conflicting=request=>{
   const select=()=>K.select(pack,cls,request);
   if(strict)denied(select);else eq(select(),pack);
 };
 for(const c of d.clubs)conflicting({...picks,subclass:c.title.toLowerCase().replace(/[^a-z0-9]+/g,'-')});
 for(const choices of [{class:'fighter'},{spell:'extra'},null,[],{subclass:null},{subclass:''}])conflicting(choices);
 // Unsupported rows have no public option IDs. Test attempts to extend
 // the reviewed contract with each row's private reference. This checks
 // refusal of undeclared input, not whether the feature itself works.
 for(const row of [...d.blocked,...d.partial]){
   const bad=copy(pack);bad.options[0].extension=row.id;
   denied(()=>K.read(JSON.stringify(bad)));
   denied(()=>L.actor(base,{...draft,custom:bad},pack));
   conflicting({feature:row.id});
 }
 stage='numeric eligibility';
 for(const [level] of d.table){
   const build=()=>C.create({...draft,level});
   if(strict&&level!==5)denied(build);else eq(build(),actor);
   denied(()=>L.actor(base,{...draft,level},pack));
   if(level!==5)denied(()=>L.actor({...base,level},draft,pack));
   const changed=copy(pack);changed.options[0].progression[level-1][3]++;
   denied(()=>K.read(JSON.stringify(changed)));
 }
 for(const level of [null,0,4.5,'5',21]){
   const create=()=>C.create({...draft,level});
   if(strict)denied(create);else eq(create(),actor);
 }
 const ordinary={...draft,subclass:'other'};
 denied(()=>L.actor(base,ordinary,pack));
 // A top-level subclass key is outside the build contract. Check direct
 // helper behavior separately from validated pack selection and drafts.
 const rawExtra=()=>C.create(ordinary);
 let extra='refused';
 try{const result=rawExtra();eq(result,actor);extra='ignored'}catch(e){if(e.message==='audit mismatch')throw e}
 for(const kind of ['class','subclass']){
   const changed=copy(pack);
   changed.options.find(o=>o.kind===kind).id='foreign';
   denied(()=>K.read(JSON.stringify(changed)));
   denied(()=>K.select(changed,cls,picks));
   denied(()=>C.create({...draft,custom:changed}));
 }
 for(const mutate of [p=>p.options.reverse(),p=>p.options.pop(),p=>p.options.push(copy(p.options[1])),
    p=>p.options[1].parent='missing',p=>p.options[1].followCost++,p=>p.revision++,p=>p.digest='0'.repeat(64)]){
   const bad=copy(pack);mutate(bad);denied(()=>K.read(JSON.stringify(bad)));
 }
 denied(()=>K.read('{"id":"other",'+d.raw.slice(1)));
 denied(()=>K.read(d.raw+' '.repeat(65537)));
 console.log('PASS',version,'six other club requests, 63 unsupported and 11 partial extensions examined. All definition changes denied, including one per numerical row.');
 console.log(strict?'PASS '+version+' rejects 19 nonstarting levels, five malformed/out-of-range values and all 86 conflicting requests.':
   'GAP 0.25 ignores 19 nonstarting levels, five malformed/out-of-range values and all 86 conflicting requests.');
 if(version==='0.27'){
   check(extra==='refused');
   for(const key of ['subclass','club'])for(const value of ['other',picks.subclass,null,'',false]){
     denied(()=>C.create({...draft,[key]:value}));
     denied(()=>C.create({...C.defaults('wizard'),[key]:value}));
   }
   console.log('PASS raw helper rejects separate club or subclass fields. Verified nested picks retain their identity.');
 }else console.log('LIMIT',version,'raw helper top-level subclass',extra+'. Strict campaign adapter rejects this field.');
 stage='draft and replay';
 const storage=(initial=null)=>{
   let value=initial;
   return {getItem(key){check(key===L.key);return value},setItem(key,next){check(key===L.key);value=next}};
 };
 const disk=storage();L.saveDraft(draft,pack,false,disk);
 const record=disk.getItem(L.key),frame=JSON.parse(record);
 eq(fresh().L.loadDraft(disk),{draft,pack});eq(L.actor(frame.body.config,draft,pack),actor);
 for(const bad of [{...draft,level:4},ordinary,{...draft,cls:'fighter'},{...draft,kit:'guard'}]){
   denied(()=>L.saveDraft(bad,pack,true,disk));check(disk.getItem(L.key)===record);
 }
 const corrupt=[
   b=>b.draft.level=6,b=>b.config.level=1,b=>b.config.packs=[],
   b=>b.draft.subclass='other',b=>b.draft.custom.options[1].id='other',b=>b.pack.options.pop(),
   b=>b.pack.revision++,b=>b.draft.custom.options[0].progression[5][2]++,
   b=>{b.draft.custom.options[1].id=b.pack.options[1].id='other';b.config.packs[0].digest=hash(A.canonical(b.pack))}
 ];
 for(const change of corrupt){
   const modified=copy(frame.body);change(modified);
   const bad=JSON.stringify({body:modified,digest:hash(A.canonical(modified))}),detached=storage(bad);
   denied(()=>fresh().L.loadDraft(detached));check(detached.getItem(L.key)===bad);
 }
 const world=E.upgrade(P.upgrade(P.attach(Q.create(null,null,1832),actor)));
 const newWorld=fresh().S.validate(copy(world));eq(newWorld,world);
 const fake=copy(world);fake.actors.hero.custom.options[1].parent='other';
 denied(()=>S.validate(fake));
 if(previous){
   const old=storage(previous.record),restored=fresh().L.loadDraft(old);
   eq(restored,{draft,pack});eq(fresh().L.actor(base,restored.draft,restored.pack),actor);
   eq(fresh().S.validate(copy(previous.world)),world);
   check(old.getItem(L.key)===previous.record&&record===previous.record);
   console.log('PASS prior signed writer → '+version+' retained the same valid draft bytes, actor, selected option and quest in a fresh runtime.');
 }
 console.log('PASS',version,'four invalid replacements, nine altered draft envelopes with recomputed digests and changed quest linkage refused.');
 return {record,world};
}
try{
 const data=local(),prior=audit('0.25',data);
 const second=audit('0.26',data,prior);
 if(process.argv.includes('--release27'))audit('0.27',data,second);
}catch(error){
 const line=Array.from(String(error.stack).matchAll(/production-import26\.cjs:(\d+)/g),m=>m[1]).find(n=>Number(n)>15)||'?';
 console.error('FAIL redacted audit',stage,'line',line);process.exitCode=1;
}
