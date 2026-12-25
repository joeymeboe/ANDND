'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const {Area:A,AreaPlay:P}=require('../../campaign/game-runtime.cjs');
const {compile}=require('../../campaign/production-source/placement.cjs');
const root=path.resolve(__dirname,'../../private/campaigns');
const read=name=>{
 const file=path.join(root,name);
 const info=fs.lstatSync(file);
 assert(info.isFile()&&!(info.mode&0o077)&&info.nlink===1);
 return fs.readFileSync(file,'utf8');
};
const json=name=>A.parse(read(name+'.json'));
const seal=x=>crypto.createHash('sha256').update(A.canonical(x)).digest('hex');
function sort(v){
 if(Array.isArray(v))return v.map(sort);
 if(!v||typeof v!=='object')return v;
 return Object.fromEntries(Object.entries(v).sort(([a],[b])=>a===b?0:a<b?-1:1).map(([k,value])=>[k,sort(value)]));
}
const pin=x=>crypto.createHash('sha256').update(JSON.stringify(sort(x))).digest('hex');
const bundle=()=>[{source:read('stage7/interior/outcome.json'),staged:read('production-maps/intro.andnd'),
 manifest:json('production-maps/intro'),review:json('production-source/intro')},JSON.parse(read('production-maps/landmarks.json'))];
const {prepare}=require('../../campaign/production-source/introductory.cjs');
const raw=read('production-source/introductory-review.json');
const d=A.parse(raw),stream=fs.readFileSync(0,'utf8');
const cold=process.argv.includes('--cold')?JSON.parse(stream):null;
const stamp=cold?cold.stamp:stream.slice(0,64),extensionPin=cold?cold.extensionPin:stream.slice(64);
const extra=read('production-source/introductory-boundaries.json');
const supplementary=A.parse(extra);
function run(){
 const data=bundle(),[source]=data;
 const api=prepare(...data,pin(data),raw,stamp,extra,extensionPin);
 if(cold){
   if(cold.external){
     const {play,ledger,authority}=cold.external;
     const host=api.remote.external(play,ledger,authority);
     const state=host.restore(cold.saved.text,cold.saved.head);
     assert.equal(seal(state),cold.check);
     return {verified:1};
   }
   const host=api.open(cold.config),restored=host.restore(cold.saved);
   assert.equal(seal([restored,host.view(restored),host.controls(restored)]),cold.check);
   return {verified:1};
 }
 const {build}=require('./route-matrix.cjs');
 const plans=build().plans,review=source.review;
 const rules=d.rules,pair=d.actors;
 const area=A.read(source.staged);
 const event=k=>area.events.find(e=>e.id===k);
 const stats={...api.summary,denied:0,casePass:0,caseFail:0,readerPass:0,readerFail:0,
   exactObjectEvents:0,accepted:0,duplicates:0,restores:0,routes:0,changes:0,activeReaderItems:0,
   actorControls:0,secretDenials:0,signalControls:0,objectInspections:0,transfers:0,sourceMutations:0,
   pairedActions:0,coldRestores:0,measuredRooms:0,livePlays:0,runtimeApprovals:0,
   integratedCircuits:0,integratedBoardSteps:0,occupancyAudits:0,leakControls:0};
 let h,s,config;
 const traits=qualified=>({small:qualified,trained:qualified,tools:qualified});
 function reset(i=0,seed=0,qualified=true){
   config={play:'ab'[i].repeat(24),seed,party:{hero:traits(qualified),ally:traits(qualified)}};
   h=api.open(config);s=h.begin();
 }
 function deny(fn){assert.throws(fn);stats.denied++}
 function reject(action,evidence={}){
   const before=h.checkpoint(s);
   deny(()=>h.send(s,h.issue(s,action,evidence)));
   assert.deepEqual(h.checkpoint(s),before);
 }
 function projection(view,controls){
   const actor=s.reader.actor,here=s.reader.at[actor];
   const people=area.people.filter(()=>s.pair===here);
   const accessible=P.options(area,s.reader);
   const visible=people.map(p=>p.name);
   assert.deepEqual(view.speakers,visible);
   const messages=s.contacts.filter(x=>x.actor===actor).map(x=>area.people.find(n=>n.id===x.speaker).text);
   assert.deepEqual(view.messages,messages);
   const wanted=visible.slice();
   for(const x of accessible){
     if(x.verb==='take')wanted.push(area.items.find(v=>v.id===x.id).name);
     if(x.verb==='inspect'&&d.events.some(v=>v.category==='inspect'&&v.id===x.id))wanted.push(x.label);
   }
   assert.deepEqual(controls.map(x=>x.label).sort(),s.onBoard||view.pending||s.reader.ending?[]:wanted.sort());
   assert.equal(view.heard,s.signals.filter(e=>e.audience.includes(actor)).length);
   assert.equal(view.carried,s.objects.filter(o=>o.owner===actor&&o.change!=='destroyed').length);
   assert.equal(view.observations,s.observed[actor].length);
   assert(!JSON.stringify([view,controls]).includes(pair.origin));
 }
 function use(action,proof={}){
   const cmd=h.issue(s,action,proof);
   const next=h.send(s,cmd);
   assert.deepEqual(h.send(next,cmd),next);stats.duplicates++;
   s=next;stats.accepted++;
   projection(h.view(s),h.controls(s));stats.secretDenials++;stats.occupancyAudits++;
 }
 function coldCheck(packet){
   // Some hosts disallow subprocess pipes. Unlink the owner-only descriptor
   // before writing a single byte. Nothing is placed on an argument list.
   const temp=path.join(root,'production-source','introductory-'+crypto.randomUUID());
   const fd=fs.openSync(temp,'wx+',0o600);
   try{
     fs.unlinkSync(temp);
     const bytes=Buffer.from(JSON.stringify({stamp,extensionPin,...packet}));
     assert.equal(fs.writeSync(fd,bytes,0,bytes.length,0),bytes.length);
     const isolated=require('node:child_process').spawnSync(process.execPath,[__filename,'--cold'],{
       stdio:[fd,'ignore','ignore'],timeout:8000
     });
     assert.equal(isolated.status,0);stats.coldRestores++;
   }finally{fs.closeSync(fd)}
 }
 function reopen(){
   const saved=h.checkpoint(s);
   coldCheck({config,saved,check:seal([s,h.view(s),h.controls(s)])});
   const fresh=api.open(config);
   const resumed=fresh.restore(saved);
   assert.deepEqual(resumed,s);
   assert.deepEqual(fresh.view(resumed),h.view(s));
   deny(()=>fresh.restore({...saved,text:saved.text+' '}));
   deny(()=>api.open({...config,seed:config.seed+1}).restore(saved));
   s=resumed;h=fresh;stats.restores++;
 }
 function compareControls(){
   for(const surface of h.controls(s)){
     const object=h.choose(s,surface.key,'object'),label=h.choose(s,surface.key,'label');
     assert.deepEqual(object,label);
     const result=h.send(s,object);
     assert.deepEqual(result,h.send(s,label));stats.pairedActions++;
     deny(()=>h.choose(result,surface.key,'label'));
     deny(()=>h.choose(s,surface.key,'unknown'));
   }
 }
 const command=(verb,id)=>({type:'reader',command:id===undefined?{verb}:{verb,id}});
 const readAction=(verb,id)=>use(command(verb,id));
 const procedure=id=>({type:'procedure',case:id});
 const inspect=object=>({type:'inspect',object});
 const travel=id=>readAction('go',id);
 const current=()=>s.reader.at[s.reader.actor];
 function goto(at){
   const paths=[[current(),[]]],seen=new Set();
   while(paths.length){
     const [k,steps]=paths.shift();
     if(k===at){for(const e of steps)travel(e);return}
     if(seen.has(k))continue;
     seen.add(k);
     for(const e of area.routes.filter(r=>!r.needs?.length)){
       if(e.from===k)paths.push([e.to,steps.concat(e.id)]);
       if(e.to===k)paths.push([e.from,steps.concat(e.id)]);
     }
   }
   assert.fail('Missing test route');
 }
 Object.assign(stats,{tacticalCommands:0,tacticalCold:0,tacticalVictories:0,tacticalLosses:0,
   tacticalWithdrawals:0,tacticalEntries:0,tacticalReturnChecks:0,inventoryDeltas:0,readerTransfers:0});
 const board=operation=>({type:'board',operation});
 const location=review.cases.find(c=>c.id===rules.encounter).place;
 const trials=json('stage7/interior/consequence');
 for(const {snapshot} of trials){
   reset(0,snapshot.board.startSeed,false);
   reject(board('enter'));
   goto(location);reject(board('enter'));
   reset(0,snapshot.board.startSeed,false);
   readAction('group');goto(location);
   use(board('enter'));reject(command('switch'));reject(board('enter'));
   const first=snapshot.board.history[0];
   reject(board('play'),{revision:1,intent:first});
   assert.equal(s.board.revision,0);
   for(const intent of snapshot.board.history){
     const before=s.board;
     const evidence={revision:before.revision,intent};
     use(board('play'),evidence);stats.tacticalCommands++;
     assert.equal(s.board.revision,before.revision+1);
     if(s.board.battle&&!before.battle){
       stats.tacticalEntries++;
       reject(board('leave'));
       assert(!s.reader.cleared);
       assert.deepEqual(h.controls(s),[]);
       reopen();stats.tacticalCold++;
     }
     if(!s.board.battle&&before.battle){
       reject(board('play'),evidence);
       reopen();stats.tacticalCold++;
     }
   }
   assert.deepEqual(s.board,snapshot.board);
   assert.equal(s.uses.filter(x=>x.action===rules.encounter).length,1);
   const disposition=s.board.outcome;
   assert.equal(s.reader.cleared,disposition==='victory');
   if(disposition==='victory'){
     stats.tacticalVictories++;
     const original=snapshot.play.history.find(x=>x.action.verb==='victory');
     assert(original);
     const actual=s.reader.history.filter(x=>x.action.verb==='victory');
     assert.equal(actual.length,1);
     assert.deepEqual(actual[0].audience,original.audience);
     for(const person of ['hero','ally']){
       assert.equal(s.reader.known[person].includes(area.encounter.victoryFact),original.audience.includes(person));
     }
   }else if(disposition==='withdrawal')stats.tacticalWithdrawals++;
   else{assert.equal(disposition,'defeat');stats.tacticalLosses++}
   if(disposition!=='defeat'){
     use(board('leave'));const before=seal(s.board);
     const edge=area.routes.find(e=>!e.needs?.length&&(e.from===location||e.to===location));
     travel(edge.id);travel(edge.id);
     use(board('enter'));assert.equal(seal(s.board),before);use(board('leave'));
     assert.equal(s.reader.history.filter(e=>e.action.verb==='victory').length,disposition==='victory'?1:0);
     reopen();stats.tacticalReturnChecks++;
   }else{
     reject(board('leave'));reject(command('switch'));
     reject(board('play'),{revision:s.board.revision,intent:first});
   }
 }
 assert.equal(stats.tacticalEntries,5);
 assert.equal(stats.tacticalCommands,131);

 for(let i=0;i<2;i++){
   const tactical=trials[i?2:0].snapshot.board;
   reset(i,tactical.startSeed);
   if(i)readAction('switch');
   readAction('group');
   const player=s.reader.actor,other=player==='hero'?'ally':'hero';
   const visited=new Set();
   for(const edge of plans[i].steps){
     assert.equal(current(),edge.from);
     if(!visited.has(edge.from)){
       visited.add(edge.from);
       const place=edge.from;
       compareControls();
       for(const field of ['speakers','messages']){
         const surface=structuredClone(h.view(s));
         surface[field].push('synthetic-forbidden');
         assert.throws(()=>projection(surface,h.controls(s)));stats.leakControls++;
       }
       assert.throws(()=>projection(h.view(s),[...h.controls(s),{label:'synthetic-forbidden'}]));
       stats.leakControls++;
       if(place===location){
         use(board('enter'));
         for(const intent of tactical.history){
           use(board('play'),{revision:s.board.revision,intent});stats.integratedBoardSteps++;
         }
         assert.deepEqual(s.board,tactical);
         assert(s.reader.cleared);
         use(board('leave'));
         reopen();
       }
       if(place===pair.initial){
         for(const actor of pair.members)readAction('talk',actor);
         reject(procedure(pair.wait));
         assert.equal(h.view(s).messages.length,2);
         use(procedure(pair.wait),{persuaded:true});
         reopen();
         assert.equal(h.view(s).speakers.length,0);
         assert.equal(h.controls(s).length,0);
         reject(command('talk',pair.members[0]));
         stats.actorControls+=2;
       }
       if(place===pair.waiting){
         assert.equal(h.view(s).speakers.length,2);
         for(const actor of pair.members)use({type:'contact',speaker:actor});
         use(procedure(pair.leave),{forcedOrAttacked:true});
         assert.equal(h.view(s).speakers.length,0);
         assert.equal(h.controls(s).length,0);
         reject({type:'contact',speaker:pair.members[0]});
         stats.actorControls+=2;
       }
       for(const item of d.items.filter(x=>x.place===place)){
         readAction('take',item.id);
         reject(command('take',item.id));
         assert.equal(s.reader.owners[item.id],player);stats.activeReaderItems++;
         const before=s.transfers.length;
         readAction('give',item.id);reopen();readAction('cancel');
         assert.equal(s.transfers.length,before);
         readAction('give',item.id);readAction('confirm');reject(command('give',item.id));
         assert.equal(s.reader.owners[item.id],other);
         readAction('switch');readAction('give',item.id);readAction('confirm');readAction('switch');
         assert.equal(s.reader.owners[item.id],player);stats.readerTransfers+=2;
         reopen();
       }
       const local=d.objects.filter(o=>o.place===place);
       if(place===rules.inside){
         const child=local.find(o=>o.kind==='collection');
         reject({type:'carry',object:child.id,part:0});
         use({type:'container'});reject({type:'container'});
       }
       for(const obj of local){
         if(['audible','environment'].includes(obj.kind)){
           reject(inspect(obj.id));continue;
         }
         use(inspect(obj.id));stats.objectInspections++;
         const ev=d.events.find(x=>x.category==='inspect'&&[x.target,...x.additional].includes(obj.id));
         if(ev){
           assert(s.reader.known[player].includes(event(ev.id).fact));
           assert(!s.reader.known[other].includes(event(ev.id).fact));
           stats.exactObjectEvents++;
         }
         if(obj.kind==='collection'){
           const total=obj.units??1;
           reject({type:'carry',object:obj.id,part:total});
           for(let part=0;part<total;part++){
             const hold={type:'carry',object:obj.id,part};
             use(hold);reject(hold);
             const transfer={type:'pass',object:obj.id,part};
             use(transfer);reject(transfer);
             readAction('switch');use(transfer);readAction('switch');
             stats.transfers+=2;
           }
         }else reject({type:'carry',object:obj.id,part:0});
       }
       for(const p of d.actions.filter(r=>r.place===place)){
         if(p.method==='inspect'){
           use(procedure(p.id));reject(procedure(p.id));reopen();
           assert(s.observed[player].includes(review.cases.find(c=>c.id===p.id).fact));
         }
         if(['remote','exit','reader'].includes(p.method))reject(procedure(p.id));
         if(p.method==='signal'){
           use(procedure(p.id));assert.deepEqual(s.signals.at(-1).audience,[]);
           stats.signalControls++;
         }
         if(['unlock','study','fit'].includes(p.method)){
           const q=procedure(p.id),before=seal({time:s.elapsed,rolls:s.rolls});
           use(q);reopen();reject(command('switch'));
           use({type:'cancel'});assert.equal(seal({time:s.elapsed,rolls:s.rolls}),before);
           use(q);reject({type:'resolve'},{face:21});
           use({type:'resolve'},{face:1});
           assert.equal(s.rolls.at(-1).success,false);stats.caseFail++;
           use(q);use({type:'resolve'},{face:20});
           assert.equal(s.rolls.at(-1).success,true);stats.casePass++;reopen();
           if(p.method==='study'){
             assert.equal(s.elapsed[player],2*rules.studyMinutes);
             assert(!s.elapsed[other]);reject(q);
           }
           if(p.method==='unlock'){assert(s.openStorage);reject(q)}
           if(p.method==='fit'){
             use({type:'load'},{pounds:rules.limit});
             assert(!s.broken);use({type:'load'},{pounds:rules.limit+1});
             assert(s.broken);reject(q);reject({type:'load'},{pounds:1});
           }
         }
       }
     }
     if(edge.id===rules.concealedRoute&&s.door==='closed'){
       reject(command('go',edge.id));
       reject({type:'door',operation:'pull'});
       readAction('check',rules.doorCase);
       reopen();readAction('cancel');
       assert.equal(s.reader.rolls.length,0);
       readAction('check',rules.doorCase);readAction('confirm');
       assert(s.reader.rolls.at(-1).success);
       reject(command('go',edge.id));
       use({type:'door',operation:'pull'});
       reject(command('go',edge.id));
       use({type:'door',operation:'release'});
       reject(command('go',edge.id));
       use({type:'door',operation:'pull'});
       reject({type:'door',operation:'prop'});
       use({type:'door',operation:'prop'},{supported:true});
     }
     travel(edge.id);stats.routes++;
     if(edge.to===rules.inside)reject({type:'door',operation:'release'});
     assert.equal(current(),edge.to);
     assert.equal(s.reader.at[other],edge.to);
     if(edge.id===rules.concealedRoute&&edge.to!==rules.inside){
       use({type:'door',operation:'release'});assert.equal(s.door,'closed');
     }
   }
   assert.equal(visited.size,16);
   assert.equal(s.reader.history.filter(x=>x.action.verb==='victory').length,1);
   assert.equal(s.board.outcome,'victory');stats.integratedCircuits++;
   assert.equal(current(),pair.initial);
   assert(s.objects.every(o=>o.owner===player&&o.change===d.objects.find(x=>x.id===o.id).state));
   assert.equal(s.objects.length,14);
   assert.equal(new Set(s.objects.map(o=>o.unit)).size,14);
   assert.equal(s.transfers.length,54);
   assert.equal(new Set(s.transfers.map(o=>o.unit)).size,18);
   for(const o of s.objects){
     const delta=s.transfers.filter(r=>r.unit===o.unit);
     assert.deepEqual(delta.map(r=>[r.from,r.to]),[
       [d.objects.find(x=>x.id===o.id).place,player],[player,other],[other,player]]);
   }
   stats.changes+=s.objects.length;
   for(const o of s.objects){
     const handoff={type:'pass',object:o.id,part:o.index};
     if(o.change==='aged-intact'){
       use(handoff);reject(handoff);readAction('switch');use(handoff);readAction('switch');
       stats.transfers+=2;
     }else reject(handoff);
   }
   stats.inventoryDeltas+=s.transfers.length;
   assert.equal(s.contacts.length,4);
   readAction('switch');assert.deepEqual(h.view(s).messages,[]);
   assert(!s.observed[other].length);
   readAction('switch');reopen();
   const transitions=s.uses.length;
   travel(rules.houseExit);travel(rules.houseExit);
   assert.equal(s.uses.length,transitions);
   assert.equal(h.view(s).speakers.length,0);
   reject(command('talk',pair.members[0]));
   reopen();
 }
 for(const p of d.actions.filter(r=>r.method==='reader'&&event(r.id).on==='check')){
   const seen=new Set();
   for(let seed=0;seed<50&&seen.size<2;seed++){
     reset(0,seed);goto(p.place);
     readAction('check',p.id);readAction('confirm');
     const result=s.reader.rolls.at(-1);
     assert.equal(result.success,result.value+result.add>=event(p.id).dc);
     assert.equal(s.reader.known.hero.includes(event(p.id).fact),result.success);
     assert(!s.reader.known.ally.includes(event(p.id).fact));
     reject(command('check',p.id));
     if(!seen.has(result.success)){
       seen.add(result.success);stats[result.success?'readerPass':'readerFail']++;reopen();
     }
   }
   assert.equal(seen.size,2);
 }
 for(const op of d.actions.filter(x=>['fit','unlock'].includes(x.method))){
   reset(0,0,false);goto(op.place);
   reject(procedure(op.id));assert(!s.pending);
 }
 reset();
 const control=d.actions.find(x=>x.method==='signal');
 const receiver=d.objects.find(x=>x.id===rules.receiver);
 goto(receiver.place);readAction('switch');goto(control.place);
 use(procedure(control.id));
 assert.deepEqual(s.signals.at(-1).audience,['hero']);
 const prior=h.view(s).heard;
 readAction('switch');assert(h.view(s).heard>=1);stats.signalControls++;
 readAction('switch');assert.equal(h.view(s).heard,prior);reopen();
 reset();
 reject(procedure(pair.leave));use(procedure(pair.leave),{forcedOrAttacked:true});
 reject(procedure(pair.wait),{persuaded:true});assert.equal(s.pair,null);
 for(const mutate of [
   x=>x.events.pop(),x=>x.actors.members.pop(),x=>x.objects[0].place=x.objects[1].place,
   x=>x.objects.pop(),x=>x.secrets.find(s=>s.scope==='author-only').scope='actor',
   x=>x.events.find(e=>e.category==='inspect').target='foreign',
   x=>x.items[0].place='unknown',x=>x.rules.limit=-1,x=>x.revision='wrong',
   x=>x.authority='active']){
   const y=structuredClone(d);mutate(y);
   const body=JSON.stringify(y),digest=crypto.createHash('sha256').update(body).digest('hex');
   deny(()=>prepare(...data,pin(data),body,stamp,extra,extensionPin));
   const changed=JSON.stringify({...supplementary,parent:digest});
   deny(()=>prepare(...data,pin(data),body,digest,changed,crypto.createHash('sha256').update(changed).digest('hex')));stats.sourceMutations++;
 }
 Object.assign(stats,{externalCases:0,externalCold:0,externalDenials:0,physicalCrossingsGranted:0});
 const lower=supplementary.passage.edge.start,upper=supplementary.passage.edge.end;
 const target=supplementary.encounter.edge.end,limit=supplementary.encounter.range;
 function externalTrial(scenario){
   const play='external-fixture';
   const ledger=scenario.map(([endpoint,kind,actor,value],revision)=>({
      play,request:'observation'+revision,revision,endpoint,kind,actor,value:value??null}));
   const authority=seal([api.remote.basis,play,ledger]);
   const host=api.remote.external(play,ledger,authority);
   let record=host.start();
   const before=stats.denied;
   deny(()=>api.remote.external('other',ledger,authority));
   deny(()=>api.remote.external(play,ledger.concat(ledger[0]),authority));
   for(const frame of ledger){
     const {request,revision,actor,kind}=frame;
     const action={request,revision,actor,kind};
     deny(()=>host.send(record,{...action,actor:actor==='hero'?'ally':'hero'}));
     deny(()=>host.send(record,{...action,endpoint:upper}));
     deny(()=>host.send(record,{...action,revision:revision+1}));
     record=host.send(record,action);
     assert.deepEqual(host.send(record,action),record);
     const proof=host.checkpoint(record);
     deny(()=>host.restore(proof.text+' ',proof.head));
     coldCheck({external:{play,ledger,authority},saved:proof,check:seal(record)});
     stats.externalCold++;
     assert.equal(record.entries.at(-1).result.committed,false);
   }
   stats.externalDenials+=stats.denied-before;stats.externalCases++;
   return record;
 }
 const passage=externalTrial([[lower,'inspect','hero'],[lower,'unbolt','hero'],[lower,'push','hero'],
   [lower,'return','hero'],[upper,'return','hero']]);
 assert.deepEqual(passage.known,['hero']);
 assert(!passage.bolted&&passage.open&&!passage.activated);
 assert(passage.entries.slice(-2).every(x=>x.result.eligible));
 assert(!externalTrial([[target,'approach','hero',limit+1]]).activated);
 assert(externalTrial([[target,'approach','ally',limit]]).activated);
 assert(externalTrial([[target,'approach','hero',limit-1]]).activated);
 assert(externalTrial([[target,'damage','hero',1]]).activated);
 for(const vector of [
   [[upper,'inspect']],[[upper,'unbolt']],[[upper,'push']],[[lower,'push']],[[lower,'return']],
   [[lower,'inspect'],[upper,'unbolt']],[[lower,'inspect'],[lower,'unbolt'],[upper,'push']],
   [[lower,'inspect'],[lower,'unbolt'],[lower,'push'],[upper,'return',null,'ally']],
   [[target,'approach',limit],[target,'damage',1]],[[lower,'damage',1]],[[target,'push']]]){
    const play='negative';
    const frames=vector.map(([endpoint,kind,value,actor],revision)=>({play,kind,endpoint,actor:actor??'hero',
      request:'item'+revision,revision,value:value??null}));
    const host=api.remote.external(play,frames,seal([api.remote.basis,play,frames]));
    let state=host.start();
    const intent=({actor,kind,request,revision})=>({actor,kind,request,revision});
    for(const e of frames.slice(0,-1))state=host.send(state,intent(e));
    const snapshot=host.checkpoint(state);
    deny(()=>host.send(state,intent(frames.at(-1))));stats.externalDenials++;
    assert.deepEqual(host.checkpoint(state),snapshot);
 }
 for(const change of [
   x=>x.groups.pop(),x=>x.groups.push(x.groups[0]),
   x=>x.groups.find(g=>g.members.length>1).members.pop(),
   x=>x.passage.edge.distanceFt=1,x=>x.passage.edge.twoWay=false,
   x=>x.encounter.edge.end=x.passage.edge.end,x=>x.encounter.range=0]){
   const clone=structuredClone(supplementary);change(clone);
   const body=JSON.stringify(clone),pin2=crypto.createHash('sha256').update(body).digest('hex');
   deny(()=>prepare(...data,pin(data),raw,stamp,body,pin2));
   stats.sourceMutations++;
 }

 return stats;
}
try{console.log(JSON.stringify(run()))}
catch(e){
 const loc=String(e.stack).match(/introductory\.cjs:\d+:/g);console.error(loc?.join(','));process.exitCode=1;
}
