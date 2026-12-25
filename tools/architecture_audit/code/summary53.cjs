'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),sha=p=>require('node:crypto').createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const dir='private/architecture-audit/5.3/code/',read=p=>JSON.parse(fs.readFileSync(p)),write=(name,o)=>fs.writeFileSync(dir+name+'.json',JSON.stringify(o,null,2)+'\n');
const files={},states={};
for(const label of 'e7 inside camp tale fight combat-ward won return portico pair-fight pair-won pair-return pair-portico'.split(' ')){
 const file=dir+label+'.json',data=read(file).data,{revision,snapshot}=data.local,s=snapshot.state.play;
 A.equal(data.queue.length,revision+1);A.equal(s.history.length,revision);A.equal(s.history.filter(row=>row.worldRevision).length,1);
 A.deepEqual(s.partyBuild,states.e7?.partyBuild??s.partyBuild);
 for(const actor of Object.keys(s.sheets))for(const prop of ['cls','picks','inventory','level','skills','subclass','scores','cantrips','prepared','learned']){
   if(states.e7)A.deepEqual(s.sheets[actor][prop],states.e7.sheets[actor][prop],label+' '+prop);
 }
 files[label]={sha256:sha(file),revision,queue:data.queue.length,alive:Object.values(s.members).filter(m=>m.status==='alive').length,psi:s.sheets.hero.resources.psi,clock:s.clock};
 states[label]=s;
}
for(const [route,labels] of [['portico','e7 inside camp tale fight combat-ward won return'],['pair-portico','e7 inside camp tale pair-fight pair-won pair-return']]){
 const end=states[route];
 for(const name of labels.split(' '))A.deepEqual(states[name].history,end.history.slice(0,states[name].revision));
 A(end.cleared['enc-insult']&&!end.fight&&!end.pending);
 A(Object.values(end.members).filter(a=>a.status==='alive').every(a=>a.place==='porch'));
}
A.equal(files.portico.alive,1);A.equal(files['pair-portico'].alive,2);
A.deepEqual(['inside','camp','combat-ward','won','portico'].map(id=>files[id].psi),[4,3,3,2,2]);
const pack=read('campaign/adventures/pool-road-preview/pack.json');
const tables=read('private/architecture-audit/4.1/inert.json').tables;
const paths=['dm-house43','dm-house-crossings43','dm-house-rooms43','dm-house-events43','dm-house-incidents43','combat-space','encounter-placement','encounter-projection','session-desktop40','room-house43','room-walk','shared-world/index','shared-world/projection','shared-world/data','terrain53'].map(p=>'campaign/'+p+'.cjs').concat('campaign/shared-world/declarations.json',['prior','controls','journey','vertical','summary'].map(n=>'tools/architecture_audit/code/'+n+'53.cjs'));
write('remaining54',{pending:'5.2 and 5.3 acceptance',catalog:{areas:pack.areas.length,links:pack.links.length,npcs:pack.npcs.length,events:pack.events.length,checksAndEffects:pack.gameplay.actions.length,encounters:pack.encounters.length},required:[
 'Reconcile all 27 findings and 541 distinct affected checks against post-change consumers, new data-only pack and negative gates.',
 'Test remaining interiors, contacts, item grants, rule checks and non-route effects. Verify unexercised classes, spells, party sizes, combat and trigger availability through shared owners.',
 'Recover Mine as independent start from original manifest, inert tables and water puzzle data. Review six authored areas, encounter variants, equipment, missing stats, consequences, two old save fixtures, credits and migration. No invented road connection.',
 'Audit full historical replay, prior readers, backup recovery and interrupted migration. tests/offline-sync-recovery.cjs:46 draft:null remains incompatible. Keep explicit hold until edition-aware recovery.',
 'Require phone visual controls and packaging on each repaired consumer before release gates.'
 ],mineTables:Object.fromEntries(Object.entries(tables).map(([name,value])=>[name,Object.keys(value).length]))});
const clock=read(dir+'clock.json'),baseline=read(dir+'first-clock/example.json');
A.deepEqual(files,baseline.files);
const changed=Object.keys(baseline.pins).filter(p=>p.startsWith('campaign/')&&baseline.pins[p]!==sha(p));
const delta={prior:sha(dir+'first-clock/example.json'),changed,clock:sha(dir+'clock.json'),
 checked:clock.movement.length,unchangedHistory:true,
 scope:'Reused sealed histories. Rechecked actor at-site eligibility, pending and reverse, prior resolved and unresolved crossings, 320/390 direct taps, fresh and repeated crossing, ordinary stride and Stop. Lit timing predates display-only extension of unlit flag to sparse frames. Separate UI review for darkness.'};
write('example',{delta,scope:'5.3 runtime component only; visual and migration evidence joined separately by coordinator',files,excluded:['pair-combat-ward.json belongs to an earlier trial branch'],pins:Object.fromEntries(paths.map(p=>[p,sha(p)])),controls:read(dir+'controls.json'),prior:read(dir+'resolved.json'),exactBuildAndInventory:true,matchedHistoryPrefixes:true,sourceTimeSeconds:pack.links.filter(q=>/^leg-/.test(q.id)).reduce((n,q)=>n+q.cost,0),remaining:sha(dir+'remaining54.json')});
