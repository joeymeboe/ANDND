'use strict';
// Static join only, no stage enumeration and no test discovery by execution.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sha=data=>require('node:crypto').createHash('sha256').update(data).digest('hex');
const base=path.resolve(__dirname,'../../..'),evidence='private/architecture-audit/',out=evidence+'5.3/inventory/';
const read=name=>{const file=path.join(base,name);assert.equal(fs.realpathSync(file),file);return fs.readFileSync(file)};
const json=name=>JSON.parse(read(name));
const save=(name,data)=>fs.writeFileSync(path.join(base,out,name),JSON.stringify(data,null,2)+'\n');
const previous=evidence+'5.1/reader-review.json',affected=evidence+'4.4/breakage-final.json';
const before=json(previous),failure=json(affected),recovery=json(out+'recovery.json');
assert(recovery.raced&&recovery.resumed&&recovery.missingHeld&&recovery.queueAtEnd===0&&recovery.chunks===445);
assert.equal(sha(read('campaign/offline/runtime/reader41.json')),'2c30b3a51b8c652f63eae430895d4f069c2c4daf46afbd7311afefbaa7bcbfc1');
const prefix='campaign/offline/',implementation=['worker.js','build-worker.cjs','pack/compile.cjs','pack/format.cjs','pack/worker.cjs','pack/read.cjs','pack/install.js','runtime/entry.cjs','runtime/bundle.cjs','runtime/reader41.json','runtime/reader53.json','sync/engine.cjs','sync/desktop.cjs'].map(v=>prefix+v)
 .concat(['game/build.cjs','game/house-offline.js','campaign/catalog66/index.cjs','campaign/shared-world/data.cjs']);
const backlog=json(out+'backlog.json');
assert(backlog.restart&&backlog.exact&&backlog.visible&&backlog.current&&backlog.actors===2&&backlog.maxRequest<65536);
const checks=['backlog53','fixture53','recovery53','pending53','pin53','coverage53'].map(n=>'tools/architecture_audit/journey/'+n+'.cjs');
const digests=list=>Object.fromEntries(list.map(k=>[k,sha(read(k))]));
const r41=json(prefix+'runtime/reader41.json'),r53=json(prefix+'runtime/reader53.json');
const B=require('../../../campaign/offline/runtime/bundle.cjs');
const ids=[...new Set([...Object.keys(r41),...Object.keys(r53)])];
for(const id of ids)B.reviewedSource(id);
const g=B.graph();
assert(!g.sources.has('campaign/shared-world/data.cjs'));
assert(g.sources.has('campaign/shared-world/index.cjs'));
save('scope.json',{task:'5.3',status:'scoped evidence pending independent acceptance',recovery,
 pins:digests([...implementation,...checks,out+'recovery.json',out+'prior.json',out+'backlog.json','tests/offline-pack-install.cjs']),
 backlog,reviewed:ids.length,unchangedLedger:Object.keys(r41).length,overrides:Object.values(r53).filter(p=>p.before).length,
 additions:Object.values(r53).filter(p=>!p.before).length,modules:g.sources.size,
 nonembedded:'Data module substituted by validated pack adapter. Hidden source, raw samples and checkpoint excluded from public receipt.',
 coverage:'Browser exercises 320-wide main client and worker. UI and full visible journey covered separately. Source pin snapshot is taken at review, repeat browser check on final freeze.',
 holds:['No output, signing, activation or deployment','Old desktop compatibility, independent legacy saves and stage assembly remain separate checks']});
const regex=/backup|legacy|journal|recover|offline|migration|restore|continuity|snapshot|storage|save|transfer|sync|owner|permit/i;
const checks54=[...new Set([...before.checks.staticInputs.map(r=>r.path),...failure.affectedChecks.filter(k=>regex.test(k))])].sort();
const cases=[
 'Current checkpoint and stamped worker resume passed. Compare spent resources after battle in the UI proof.',
 'Base-only, restart, new generation and missing world passed. Separate incompatible edition fixture needed.',
 'Unresolved exit through client passed. Verify resolved outcome and lawful reverse with code76.',
 'Exact dual copies passed. Test torn, competing valid histories, incompatible or malformed heads and offline rescue.',
 'Killed before and after SQLite commit passed. Retry after rejected IndexedDB save and explicit quota failure needed.',
 'Duplicate receipt and forged digest refusal passed. Preserve conflicting operation ID and stale-command cases.',
 'Content and snapshot transfer both resumed after restart. Test durable reports separately.',
 'Held receipt while five further moves committed then exact second backup passed.',
 'Retain both fork choices and verify independent branch survival and prior generation after restore.',
 'No automatic import. Verify explicit quarantine and untouched export for unsupported independent histories.',
 'Compare desktop journal and worker cp after fresh cold start passed. UI and visuals separate.'
];
assert.equal(cases.length,before.checks.cases.length);
save('storage-prep.json',{task:'5.4',status:'Preparation only. No changes to checks or alternative save readers.',
 input:digests([previous,affected]),house:before.house,legacy:before.legacy,matrix:before.checks.cases.map((name,i)=>({name,review:cases[i]})),
 candidateChecks:checks54,missingImports:failure.missingImports.filter(row=>checks54.includes(row.consumer)),
 blockers:[
 'tests/offline-sync-recovery.cjs:46 tries new draft:null. Keep prior checks, replace setup with authenticated old edition fixture. Require explicit incompatible hold and original preservation.',
 'tests/offline-runtime-pins.cjs references a historical stage. Keep signed ledger unchanged. Compare reviewed delta and approved staged bytes separately.',
 'tests/offline-runtime-inventory.cjs lacks reader53 and data adapter provenance.',
 'campaign/offline/release/stage.cjs compares reader41 only. Build reviewed explicit dependency list with no inherited removed code. Deliver the same verified declarative world bytes without including authoring trees.',
 'game/build.cjs and campaign/offline/build-worker.cjs file outputs remain intentionally closed. Signing and update paths stay held.'
 ]});
console.log(ids.length,g.sources.size,checks54.length);
