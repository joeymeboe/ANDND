// Test Chat 4's proposal on a disposable copy while it awaits integration.
// If the host has since changed, use its current implementation directly.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {load}=require('./pilot.cjs');
const {hash,cold}=require('./knowledge.cjs');
const {caster}=require('../dm-spell-mage.cjs');
const {library}=require('../spell-engine/pilot.cjs');
const {create}=require('../../campaign/spell-session.cjs');
const spell=require('../../campaign/spell-levels/6/disintegrate.cjs');
const digest=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function source(){
  const preview=require.resolve('../../campaign/spell-preview.cjs');
  const orig=digest(preview);
  if(orig!=='5a876e6dff90e01ccd19e7beb41fd39728313249d8e413d6d9460b5aef5dd44e')
    return {options:require('../../campaign/spell-options.cjs').options,mode:'host',sha256:orig};
  const patch=require.resolve('../../evidence/production/spells/4.2/r4/preview.patch');
  assert.equal(digest(patch),'a008f29521bc3a21d4bcb864f0752f7bbcb819a395a97a1cf931778875a4d781');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-estimate-'));
  try{
    const dir=path.join(tmp,'campaign');fs.mkdirSync(dir);
    for(const name of ['spell-options.cjs','spell-preview.cjs'])
      fs.copyFileSync(path.join(path.dirname(preview),name),path.join(dir,name));
    fs.symlinkSync(require.resolve('../../campaign/spell-access.cjs'),path.join(dir,'spell-access.cjs'));
    // Apply exactly the three pinned hunks in memory. No subprocess required.
    const parts=fs.readFileSync(patch,'utf8').trimEnd().split(/^@@ .* @@\n/mu);
    assert.equal(parts.length,4);
    let text=fs.readFileSync(preview,'utf8');
    for(const hunk of parts.slice(1)){
      const lines=hunk.split('\n');
      const side=c=>lines.filter(x=>x[0]!==c).map(x=>x.slice(1)).join('\n');
      const original=side('+');assert.equal(text.split(original).length,2);
      text=text.replace(original,side('-'));
    }
    fs.writeFileSync(path.join(dir,'spell-preview.cjs'),text);
    return {options:require(path.join(dir,'spell-options.cjs')).options,mode:'proposal',
      sha256:digest(path.join(dir,'spell-preview.cjs'))};
  }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
const {options,mode,sha256}=source();
const no=()=>assert.fail('preview drew dice');
function show(actor,context,hidden){
  const {state:s,geometry:g}=load(actor,context,hidden);
  g.actor=actor;s.sceneStamp=g.stamp='yard';g.permitted={[actor]:[spell.id]};
  s.casters[actor]=caster(actor,spell.id);
  s.units.guardian.saves={dex:hidden?10:0};
  if(hidden)s.units.guardian.resist=['force'];
  const plans=()=>[{id:spell.id,target:'Guardian',targets:['guardian']}];
  const session=create({library,handlers:[spell],geometryFor:()=>g,...options({library,plans})});
  const view=(state,revision)=>session.menu({state,revision},'test');
  const start=cold(s),menu=view(s,0);assert.equal(menu.actions.length,2);
  const take=m=>({stamp:m.stamp,actions:m.actions}),trace=[take(menu)];
  for(const a of menu.actions){
    assert.match(a.label,/Save chance unknown/);assert(!/unseen|resist|hidden|%/i.test(a.label));
    const rank=a.label.includes('Slot 6')?6:7;
    assert(a.label.includes('Slot '+rank));
    assert(a.label.includes(rank===6?'10d6 + 40 force (avg 75)':'13d6 + 40 force (avg 85.5)'));
    const choice=session.execute(s,menu.resolve(menu.stamp,a.id),no);
    const preview=view(cold(choice),1);trace.push(take(preview));
    assert.equal(preview.actions[0].label,'Confirm · '+a.label);
    const cancel=preview.actions.find(x=>x.verb==='cancel');
    assert.deepEqual(session.execute(choice,preview.resolve(preview.stamp,cancel.id),no),start);
  }
  assert.deepEqual(s,start);return trace;
}
const results=[];
for(const actor of ['hero','ally'])for(const context of ['room','board']){
  const a=show(actor,context,false),b=show(actor,context,true);
  assert.deepEqual(a,b);results.push({actor,context,public:hash(a),twin:hash(b),means:[75,85.5]});
}
console.log(JSON.stringify({mode,sha256,results}));
