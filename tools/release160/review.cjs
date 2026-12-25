'use strict';
// Generate a draft only. Coordinator decisions and trust anchors are separate.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {hash}=require('../../campaign/offline/sync/common.cjs');
const gate=require('../architecture_audit/guidance/gate.cjs');
const root='private/release160/', save=root+'save/proof.json';
const json=p=>JSON.parse(fs.readFileSync(p)),pin=p=>hash(fs.readFileSync(p));
const {artifacts}=json(root+'desktop/check.json'),saved=json(save);
const html=artifacts['ANDND-Play.html'],worker=artifacts['house-worker.js'];
const integration='private/release160/integration.json';
const before=fs.readFileSync('campaign/andnd-zerotier.service','utf8');
const from='release159a',to='release160a';
const predecessor='67f5e12af4119b915bd3bb74a16cfd79b38549b20dc5d76f2cb133ef2b2a757f';
process.umask(0o077);
function main(mode,...extra){
 assert(!extra.length&&['check','build'].includes(mode));
 if(mode==='check'){
  assert.equal(process.env.ANDND_AUDIT_53,'1');
  const {receipt}=require('../../campaign/offline/release/candidate.cjs').assemble();
  const next=receipt.artifacts;
  const rerun=[];
  if(Object.keys(next).some(k=>artifacts[k]!==next[k]))rerun.push('desktop');
  if(next['ANDND-Play.html']!==saved.html||next['house-worker.js']!==saved.worker||next.generation!==saved.generation)rerun.push('save');
  console.log({next,rerun});
  if(rerun.length)process.exitCode=1;
  return;
 }
 assert.equal(before.split('/'+from+'/').length,2);
 assert.equal(pin('ANDND-0.159.apk'),predecessor);
 assert.equal(hash(before),'b3bc4e6320a9a0a9de0320414985c5effde4828942db8c3136a28e7d82ad942d');
 assert.deepEqual(json(root+'delta.json').artifacts,artifacts);
 const journey=json(integration);
 assert.equal(journey.html,html);assert.equal(journey.worker,worker);
 assert(journey.movement&&journey.restored&&[320,390].every(n=>journey.widths.includes(n)));
 assert(Object.keys(journey.proofs).length);
 for(const [file,digest] of Object.entries(journey.proofs))assert.equal(pin(file),digest,file);
 assert.equal(saved.html,html);assert.equal(saved.worker,worker);
 assert.deepEqual(json(root+'desktop/candidate.json').artifacts,artifacts);
 const files=[save,root+'delta.json','tools/release160/delta.cjs',root+'desktop/check.json',root+'desktop/candidate.json',integration,
  'private/recovery-146/barovia160pre/manifest.json',
  'tools/release160/desktop.cjs','tools/release160/save.cjs','tools/release160/review.cjs','tools/release160/signed.py',
  'tests/release-audit.py','tests/quest-bundle.cjs','tests/movement-ownership.cjs',
  'tests/open-world-journey.cjs','tests/open-world-restore.cjs',
  'private/architecture-audit/5.4/inventory/failed-write.json','private/architecture-audit/5.3/inventory/backlog.json',
  'private/architecture-audit/5.4/checkpoint.json','private/architecture-audit/5.4/journey-current/comparison.json'];
 const plan={scope:'enrolled-160',author:'release157, snap158, trip160, view157',approved:false,reviewer:null,reason:null,
  predecessor,from,to,before:hash(before),selected:hash(before.replace('/'+from+'/','/'+to+'/')),
  html,worker,checkedSave:save,proofs:Object.fromEntries(files.map(p=>[p,pin(p)])),inputs:gate.current()};
 const out=root+'review/build.draft.json';
 fs.writeFileSync(out,JSON.stringify(plan,null,2)+'\n');
 console.log(out,plan.inputs);
}
main(...process.argv.slice(2));
