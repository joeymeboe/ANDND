'use strict';
// Print the delta between the newest accepted class catalog and a proposed
// worker set. Producing the candidate does not authorize it.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..');
const hash=bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex');
function compare(prior,worker){
  const changes=[],rows=[],names=new Set();
  for(const line of prior.trim().split('\n')){
    const [before,file]=line.split(/\s+/);
    assert(/^[a-f0-9]{64}$/.test(before)&&/^(game|campaign)\/[a-z0-9-]+\.(js|cjs)$/.test(file)&&!names.has(file));
    names.add(file);
    const actual=hash(fs.readFileSync(path.join(root,file)));
    if(actual!==worker[file])throw Error('Reader mismatch at '+file);
    if(actual!==before)changes.push({file,before,actual});
    rows.push(actual+'  '+file);
  }
  assert.equal(names.size,14);
  const manifest=rows.join('\n')+'\n';
  return {changes,digest:hash(manifest),manifest};
}
if(require.main===module){
  const {values,positionals}=require('node:util').parseArgs({allowPositionals:true,
    options:{candidate:{type:'boolean'},worker:{type:'string'}}});
  const [from,to]=positionals,worker=values.worker??to;
  assert(positionals.length===2&&[from,to,worker].every(s=>/^[1-9]\d*$/.test(s)));
  const read=file=>fs.readFileSync(path.join(root,file),'utf8');
  const {manifest,...summary}=compare(read('campaign/character-build/classes/reader'+from+'.sha256'),
    JSON.parse(read('campaign/offline/runtime/reader'+worker+'.json')));
  if(values.candidate)fs.writeFileSync(path.join(__dirname,'../classes/reader'+to+'.sha256'),manifest,{flag:'wx'});
  console.log(JSON.stringify(summary));
}
module.exports={compare};
