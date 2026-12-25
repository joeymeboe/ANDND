'use strict';
// Only new authoring paths. Reuse the independent public Wizard fixture.
// No casting, payment, storage, provider or client is needed.
const assert=require('node:assert/strict');
const {create}=require('../engine.cjs');
const {keyOf}=require('../validate.cjs');
const feats=require('./index.cjs'),{wood,sample}=require('./fixtures.cjs');
const {row,context,picks}=require('./example.cjs');
const {source}=require('../../../tests/dm-spell-eligibility.cjs');
const {createModifiers}=require('../../rules-expansion/modifiers.cjs');
const {Characters:C}=require('../../game-runtime.cjs');
const {rows,evaluate}=create([feats]);
const active=new Set();
let denied=0;
function run(f,check=evaluate){
  const before=structuredClone(f);
  const out=check(f.key,f.context,f.picks);
  assert.deepEqual(f,before);
  return out;
}
function accept(f){
  const out=run(f);
  assert(out.eligible&&out.grants.length,f.key.id+' '+out.reasons);
  active.add(f.key.id);
  return out.grants.map(g=>{
    assert.deepEqual(g.provider,f.key);
    assert.equal(g.actor,f.context.actor);
    assert.equal(g.acquisition,f.context.acquisition);
    return g.effect;
  });
}
function deny(f,change=()=>{},check=evaluate){
  const copy=structuredClone(f);
  change(copy.context,copy.picks,copy.key);
  const out=run(copy,check);
  assert(!out.eligible&&out.reasons.length,'Expected denial '+f.key.id+' '+change);
  assert.deepEqual(out.grants,[]);
  denied++;
}
const counts={};
for(const entry of rows){
  const byBook=counts[entry.data.book]??={};
  byBook[entry.route]=(byBook[entry.route]??0)+1;
  if(entry.route==='held')deny({...wood(),key:keyOf(entry)});
}
const refs=rows.flatMap(r=>r.refs);
assert.equal(refs.length,105);
assert.equal(new Set(refs.map(t=>t.group+'#'+t.index)).size,105);
assert.deepEqual(rows.filter(t=>t.id==='feat-phb-durable').map(t=>t.revision),['2014','nieb']);
assert.equal(rows.filter(t=>t.route==='held').length,5);
assert.equal(rows.filter(t=>t.id===row.id).length,0);
assert.equal(new Set(rows.map(t=>t.revision+'/'+t.id)).size,29);

const elf=wood();
assert.deepEqual(accept(elf).map(t=>[t.id,t.mode,t.reset]),[
  ['produce-flame','cantrip',undefined],['longstrider','use','long'],['pass-without-trace','use','long']]);
for(const change of [
  c=>delete c.award,c=>c.award.kind='ability',c=>c.award.actor='ally',
  c=>c.award.level=3,c=>c.award.verified=false,c=>c.award.id='forged',c=>c.award.extra=true,
  c=>c.spent.push(c.acquisition),c=>c.owned.push(elf.key.id),c=>c.seat='ally',
  c=>c.lineage.subrace='High',c=>c.lineage.actor='ally',c=>c.lineage.verified=false,
  c=>c.record.policy.actor='ally',c=>c.record.policy.books=[],c=>c.approved=[],
  c=>c.switches.feats=false,c=>c.record.revision='stale',
  (_,p)=>p.cantrip='fire-bolt',(_,p)=>p.actor='hero',(_,p)=>p.lineage=elf.context.lineage,
  (_,p)=>p.verified=true,(_,p,k)=>k.revision='nieb'
])deny(elf,change);
const altered=rows.find(r=>r.id===elf.key.id);
altered.requires.push({unreviewed:true});
assert.deepEqual(feats.bindings[altered.handler]({row:altered,context:elf.context,picks:elf.picks}).grants,[]);
const optional=wood('ally',1),opt=optional.context;
opt.award.kind='racial-feat';
opt.acquisition=opt.award.id='racial-feat-ally';
opt.switches={};
assert.deepEqual(feats.racialOptions(opt),[]);
deny(optional);
opt.switches.racialFeat=true;
assert.deepEqual(feats.racialOptions(opt),[optional.key]);
accept(optional);
deny(optional,c=>c.award.id=c.acquisition='other');
deny(optional,c=>c.spent.push(c.acquisition));
assert.deepEqual(feats.racialOptions({...opt,spent:[opt.acquisition]}),[]);
assert.deepEqual(feats.racialOptions({...opt,lineage:{...opt.lineage,race:'Human',subrace:null}}),[]);

const ritual=sample('feat-phb-ritual-caster',{list:'wizard',picks:['alarm','identify']});
ritual.context.ritualBook={actor:'hero',group:ritual.key.id,instance:'folio',present:true,inHand:true};
assert(accept(ritual).every(t=>t.mode==='ritual'));
deny(ritual,c=>Object.assign(c.scores,{int:12,wis:12}));
deny(ritual,(_,p)=>p.picks[1]='alarm');
deny(ritual,c=>c.ritualBook.actor='ally');
const sniper=sample('feat-phb-spell-sniper',{list:'wizard',picks:['fire-bolt']});
deny(sniper);
sniper.context.priorCasting={actor:'hero',level:4,verified:true};
accept(sniper);
accept(sample('feat-phb-magic-initiate',{list:'cleric',picks:['guidance','light'],first:'bless'}));
accept(sample('feat-tce-fey-touched',{ability:'wis',selected:'bless'}));
accept(sample('feat-tce-shadow-touched',{ability:'cha',selected:'false-life'}));
accept(sample('feat-ftd-gift-of-the-metallic-dragon',{ability:'int'}));
accept(sample('feat-scc-strixhaven-initiate',{ability:'cha',option:'lorehold-1',first:'bless'}));

const tool=sample('feat-tce-artificer-initiate',{cantrip:'fire-bolt',first:'cure-wounds',tool:'smith'},'hero',5);
tool.context.tools=[];
const benefits=accept(tool);
assert.deepEqual(benefits.filter(g=>g.type!=='spell'),[{type:'proficiency',category:'tool',id:'smith'}]);
deny(tool,c=>c.tools.push('smith'));
deny(tool,(_,p)=>p.tool='focus');
deny(tool,(_,p)=>p.inventory=['smith']);
// Apply the training flag only on the corresponding host-adjudicated tool
// check. The existing modifier reader still owns proficiency calculations.
const modifiers=createModifiers(C),actor=C.create(C.defaults('fighter'));
const spec={kind:'ability',ability:'int',dc:12};
const modifier=id=>modifiers.preview(actor,spec,benefits.some(g=>g.type==='proficiency'&&
  g.category==='tool'&&g.id===id)?{trainedTool:true}:{}).modifier;
assert.equal(modifier('smith')-modifier('potter'),C.profile(actor).proficiency);
const wizard=sample(tool.key.id,tool.picks);
wizard.context.tools=[];
wizard.context.record=source('hero','wizard',4);
assert.deepEqual(accept(wizard).filter(g=>g.id==='cure-wounds').map(g=>g.mode),['use','slot','slot']);

const mental=sample('feat-tce-telepathic',{stat:'cha'});
mental.context.scores.cha=19;
mental.context.record.mods.cha=4;
const [score,thoughts]=accept(mental);
assert.deepEqual(score,{type:'ability',id:'cha',amount:1,before:19,after:20,modifier:5});
assert.equal(thoughts.attack,7);
deny(mental,c=>c.spent.push(c.acquisition));
deny(mental,c=>{c.scores.cha=20;c.record.mods.cha=5});
deny(mental,(_,p)=>p.increase=score);
const hand=sample('feat-tce-telekinetic',{stat:'int'});
hand.context.prior={actor:'hero',level:4,verified:true,provider:null};
accept(hand);
const dark=sample('feat-xge-drow-high-magic');
dark.context.lineage={...elf.context.lineage,subrace:'Drow'};
dark.context.record.ancestry='race-phb-elf-drow';
assert.equal(accept(dark).length,3);
const high=sample('feat-xge-fey-teleportation',{stat:'cha'});
high.context.lineage={...elf.context.lineage,subrace:'High'};
high.context.record.origins=[{actor:'hero',since:1,verified:true,group:'race-phb-elf-high',picks:['ray-of-frost']}];
assert.equal(accept(high).find(t=>t.id==='misty-step').reset,'short');
const deep=sample('feat-mtf-svirfneblin-magic');
deep.context.lineage={...elf.context.lineage,race:'Gnome',subrace:'Deep'};
assert(accept(deep).find(t=>t.id==='nondetection').selfOnly);
const mark=sample('feat-erlw-aberrant-dragonmark',{stat:'con',cantrip:'fire-bolt',first:'shield'});
mark.context.unmarked=true;
accept(mark);
const cards=sample('feat-bmt-cartomancer');
cards.context.record=structuredClone(wizard.context.record);
cards.context.record.policy.books.push('bmt');
accept(cards);
const rune=sample('feat-bgg-rune-shaper',{ability:'int',runes:['dragon']});
rune.context.carver={actor:'hero',since:1,verified:true,background:'Rune Carver'};
assert.deepEqual(accept(rune).map(t=>t.id),['comprehend-languages']);

function setting(id,picks){
  const f=sample(id,picks);
  f.context.record.planarCampaign={actor:'hero',sourceAllowed:true,verified:true,
    setting:id.startsWith('feat-sato-')?'Planescape':'Dragonlance'};
  return f;
}
function prior(f,id,choices){
  f.context.record.planarFeats=[{actor:'hero',verified:true,since:1,group:id,...choices}];
  f.context.owned.push(id);
}
const scion=setting('feat-sato-scion-of-the-outer-planes',{ability:'wis',option:'the-outlands'});
accept(scion);
deny(scion,c=>delete c.record.planarCampaign);
const envoy=setting('feat-sato-outlands-envoy',{stat:'cha'});
deny(envoy);
prior(envoy,scion.key.id,scion.picks);
accept(envoy);
const mage={actor:'hero',verified:true,since:1,background:'Mage of High Sorcery'};
const student=setting('feat-dsotdq-initiate-of-high-sorcery',
  {option:'nuitari',ability:'wis',cantrip:'mage-hand',firsts:['false-life','hex']});
student.context.mage=mage;
accept(student);
for(const [color,option,firsts,second] of [
  ['black','nuitari',['false-life','hex'],'hold-person'],
  ['red','lunitari',['disguise-self','longstrider'],'invisibility'],
  ['white','solinari',['comprehend-languages','shield'],'aid']]){
  const robes=setting('feat-dsotdq-adept-of-the-'+color+'-robes',{second});
  prior(robes,student.key.id,{...student.picks,mage,option,firsts});
  assert.deepEqual(accept(robes).map(t=>t.id),[second]);
}
const divine=setting('feat-dsotdq-divinely-favored',{ability:'cha',cantrip:'guidance',first:'bless'});
divine.context.alignment={actor:'hero',level:4,verified:true,value:'NG'};
accept(divine);
assert.deepEqual([...active].sort(),rows.filter(t=>t.route!=='held').map(t=>t.id).sort());

const fixture={key:keyOf(row),context,picks};
const isolated=create([{inventory:()=>[{...fixture.key,source:row.source}],compile:()=>[row],bindings:{}}]);
assert.deepEqual(run(fixture,isolated.evaluate).grants,[{provider:fixture.key,actor:'ally',acquisition:'ally-study',
  effect:{type:'ability',id:'int',amount:1,before:19,after:20}}]);
for(const change of [c=>c.scores.wis=12,c=>c.award.actor='hero',c=>c.award.id='forged',
  c=>c.spent.push(c.acquisition),c=>c.scores.int=20])deny(fixture,change,isolated.evaluate);
console.log(JSON.stringify({rows:rows.length,active:active.size,refs:refs.length,denied,counts}));
