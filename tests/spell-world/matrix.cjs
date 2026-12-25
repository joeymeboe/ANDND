// Revisioned evidence ledger, independent of production registration.
// Never mark a spell playable from an ID, mode, fixture, or a file name.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),levels=require('../spell-levels.cjs');
const root=path.resolve(__dirname,'../..');
const read=f=>fs.readFileSync(path.join(root,f));
const digest=f=>createHash('sha256').update(read(f)).digest('hex');
const base='evidence/production/spells/',input=base+'1.8/r3/worklist.json';
const work=JSON.parse(read(input)),sha=digest(input);
assert.equal(sha,'800f98a57f477fcf65de98e14d1c2f2100ac4c6f4647fd720dc803dc54c8c677');
const partial={
  'fireball':['measured field burst and ignition','3.4/world-r7/casts.json'],
  'chain-lightning':['primary and secondary graph','3.4/world-r7/casts.json'],
  'fly':['measured interruption, release and landing','4.6/world-r10/trace.json'],
  'counterspell':['nested two-caster counters','4.6/world-r10/trace.json'],
  'mass-healing-word':['cleric support, all ranks','6.4/world-r5/mass-healing-word.json'],
  'heal':['cleric support, all ranks','6.7/world-r5/heal.json'],
  'sending':['isolated local correspondence','5.4/world-r11/sending.json'],
  'speak-with-dead':['isolated life knowledge and question limit','5.4/world-r11/speak-with-dead.json'],
  'mass-suggestion':['isolated save and target release','5.4/world-r11/mass-suggestion.json'],
  'revivify':['isolated restoration and component','5.4/world-r11/revivify.json'],
  'contingency':['storage only, synthetic paired receipt','6.7/world-r12/contingency.json']
};
function evidence(id){
  if(!Object.hasOwn(partial,id))return null;
  const [scope,file]=partial[id];
  return {scope,file,sha256:digest(base+file)};
}
function rows(level){
  const list=levels.group(level);
  return list.map(r=>{
    const scenes=work.reviews.filter(x=>x.id===r.id).map(x=>x.key);
    assert(scenes.length&&new Set(scenes).size===scenes.length);
    assert.deepEqual(r.castRanks,Array.from({length:8-level},(_,i)=>level+i));
    const proof=evidence(r.id);
    return {id:r.id,book:r.source,page:r.page,ranks:r.castRanks,scenes,grants:r.access,
      decisions:r.decisions,shared:r.mechanics,prior:r.status,scope:proof?'partial':'unverified',
      evidence:proof,open:r.blocked};
  });
}
function generate(task){
  let records;
  if(task==='5.7'){
    records=work.spells.filter(r=>r.mechanics.includes(task)).map(r=>({
      id:r.id,owner:r.owner,source:r.source,page:r.page,facets:r.decisions,clauses:r.option.clauses.map(([k])=>k),
      needsManualReading:JSON.stringify(r.decisions).includes('check-prose'),verified:false
    }));
    assert.equal(records.length,440);
  }else{
    const level=task==='6.4'?3:6;
    records=rows(level);
    assert.equal(records.length,level===3?75:48);
    assert.equal(records.flatMap(r=>r.scenes).length,level===3?246:150);
  }
  const size=records.length;
  assert.equal(new Set(records.map(x=>x.id)).size,size);
  return {task,edition:work.edition,inventory:sha,total:size,
    partial:records.filter(x=>x.evidence).length,qualified:0,records};
}
for(const task of ['6.4','6.7','5.7']){
  const data=generate(task),file=path.join(root,base,task,'world-r12/matrix.json');
  const json=JSON.stringify(data,null,2)+'\n';
  if(process.argv[2]==='--write')fs.writeFileSync(file,json,{flag:'wx'});
  else assert.equal(fs.readFileSync(file,'utf8'),json);
  console.log(task,data.total,'rows,',data.partial,'with limited evidence,',data.qualified,'qualified');
}
