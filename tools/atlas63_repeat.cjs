'use strict';
// Reuse original bytes and the old evaluation protocol. No answer data is
// passed to the reader. Each drawing gets one non-overwriting trace.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const atlas=require('../campaign/mapmaking/atlas63/index.cjs');
const read=p=>JSON.parse(fs.readFileSync(p));
const sha=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const save=(p,data)=>fs.writeFileSync(p,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
function repeat(old,original,out,drafts){
  const prev=read(path.join(old,'freeze.json')),engine=atlas.version();
  const scorefile=path.join(old,'scores.json'),ref=path.join(old,'reference.json');
  const refs=read(ref), scores=read(scorefile);
  assert.notEqual(prev.engine,engine,'unchanged engine');
  const protocol=[
    'Paired regression on previously seen maps. Reuse the original source files, labels and evaluator. No training or reference data in the reader.',
    'One automatic trace per drawing. No new masks, hints, restarts, source edits, parameter changes or corrections between runs. Preserve held and failed attempts.',
    'Evaluate original and new outputs together after both finish. Require exact agreement with original published scores. Exclude ambiguous labels from recall and precision.',
    'Measure complete offline reader time, coverage, false floor, connectivity, replay and known invalid route centers. Separate setup, in-run and evaluation work.'
  ];
  const maps=prev.maps;
  assert.equal(new Set(maps.map(m=>m.id)).size,maps.length);
  for(const m of maps){
    assert.match(m.id,/^[\w-]+$/);
    assert.equal(sha(path.join(original,m.file)),m.sha);
    assert.equal(sha(path.join(original,'reference',m.id+'.txt')),refs[m.id].referenceSHA);
    const previous=path.join(original,m.id,'first');
    assert.equal(read(path.join(previous,'result.json')).engine,prev.engine);
    assert.equal(sha(path.join(previous,'observations.json')),scores[m.id].observationHash);
  }
  for(const p of [out,drafts]) assert(!fs.existsSync(p),'supply new directories');
  fs.mkdirSync(drafts,{mode:0o700});
  fs.mkdirSync(out);
  save(path.join(out,'freeze.json'),{engine,previousEngine:prev.engine,protocol,maps,
    scoresSHA:sha(scorefile),referenceSHA:sha(ref),evaluatorSHA:sha(path.join(__dirname,'atlas63_compare.py'))});
  for(const m of maps){
    assert.equal(atlas.version(),engine);
    const r=atlas.run([path.join(original,m.file)],path.join(drafts,m.id,'first'));
    console.log(m.id,r.status,r.seconds,'seconds');
    if(r.failure) console.error(r.failure);
  }
}
if(require.main===module){
  if(process.argv.length!==6)throw Error('Expected OLD_PUBLIC OLD_PRIVATE NEW_PUBLIC NEW_PRIVATE');
  process.umask(0o077);
  repeat(...process.argv.slice(2));
}
