'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {create}=require('../engine.cjs');
const R=require('./index.cjs');
const {rows,evaluate}=create([R]);
const K=require('../../game-runtime.cjs').Characters.creator2;
const row=id=>rows.find(r=>r.id===id);
function run(id,picks={},changes={}){
  const {kind,revision,source}=row(id);
  const actor=changes.actor??'hero';
  return evaluate({kind,id,revision},{actor,seat:actor,pin:revision,level:1,acquisition:'origin-'+actor,
    approved:[source.digest],spent:[],...changes},picks);
}
function effects(result,type){
  assert.ok(result.eligible,result.reasons.join(', '));
  return result.grants.map(g=>g.effect).filter(g=>!type||g.type===type);
}
function deny(result){
  assert.equal(result.eligible,false);
  assert.ok(result.reasons.length);
  assert.deepEqual(result.grants,[]);
}
const canonical=(origin,picks,background='Soldier')=>K.adjust({...K.defaults('fighter'),origin,picks,background});
const high={'origin-cantrip':['mage-hand'],'origin-language':['Giant']};
test('2.1 and 2 · exact keys, source aliases, held variants and parent restrictions',()=>{
  const active=rows.filter(r=>r.route==='native');
  assert.equal(active.filter(r=>!r.parent).length,9);
  assert.equal(active.filter(r=>r.parent).length,9);
  assert.equal(rows.filter(r=>r.route==='held').length,74);
  const expected=require('../../dm-spell-grants.json').groups.filter(g=>g.kind==='ancestry')
    .flatMap(g=>g.routes.map((_,index)=>g.id+'/'+index)).sort();
  const actual=rows.flatMap(r=>r.refs.map(ref=>ref.group+'/'+ref.index)).sort();
  assert.equal(expected.length,223);
  assert.deepEqual(actual,expected);
  assert.equal(row('race-mtf-tiefling-asmodeus').parent,'Tiefling');
  assert.equal(row('race-mot-triton').parent,'race-vgm-triton');
  deny(run('Variant Human'));
  deny(run('race-mtf-dwarf-duergar'));
  deny(run('Dwarf',{'origin-subrace':['Wood'],'origin-tool':['smith']}));
  deny(run('Wood',{'origin-subrace':['Drow']}));
  deny(run('Wood',high));
  const tampered={...row('Wood'),parent:'Dwarf'};
  deny(R.bindings[tampered.handler]({row:tampered,context:{actor:'hero',seat:'hero',level:1},picks:{}}));
});
test('2.2.1 · compose a single base, distinguish additive and replacement effects',()=>{
  for(const [id,stat,armor,hp] of [['Hill','wis',[],[1]],['Mountain','str',['light','medium'],[]]]){
    const reply=run(id,{'origin-tool':['brewer']});
    assert.deepEqual(effects(reply,'ability').map(g=>[g.owner,g.id,g.amount]),
      (id==='Hill'?[['Dwarf','con',2],[id,stat,1]]:[[id,stat,2],['Dwarf','con',2]]));
    assert.deepEqual(effects(reply,'armorProficiency').map(g=>g.id),armor);
    assert.deepEqual(effects(reply,'hpPerLevel').map(g=>g.amount),hp);
    assert.deepEqual(effects(reply,'tool').map(g=>g.id),['brewer']);
    assert.deepEqual(effects(reply,'resistance').map(g=>g.id),['poison']);
  }
  assert.deepEqual(effects(run('Drow'),'darkvision'),[{owner:'Drow',type:'darkvision',op:'replace',value:120}]);
  const dragon=run('Dragonborn',{'origin-ancestry':['Green']});
  assert.equal(effects(dragon,'breath')[0].damage,'poison');
  assert.equal(effects(dragon,'resistance')[0].id,'poison');
  assert.equal(effects(dragon,'resource')[0].reset,'short-rest');
});
test('2.2.2 · preserve the background package and deny any repaired ancestry choice',()=>{
  const picks={'origin-abilities':['wis','int'],'origin-skills':['Stealth','Deception'],'origin-language':['Giant']};
  const draft=canonical('Half-Elf',picks,'Criminal'),prior=structuredClone(draft);
  const origin=K.review(draft).origin,reply=run('Half-Elf',picks,{draft});
  assert.deepEqual(effects(reply,'skill').map(g=>g.id),picks['origin-skills']);
  assert.equal(origin.picks['bg-skill-replacement'].length,2);
  assert.ok(origin.backgroundGear.some(g=>g.name==='Crowbar'));
  assert.deepEqual(draft,prior);
  assert.ok(!effects(reply).some(g=>g.type==='gear'||g.id?.startsWith('background-')));
  for(const bad of [{'origin-abilities':['wis','wis']},{'origin-abilities':['cha','str']},
    {'origin-skills':['Stealth','Stealth']},{'origin-language':['Elvish']},
    {'origin-abilities':['str']},{'bg-plan':['custom']}])deny(run('Half-Elf',{...picks,...bad},{draft}));
});
test('2.2.3 · only approved ancestry modes, spell ranks and limited uses at their thresholds',()=>{
  const cantrip=effects(run('High',high),'spell');
  assert.deepEqual(cantrip,[{owner:'High',type:'spell',group:'race-phb-elf-high',index:0,
    id:'mage-hand',min:1,mode:'cantrip',rank:0,stat:'int',recharge:null}]);
  deny(run('High',{...high,'origin-cantrip':['booming-blade']}));
  for(const [level,count] of [[2,1],[3,2],[5,3]]){
    const list=effects(run('Tiefling',{},{level,actor:'ally',draft:K.defaults('wizard')}),'spell');
    assert.equal(list.length,count);
    assert.ok(list.every(g=>g.stat==='cha'&&g.min<=level&&g.mode!=='slot'));
    if(level>=3){
      assert.equal(list[1].id,'hellish-rebuke');
      assert.equal(list[1].rank,2);
      assert.deepEqual(list[1].recharge,{max:1,reset:'long'});
    }
  }
});
test('2.2 and 2.3 · compare Elf reader options and traits, change one seat only',()=>{
  const picks={'origin-subrace':['High'],...high};
  const draft=canonical('Elf',picks,'Sailor'),review=K.review(draft),profile=K.profile(review.actor);
  const preview=run('Elf',picks,{draft});
  assert.deepEqual(preview.options,K.options(draft).fields.filter(f=>f.group==='Origin'));
  assert.deepEqual(effects(preview,'trait').map(g=>[g.owner,g.id]),
    review.origin.features.filter(id=>!id.startsWith('background-')).map(id=>['Elf',id]));
  assert.deepEqual(effects(preview,'spell').map(g=>g.id),profile.innate);
  assert.deepEqual(effects(preview,'skill').map(g=>g.id),['Perception']);
  assert.deepEqual(effects(preview,'language').map(g=>g.id),profile.languages);
  const wood=canonical('Elf',{'origin-subrace':['Wood']});
  const hero=R.lineage({actor:'hero',draft:wood}),ally=R.lineage({actor:'ally',draft:wood});
  assert.equal(effects(run('Wood',{},{lineage:hero}),'speed')[0].value,35);
  const replacement=R.lineage({actor:'hero',draft});
  assert.equal(replacement.subrace,'High');
  deny(run('Wood',{},{lineage:replacement}));
  deny(run('Wood',{},{lineage:ally}));
  assert.deepEqual(effects(run('Wood',{},{actor:'ally',lineage:ally}),'lineage'),[{type:'lineage',...ally}]);
  assert.throws(()=>R.lineage({actor:'hero',draft:{...draft,picks:{...draft.picks,'origin-subrace':['Wood']}}}));
});
