'use strict';
// An enrolled playtest is a decision on a specific existing installation,
// signed package, and matched local reader. There is no request flag for it.
const fs=require('node:fs'),path=require('node:path');
const {hash,check,key}=require('./policy.cjs');
const unit='campaign/andnd-zerotier.service';
const proofDir='private/release159/review/';
const predecessor='3b1ad02595b70876d1449a4c5f976226400fc29b9aa5d7b99e9e1e5017da9a1e';
const filename='ANDND-0.159.apk';
function verify(stage,q,{pins,read,root,fingerprint}){
 const json=p=>JSON.parse(read(p));
 function pinned(p,h){
   const bytes=read(p);
   check(key(h)&&hash(bytes)===h,'Changed reviewed input '+p);
   return bytes;
 }
 function reviewed(name,digest){
   const x=JSON.parse(pinned(proofDir+name+'.json',digest));
   check(x.approved===true&&x.scope==='enrolled-159'&&x.reviewer==='chat1'&&
      x.author!==x.reviewer&&x.reason&&x.author,'Independent playtest review missing');
   return x;
 }
 const plan=reviewed('build',pins.enrolled);
 const {from,to}=plan;
 check(from==='release157a'&&to==='release159a'&&plan.predecessor===predecessor,'Unexpected reader transition');
 const man=read('android/AndroidManifest.xml').toString();
 check(man.includes('package="io.joey.briarwick" android:versionCode="159" android:versionName="0.159"'),'Different app identity');
 const selected=hash(read(unit))===plan.selected;
 // Permit exactly one reviewed deployment path substitution, no other source drift.
 const inputs=fingerprint(files=>{
   check(files[unit]===plan.before||files[unit]===plan.selected,'Unexpected service definition');
   files[unit]=plan.before;
 });
 check(key(plan.inputs)&&inputs===plan.inputs,'Changed reviewed playtest sources');
 for(const [p,h] of Object.entries(plan.proofs))pinned(p,h);
 const integrated='private/release159/integration.json';
 const journey=JSON.parse(pinned(integrated,plan.proofs[integrated]));
 const evidence=Object.entries(journey.proofs);
 check(evidence.length>0&&journey.panned===true&&journey.restored===true&&
   [320,390].every(w=>journey.widths.includes(w)),'Missing panned walk, restoration or visual evidence');
 for(const [p,h] of evidence)pinned(p,h);
 const catalogFile='private/release159/desktop/candidate.json';
 const catalog=JSON.parse(pinned(catalogFile,plan.proofs[catalogFile]));
 const checkFile='private/release159/desktop/check.json';
 const desktop=JSON.parse(pinned(checkFile,plan.proofs[checkFile]));
 check(desktop.queuedToSynced&&desktop.coldSynced&&desktop.priorReaderInitialStamp&&
     desktop.retained===from&&desktop.retainedFiles===70&&desktop.retainedQueue>0&&desktop.priorFiles===69&&desktop.currentFiles===70&&desktop.desktopCompared===20,'Reader upgrade unverified');
 const deltaFile='private/release159/delta.json';
 const delta=JSON.parse(pinned(deltaFile,plan.proofs[deltaFile]));
 const map=desktop.artifacts;
 const last=JSON.parse(pinned('private/release158/review/signed.json',
    'e8b0ac3e4c9519372c34f814369aed8c33979beec15b0e043bd649d5f5d2ea00'));
 const prior=JSON.parse(pinned('private/release158/review/build.json',last.build));
 const previous='private/release158/desktop/candidate.json';
 const old=JSON.parse(pinned(previous,prior.proofs[previous]));
 check(last.apk===predecessor&&last.desktop===delta.prior.desktop&&last.html===delta.prior['ANDND-Play.html']&&
       last.worker===delta.prior['house-worker.js']&&last.desktop===hash(JSON.stringify(old.inventory))&&
       delta.prior.runtime===old.artifacts.runtime&&delta.prior.generation===map.generation,'Unexpected baseline');
 const changed=Object.keys(old.inventory).filter(k=>catalog.inventory[k]!==old.inventory[k]);
 check(changed.length>0&&JSON.stringify(changed)===JSON.stringify(delta.changes)&&
       Object.keys(old.inventory).length===Object.keys(catalog.inventory).length&&
       changed.every(k=>key(delta.files[k])&&delta.files[k]===catalog.inventory[k]),'Different reader delta');
 for(const [file,pin] of Object.entries(delta.files))pinned(file,pin);
 for(const k of ['desktop','generation','runtime','house-worker.js','ANDND-Play.html'])
   check(key(map[k])&&map[k]===catalog.artifacts[k]&&map[k]===delta.artifacts[k],'Different reviewed rules or content');
 check(journey.html===map['ANDND-Play.html']&&journey.worker===map['house-worker.js'],
      'Unverified panned waypoint');
 check(map.generation==='0e76db15537d6b016ed69d1f6c62aa957782e179e62079287c4b3e09ce648cb3'&&
       desktop.priorJournal==='4d1b9e29482f5196abf0a90f22855d5c3872694cfe58d19f9fa596e08f6e7852','Different installed pack');
 check(plan.html===map['ANDND-Play.html']&&key(plan.html)&&plan.worker===journey.worker,'Unreviewed app assets');
 check(plan.checkedSave&&plan.proofs[plan.checkedSave]&&plan.proofs['private/recovery-146/barovia159pre/manifest.json'],
       'Missing upgrade or rescue evidence');
 const saved=json(plan.checkedSave);
 check(saved.html===plan.html&&saved.worker===plan.worker&&saved.generation===map.generation&&
      saved.journalGeneration===desktop.priorJournal&&saved.verifiedCopies===2&&saved.queued>0&&
      saved.priorLogGroups>0&&saved.labels.includes('Enter Death House'),'Different save upgrade');
 check(plan.proofs['tools/release159/desktop.cjs']&&plan.proofs['tools/release159/save.cjs']&&
       ['tools/release159/delta.cjs','tests/release-audit.py','tests/quest-bundle.cjs','tests/movement-ownership.cjs',
        'tools/release159/review.cjs','tools/release159/signed.py','tests/open-world-journey.cjs','tests/open-world-restore.cjs']
       .every(p=>plan.proofs[p]),'Missing review inputs');
 const target='private/zerotier44/'+to+'/';
 if(['package','select','publish'].includes(stage)){
   pinned('ANDND-Play.html',plan.html);
   const expected=catalog.inventory;
   check(hash(JSON.stringify(expected))===map.desktop,'Changed reader inventory');
   const seen=new Set();
   function walk(dir){
     for(const e of fs.readdirSync(path.join(root,target,dir),{withFileTypes:true})){
       const id=dir+e.name;
       if(e.isDirectory()){walk(id+'/');continue}
       check(e.isFile()&&Object.hasOwn(expected,id),'Unexpected desktop entry '+id);
       pinned(target+id,expected[id]);seen.add(id);
     }
   }
   walk('');
   check(seen.size===desktop.files&&seen.size===Object.keys(expected).length,'Incomplete desktop');
 }
 if(['stage','select'].includes(stage)){
   check(!selected&&q.from===from&&q.to===to&&Object.keys(q).length===2,'Different reader selection');
 }
 if(stage==='select'||stage==='publish'){
   const signed=reviewed('signed',pins.enrolledSigned);
   check(signed.build===pins.enrolled&&signed.html===plan.html&&signed.worker===plan.worker&&
         signed.desktop===map.desktop&&signed.dex===last.dex&&signed.previous===predecessor,'Different signing review');
   pinned(filename,signed.apk);
   const current=json('private/zerotier44/updates/latest.json');
   check((current.code===158&&current.sha256===predecessor)||(stage==='publish'&&
         current.code===159&&current.sha256===signed.apk),'Feed changed during review');
   if(stage==='publish')check(selected&&q.file===filename&&q.sha===signed.apk,'Unapproved release or reader');
 }
}
module.exports={verify,catalog:'private/release159/desktop/candidate.json'};
