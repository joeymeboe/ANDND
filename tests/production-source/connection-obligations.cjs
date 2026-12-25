'use strict';
// Offline-only adjudication of the private ordinal matrix. No identifiers,
// checkpoint contents, claims, rolls or utterances are written to stdout.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Area:A,AreaStore:V,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {project,compare,signature:tag}=require('../../campaign/production-source/connection-obligations.cjs');
const {load}=require('../../campaign/production-source/regions-v2.cjs');
const {fixture}=require('./regions-v2.cjs');
const {open}=require('../../campaign/production-source/atlas-branchbook.cjs');
const {digest}=require('../../campaign/rules-expansion/record.cjs');
const root=path.resolve(__dirname,'../../private/campaigns');
const eq=assert.deepEqual,copy=structuredClone;
function read(name){
 const p=path.join(root,name);
 for(let x=p;x!==path.dirname(path.dirname(root));x=path.dirname(x)){
   const m=fs.lstatSync(x);
   assert(m.uid===process.getuid()&&!(m.mode&0o077));
   assert(x===p?m.isFile()&&m.nlink===1:m.isDirectory());
 }
 return fs.readFileSync(p,'utf8');
}
const at=(s)=>s.at[s.actor];
const command=(a,s,x)=>P.step(a,s,P.request(a,s,x));
async function run(){
 const staged=read('production-maps/intro.andnd');
 assert.equal(digest(staged),'71708ff021b7e86f8613cea86a08163a9d6711ff83fc523b50bd7ad76dee8c8a');
 const a=A.read(staged);
 const src=name=>read('production-source/'+name+'.json');
 const files={regional:src('regions-v2'),cast:src('roster-v2'),rules:src('rules')};
 const world=load(files);
 const send=(r,s,visit,c)=>r.send(s,c,{play:'sample',revision:c.revision,frame:c.verb==='cancel'?null:visit});
 const input=fs.readFileSync(0,'utf8');
 if(process.argv.includes('--restart')){
   const serial=JSON.parse(input);
   const observed=[];
   // Forward wall time by a synthetic 90 days. Both readers have no calendar
   // advances while idle. A clocked area must supply its own contract.
   Date.now=()=>1672531200000+90*86400000;
   for(const {scope,slot,board,head,c,closed} of serial){
     if(scope){
       const r=world.tour(scope),s=r.restore(slot,head),v=scope.visits[0];
       const next=send(r,s,v,c);
       eq(send(r,next,v,c),next);
       assert.throws(()=>send(r,next,v,{...c,request:'stale'}));
       observed.push(tag(next));
     }else{
       eq(tag(board===undefined?slot:[slot,board]),head);
       V.inspect({area:a,play:slot,board:board??null,draft:''},true);
       if(closed){
         const ledger=require('../../campaign/production-source/outcome-ledger.cjs').load({staged,review:src('intro')});
         const state={area:a,play:slot,board,draft:''};
         const result=ledger.open(state,tag(state));
         eq(result.phase,'closed');eq(result.view(slot.actor).choices,[]);
         eq(P.step(a,slot,c,board),slot);
         assert.throws(()=>P.step(a,slot,{...c,id:'stale'},board));
         observed.push(tag([slot,result.receipt]));
         continue;
       }
       const next=P.step(a,slot,c,board);
       eq(P.step(a,next,c,board),next);
       assert.throws(()=>P.step(a,next,{...c,id:'stale'},board));
       observed.push(tag([next,P.options(a,next),P.view(a,next)]));
     }
   }
   process.stdout.write(JSON.stringify(observed));
   return;
 }
 Date.now=()=>1672531200000;
 const book=JSON.parse(input);
 const oracle=open(files,src('optical-v1/branchbook'));
 const stats={distinctions:0,equivalent:0,regional:0,reader:0,circuits:0,arrivals:0,merges:0,returns:0,
   delayedReports:0,restored:0,interrupted:0,thresholds:0,adverse:0,stale:0,wrongActor:0,probeSeeds:0,repeatVerdicts:0,maxSelected:0};
 const slots=[],expected=[];
 const proof={pairs:[],equal:null,arrivals:[],merges:[]};
 const state=s=>Object.fromEntries(Object.entries(project(a,s)).map(([name,value])=>[name,tag(value)]));
 const pair=(left,right)=>[state(left),state(right)];
 const dealt=new Set(),index=new Map();
 const rows=Object.values(book.rows);
 for(const [i,r] of rows.entries()){
   const key=tag([r.kind,r.key]);assert(!index.has(key));index.set(key,i);
 }
 function row(kind,key){
   const i=index.get(tag([kind,key]));
   assert(Number.isInteger(i)&&rows[i].gap===null);
   dealt.add(i);return rows[i].expect;
 }
 const trials=JSON.parse(files.regional).tests;
 for(const q of trials){
   if(q.scope==='group-member'){
     assert.throws(()=>world.tour(fixture(q).scope));
     eq(row('standalone',q.id),'deny');continue;
   }
   const child=trials.find(t=>t.options.linked===q.id);
   function decision(variant,modified,pass,margin){
     const {scope,v,faces,expected:totals}=fixture(q,{variant,modified:!!modified,pass});
     const token=[q.id,variant,modified];
     const special=margin!==null;
     const tour=world.tour(scope);
     function step(s,verb,more={}){
       const c={verb,request:'step'+s.revision,revision:s.revision,actor:'hero',visit:v.id,...more};
       const {text:slot,head}=tour.checkpoint(s);
       const result=send(tour,s,v,c);
       slots.push({scope,slot,head,c});expected.push(tag(result));stats.regional++;
       return result;
     }
     if(pass){
       for(const [j,term] of q.requires.entries()){
         const changed=copy(scope),w=changed.visits[0];
         delete (term.subject==='actor'?w.participants[0].facts:w.scene)[term.key];
         assert.throws(()=>world.tour(changed));
         eq(row('missing-term',[...token,j]).action,'deny');
       }
     }
     const initial=tour.start(),waiting=step(initial,'prepare');
     if(pass){
       const cancel=step(waiting,'cancel');
       for(const k of ['results','memories','position','current','boundary','pending'])eq(cancel[k],initial[k]);
       eq(row('opt-out',token).applied,false);
     }
     if(special)faces[0][0]+=1-q.options.margin+margin;
     const done=step(waiting,'confirm',{faces});
     const outcome=done.results[0];
     eq(outcome.success,pass);eq(outcome.terminal,false);eq(outcome.effectsApplied,false);
     const receipt=oracle.review(scope,tour.checkpoint(done),v.id);
     eq(receipt.permissions,[]);
     if(special){
       const p=row('margin',[...token,margin]);
       eq(outcome.totals,[p.total]);eq(outcome.severe,p.severe);
     }else{
       eq(outcome.totals,totals);
       const p=row('verdict',[...token,pass]);
       eq(p.at,outcome.region);eq(p.via,q.id);assert(outcome.totals.includes(p.total));
       const types=[p.branch.type];
       if(child){
         const z=row('attached',[child.id,variant,modified,pass]);
         eq(z.via,q.id);types.push(z.branch.type);
       }
       eq(receipt.directions,types);
       stats.thresholds++;
     }
     const after=step(done,done.boundary?'archive':'close');
     assert(!after.pending&&!after.boundary);
   }
   for(const n of q.checks.keys())for(const mod of q.options.modifier||q.options.advantage?[0,1]:[0]){
     for(const ok of [false,true])decision(n,mod,ok,null);
     if(q.options.margin)for(const d of [0,1])decision(n,mod,false,d);
   }
 }
 const create=seed=>P.create(a,{play:'d'.repeat(24),rng:2,seed});
 const start=create(0);
 const mutations={
   identity:s=>s.epoch++,party:s=>s.grouped=true,resources:s=>s.owners[a.items[0].id]='hero',
   knowledge:s=>s.known.ally.push(a.events.find(e=>e.on==='inspect').fact),
   clock:s=>s.tick++,world:s=>s.ending=a.events.find(e=>e.on==='finish').id,
   pending:s=>s.pending={action:{verb:'check',id:a.events.find(e=>e.on==='check').id},label:'trial'},
   grants:s=>s.attempts.push('ally/'+a.events.find(e=>e.on==='check').id),random:s=>s.random++
 };
 eq(Object.keys(project(a,start)),book.projection);
 for(const [name,change] of Object.entries(mutations)){
   const other=copy(start);change(other);
   eq(compare(a,start,other).different,[name]);stats.distinctions++;
   proof.pairs.push({name,pair:pair(start,other)});
 }
 const unknown=copy(start);unknown.futureCost=1;assert.throws(()=>project(a,unknown));
 function deny(s,x){
   const before=tag(s);assert.throws(()=>command(a,s,x));eq(tag(s),before);
 }
 function act(s,x,freeze=false){
   if(!['switch','report','group'].includes(x.verb)){
     assert(P.options(a,s).some(o=>o.verb===x.verb&&o.id===x.id));
   }
   const c=P.request(a,s,x),n=P.step(a,s,c);
   if(freeze){
     slots.push({slot:s,head:tag(s),c});expected.push(tag([n,P.options(a,n),P.view(a,n)]));stats.reader++;
   }
   eq(n.tick,s.tick);
   return n;
 }
 function refuse(s,x){
   const c=P.request(a,s,x),before=tag(s);
   assert.throws(()=>P.step(a,s,{...c,actor:s.actor==='hero'?'ally':'hero'}));
   eq(tag(s),before);stats.wrongActor++;
 }
 const hidden=a.routes.find(r=>r.needs?.length);
 const check=a.events.find(q=>q.on==='check'&&hidden.needs.includes(q.fact));
 const other=who=>who==='hero'?'ally':'hero';
 function assess(s,e){
   const x={verb:'check',id:e.id};
   const wait=act(s,x,true),withdraw=act(wait,{verb:'cancel'},true);
   eq(compare(a,s,withdraw),{different:[],sameHistory:false});stats.equivalent++;
   proof.equal??={pair:pair(s,withdraw),history:[tag(s.history),tag(withdraw.history)]};
   eq(row('cancel-check',e.id),'unchanged');
   const next=act(wait,{verb:'confirm'},true);
   const roll=next.rolls.at(-1);
   eq(roll.success,roll.add+roll.value>=e.dc);
   const p=row('local-check',[e.id,roll.success]);
   eq(p.at,at(s));eq(p.dc,e.dc);
   eq(next.known[s.actor].includes(e.fact),p.fact===e.fact);
   deny(next,x);
   return next;
 }
 const courses=book.plans;
 function circuit(plan,collect){
   let s=create(plan.seed);
   if(s.actor!==plan.lead)s=act(s,{verb:'switch'});
   const who=plan.lead,absent=other(who),arrivals=[],returns=new Set();
   for(const [n,[id,from,to]] of plan.steps.entries()){
     eq(s.actor,who);eq(at(s),from);
     const r=a.routes.find(r=>r.id===id);
     const inv=r.to===from,p=row('direction',[id,inv]);
     eq([p.start,p.end,p.hidden,p.gate,p.steps[courses.indexOf(plan)]],[from,to,!!r.needs?.length,r.needs||[],n]);
     for(const item of a.items.filter(i=>s.owners[i.id]===from)){
       if(collect){
         const x={verb:'take',id:item.id};s=act(s,x);
         eq(s.owners[item.id],who);eq(row('custody',[item.id,'take']).at,from);
         deny(s,x);eq(row('custody',[item.id,'duplicate']).at,from);
       }else eq(row('custody',[item.id,'skip']).at,from);
     }
     const x={verb:'go',id};
     if(p.hidden&&!s.known[who].includes(check.fact)){
       assert(!inv);deny(s,x);eq(row('lack-gate',[id,inv]).cost,0);
       s=assess(s,check);assert(s.known[who].includes(check.fact));
     }
     refuse(s,x);
     const before=s;
     const returning=returns.has(id);
     s=act(s,x,returning||p.hidden);
     eq(at(s),to);eq(s.at[absent],a.entry);eq(s.known[absent],[]);
     eq(s.owners,before.owners);eq(s.random,before.random);eq(s.attempts,before.attempts);
     if(returning)stats.interrupted++;
     proof.arrivals.push({lead:who,collect,index:n,edge:tag([id,from,to]),to:tag(at(s)),
       before:tag(state(before)),after:tag(state(s)),returning,receipt:tag(s.history.at(-1))});
     returns.add(id);arrivals.push(s);stats.arrivals++;
   }
   eq(at(s),a.entry);eq(returns.size,16);eq(s.attempts.length,1);
   const report={verb:'report',fact:check.fact};
   const reported=act(s,report,true);
   eq(reported.known[absent],[check.fact]);deny(reported,report);stats.delayedReports++;
   if(collect){
     for(const item of a.items){
       eq(s.owners[item.id],who);
       const wait=act(s,{verb:'give',id:item.id},true);
       const cancelled=act(wait,{verb:'cancel'});
       eq(compare(a,cancelled,s),{different:[],sameHistory:false});stats.equivalent++;
       s=act(wait,{verb:'confirm'},true);
       eq(s.owners[item.id],absent);eq(row('custody',[item.id,'transfer']).at,item.at);
     }
   }
   stats.circuits++;return arrivals;
 }
 for(const plan of courses){
   const withItems=circuit(plan,true),without=circuit(plan,false);
   const visited=new Set();
   for(const [i,s] of withItems.entries()){
     const t=without[i];
     const changed=a.items.filter(item=>s.owners[item.id]!==t.owners[item.id]);
     eq(compare(a,s,t).different,changed.length?['resources']:[]);
     proof.merges.push({pair:pair(s,t),changed:changed.length,site:tag(at(s)),return:visited.has(at(t))});
     for(const item of changed){
       eq(s.owners[item.id],plan.lead);eq(t.owners[item.id],item.at);
     }
     if(visited.has(at(t))&&changed.length)stats.returns++;
     visited.add(at(t));stats.merges++;
   }
   eq(visited.size,16);
 }
 // Removing the guarded edge disconnects its far side. The inverse cannot
 // be approached without individual or shared authority on a legal trace.
 function paths(start,allowed){
   const paths=new Map([[start,[]]]);
   for(const [from,prefix] of paths){
     for(const r of a.routes.filter(allowed)){
       const dest=from===r.from?r.to:from===r.to&&r.back?r.from:null;
       if(dest&&!paths.has(dest))paths.set(dest,[...prefix,{verb:'go',id:r.id}]);
     }
   }
   return paths;
 }
 const free=r=>!r.needs?.length;
 const openPaths=paths(a.entry,free);
 eq(row('lack-gate',[hidden.id,true]).action,'unreachable');
 eq(openPaths.size,15);assert(!openPaths.has(hidden.to));
 assert(!a.routes.some(r=>r!==hidden&&[r.from,r.to].includes(hidden.to)));
 const reach=(s,to)=>paths(at(s),free).get(to).reduce((p,x)=>act(p,x),s);
 for(const e of a.events.filter(q=>q.on==='check')){
   const seen=new Set();
   for(let seed=0;seed<64&&seen.size<2;seed++){
     const s=reach(create(seed),e.at);
     const settled=command(a,command(a,s,{verb:'check',id:e.id}),{verb:'confirm'});
     const pass=settled.rolls[0].success;
     stats.probeSeeds++;
     if(seen.has(pass)){stats.repeatVerdicts++;continue}
     stats.maxSelected=Math.max(stats.maxSelected,seed);
     seen.add(pass);
     let next=assess(s,e);eq(next,settled);
     if(!pass){
       if(e===check)deny(next,{verb:'go',id:hidden.id});
       const leave=a.routes.find(r=>free(r)&&[r.from,r.to].includes(at(next)));
       const before=next;
       next=act(next,{verb:'go',id:leave.id});
       next=act(next,{verb:'go',id:leave.id},true);
       for(const key of ['at','actor','grouped','known','attempts','random','owners'])eq(before[key],next[key]);
       eq(compare(a,before,next).different,tag(before.positions)===tag(next.positions)?[]:['party']);
       deny(next,{verb:'check',id:e.id});
       if(e===check)deny(next,{verb:'go',id:hidden.id});
       assert(P.options(a,next).some(o=>o.verb==='go'));stats.adverse++;
     }
   }
   eq(seen.size,2);
 }
 require('./connection-obligation-events.cjs')({a,staged,read,create,row,stats,slots,expected});
 assert.equal(stats.regional,1196);assert.equal(stats.reader,159);
 // The driver keeps expected next-state stamps outside the restarted process.
 const fd=Number(process.argv[2]);assert(fd>=3&&fs.fstatSync(fd).isFIFO());
 fs.writeFileSync(fd,JSON.stringify({slots,proof}));
 fs.closeSync(fd);
 process.stdout.write(JSON.stringify({stats,observed:[...dealt],expected}));
}
run().catch(e=>{
 const lines=e.stack.split('\n').flatMap(line=>line.match(/connection-obligation(?:s|-events)\.cjs:(\d+):\d+/)?.[1]||[]);
 console.error('STOP '+lines.join(','));process.exitCode=1;
});
