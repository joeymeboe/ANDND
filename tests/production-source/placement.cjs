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
function run(){
 const original=bundle(),fingerprint=pin(original),[inputs,marks]=original;
 const {review,manifest}=inputs;
 const area=A.read(inputs.staged);
 const registry=compile(inputs,marks,fingerprint);
 const {catalog,owner,examine}=registry;
 const {anchors,rows,scope}=catalog;
 const stats={anchors:anchors.length,keyed:0,nameOnly:0,records:rows.length,
   roles:0,objects:0,secrets:0,events:0,cases:0,people:0,items:0,encounters:0,
   exactSecretConditions:0,unresolvedSecrets:0,readerSecretLinks:0,controlledRoutes:0,
   objectSpellingOnly:0,checkedReaderProcedures:0,caseRequirements:0,
   speakerBindings:0,readerRequirements:0,readerEligibility:0,readerRefusals:0,
   exhaustedChecks:0,earnedFactRefusals:0,duplicateAcquisitionsRefused:0,absentSpeakerRefusals:0,
   matchedGates:0,missingGates:0,closedWithoutGates:0,wrongAnchorRefusals:0,
   gateRefusals:0,inputRefusals:0,snapshotRefusals:0,replays:0,measuredPlacements:0,
   activations:0,approvedPlacements:0,livePlays:0};
 function reject(kind,fn){
   assert.throws(fn);
   stats[kind]++;
 }
 const find=(kind,place,id)=>rows.find(x=>x.handle===owner(kind,place,id));
 const ids=new Set();
 const groups=['roles','objects','secrets','events','cases','people','items','encounters'];
 assert.equal(anchors.length,16);
 assert.equal(new Set(anchors.map(a=>a.handle)).size,16);
 assert.equal(new Set(rows.map(r=>r.handle)).size,rows.length);
 assert.equal(catalog.authority,'review-only');
 assert.equal(catalog.basis,fingerprint);
 assert(Object.isFrozen(catalog));
 for(const p of review.places){
   const model=manifest.places.find(place=>place.id===p.id);
   const registered=marks.bindings.find(m=>m.id===p.id);
   const anchor=anchors.find(a=>a.staging===seal(model));
   assert(anchor&&anchor.registration===pin(registered));
   assert.equal(registered.floor,p.floor);
   assert.equal(registered.roomMetric,false);
   assert.equal(registered.sourceKey,p.mapKey);
   assert.equal(anchor.mapping,p.mapKey?'key':'name');
   stats[p.mapKey?'keyed':'nameOnly']++;
   for(const kind of groups)for(const id of p[kind]){
     stats[kind]++;
     const r=find(kind,p.id,id);
     assert(!ids.has(r.handle));ids.add(r.handle);
     assert.equal(r.kind,kind);
     assert.equal(r.authority,'review-only');
     assert.equal(r.owner,anchor.handle);
     assert.equal(r.initialHolder,kind==='items'?r.owner:null);
     assert(!('at' in r||'cell' in r||'position' in r||'visible' in r||'grant' in r));
     assert(Object.isFrozen(r)&&Object.isFrozen(r.gates));
     assert.equal(r.handle,seal([scope,'record',kind,p.id,id]));
     const frame={scope,handle:r.handle,owner:r.owner,supplied:r.gates.slice()};
     const result=examine(frame);
     assert(!result.activation);
     if(r.gates.length){
       assert(result.complete);stats.matchedGates++;
       for(const gate of frame.supplied){
         const trial=examine({...frame,supplied:r.gates.filter(x=>x!==gate)});
         assert(!trial.activation&&!trial.complete);
         stats.missingGates++;
       }
       reject('gateRefusals',()=>examine({...frame,supplied:r.gates.concat(r.gates[0])}));
     }else{
       assert(!result.complete);stats.closedWithoutGates++;
     }
     reject('gateRefusals',()=>examine({...frame,supplied:['unknown']}));
     reject('gateRefusals',()=>examine({...frame,scope:'foreign'}));
     reject('wrongAnchorRefusals',()=>examine({...frame,owner:anchors.find(x=>x.handle!==r.owner).handle}));
     if(kind==='cases'){
       const c=review.cases.find(x=>x.id===id);
       assert.equal(c.place,p.id);
       assert.deepEqual(r.gates,c.all.map(k=>seal([scope,'condition',r.handle,k])));
       stats.caseRequirements+=c.all.length;
       assert.equal(r.threshold,c.check?seal([scope,'test',c.check]):null);
       const reader=area.events.find(x=>x.id===id);
       if(reader){
         stats.checkedReaderProcedures++;
         const event=find('events',p.id,id);
         assert.deepEqual(r.related,[event.handle]);
         assert.deepEqual(event.related,[r.handle]);
         assert.equal(reader.fact,c.fact);
         assert.deepEqual(r.facts,event.facts);
         assert.notEqual(r.handle,event.handle);
       }else assert.equal(r.related.length,0);
     }
     if(kind==='roles'||kind==='objects'){
       assert(!r.related.length&&!r.facts.length&&!r.gates.length&&!r.speaker);
       const events=area.events.filter(e=>p.events.includes(e.id)&&(e.id===id||e.fact===id));
       assert.deepEqual(r.uncertain.slice().sort(),events.map(e=>owner('events',p.id,e.id)).sort());
       assert.equal(r.disposition,events.length?'spelling-only':'unresolved');
       if(kind==='objects'&&events.length)stats.objectSpellingOnly++;
     }
     if(kind==='secrets'){
       const expected=review.cases.filter(c=>c.place===p.id&&c.fact===id);
       const matching=area.events.filter(e=>e.at===p.id&&e.fact===id);
       if(expected.length===1){
         const c=find('cases',p.id,expected[0].id);
         assert.deepEqual(r.gates,c.gates);
         assert.deepEqual(r.related,[c.handle,...matching.map(e=>owner('events',p.id,e.id))]);
         stats.readerSecretLinks+=matching.length;
         stats.exactSecretConditions++;
       }else{
         assert(!r.related.length&&!r.gates.length&&!r.facts.length);
         stats.unresolvedSecrets++;
       }
       const routes=area.routes.filter(e=>(e.needs||[]).includes(id));
       assert.deepEqual(r.routes.slice().sort(),routes.map(e=>seal([scope,'route',e.id])).sort());
       stats.controlledRoutes+=routes.length;
     }
     if(kind==='items'||kind==='people'){
       assert.equal(area[kind].find(t=>t.id===id).at,p.id);
       assert.equal(r.disposition,'reader-source');
       const state=P.create(area,{play:'inventory',seed:5,rng:2});
       const action=()=>P.options(area,state).some(x=>x.id===id&&x.verb===(kind==='items'?'take':'talk'));
       state.at.hero=p.id;
       assert(action());
       if(kind==='items'){
         state.owners[id]='ally';
         assert(!action());stats.duplicateAcquisitionsRefused++;
       }else{
         state.at.hero=area.places.find(x=>x.id!==p.id).id;
         assert(!action());stats.absentSpeakerRefusals++;
       }
     }
     if(kind==='events'){
       const ev=area.events.find(e=>e.id===id);
       const requires=ev.needs||[];
       assert.equal(r.proof,seal([scope,'event',ev]));
       assert.deepEqual(r.gates,requires.map(k=>seal([scope,'fact',k])));
       stats.readerRequirements+=requires.length;
       if(ev.person){
         assert.equal(r.speaker,owner('people',p.id,ev.person));
         stats.speakerBindings++;
       }else assert.equal(ev.at,p.id);
       // Isolated location probes. They never send a command or learn a fact.
       const state=P.create(area,{play:'placement',seed:3,rng:2});
       state.at.hero=p.id;
       const [q,t]=model.party[0];state.positions.hero={q,r:t};
       const visible=known=>{
         const probe=structuredClone(state);probe.known.hero=known;
         return P.options(area,probe).some(x=>x.id===(ev.person??ev.id)&&x.verb===ev.on);
       };
       assert(visible(requires));stats.readerEligibility++;
       for(const k of requires){
         assert(!visible(requires.filter(f=>f!==k)));
         stats.readerRefusals++;
       }
       if(ev.fact&&!ev.person){
         assert(!visible([...requires,ev.fact]));stats.earnedFactRefusals++;
       }
       if(ev.on==='check'){
         state.attempts.push('hero/'+ev.id);
         assert(!visible(requires));stats.exhaustedChecks++;
       }
     }
   }
 }
 assert.equal(ids.size,rows.length);
 assert.deepEqual(groups.map(k=>stats[k]),[2,28,9,23,17,2,4,1]);
 assert.equal(stats.caseRequirements,22);
 assert.equal(stats.readerRequirements,10);
 assert.equal(stats.exactSecretConditions,8);
 assert.equal(stats.objectSpellingOnly,4);
 assert.equal(stats.unresolvedSecrets,1);
 assert.equal(stats.readerSecretLinks,5);
 assert.equal(stats.checkedReaderProcedures,5);
 // Fresh loads and alternate key orders give exactly the same bindings.
 for(const fresh of [bundle(),sort(bundle())]){
   const result=compile(...fresh,fingerprint);
   assert.deepEqual(catalog,result.catalog);
   assert.equal(registry.verify(JSON.parse(JSON.stringify(result.catalog))),catalog);
   stats.replays++;
 }
 for(const change of [
   c=>c.authority='active',c=>c.rows.pop(),c=>c.rows.push(c.rows[0]),c=>c.scope='different',
   c=>c.rows[0].owner=c.anchors.find(a=>a.handle!==c.rows[0].owner).handle,
   c=>c.rows.find(r=>r.kind==='items').initialHolder=null,
   c=>c.rows.find(r=>r.gates.length).gates.pop(),
   c=>c.rows.find(r=>r.uncertain.length).uncertain.pop(),
   c=>c.rows.find(r=>r.kind==='secrets').disposition='active',
   c=>c.anchors[0].geometry=[0,0],c=>c.restrictions='none',
   c=>c.rows.find(r=>r.speaker).speaker=null]){
   const bad=structuredClone(catalog);change(bad);
   reject('snapshotRefusals',()=>registry.verify(bad));
 }
 for(const change of [
   ([x])=>x.source+=' ',([x])=>x.staged+=' ',
   ([x])=>x.review.authority='approved',
   ([x])=>x.review.places.find(p=>p.objects.length).objects.pop(),
   ([x])=>x.review.places.find(p=>p.roles.length).roles.push('extra'),
   ([x])=>x.review.places.find(p=>p.secrets.length).secrets.pop(),
   ([x])=>x.review.cases[0].all.pop(),
   ([x])=>x.review.events[0].fact='unknown',
   ([x])=>x.review.unsupported.pop(),
   ([x])=>x.manifest.places[0].party.reverse(),
   ([,m])=>m.bindings[0].roomMetric=true,
   ([,m])=>m.bindings[0].sourceKey='unknown']){
   const test=structuredClone(original);change(test);
   reject('inputRefusals',()=>compile(...test,fingerprint));
 }
 // Internal conflicts remain invalid even if a new packet is sealed.
 for(const change of [
   x=>x.manifest.places[0].level++,
   x=>x.review.places.find(p=>p.secrets.length).secrets.push(x.review.places.find(p=>p.secrets.length).secrets[0]),
   x=>x.review.places.find(p=>!p.roles.length).roles.push(x.review.places.find(p=>p.roles.length).roles[0]),
   x=>x.review.cases[0].all.push(x.review.cases[0].all[0]),
   x=>x.review.cases.find(c=>x.review.events.some(e=>e.id===c.id)).fact='conflict',
   x=>x.review.places[0].anchor='conflict']){
   const test=structuredClone(original),x=test[0];change(x);
   const {revision,...body}=x.review;
   const wire=A.canonical(body).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))+'\n';
   x.review.revision=crypto.createHash('sha256').update(wire).digest('hex');
   reject('inputRefusals',()=>compile(...test,pin(test)));
 }
 assert.equal(fingerprint,pin(original));
 assert(Object.values(stats).every(v=>Number.isInteger(v)&&v>=0));
 return stats;
}
try{console.log(JSON.stringify(run()))}
catch(e){
 const location=String(e.stack).match(/placement\.cjs:\d+:/g);
 console.error('Placement verification failed '+(location?.join(',')??''));
 process.exitCode=1;
}
