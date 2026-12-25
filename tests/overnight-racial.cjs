'use strict';
// Reader 10 only. Public default sheets, an empty room and fresh local state.
const assert=require('node:assert/strict');
const {Characters:C,CreatorCasting43,AreaPlay:P}=require('../campaign/game-runtime.cjs');
const K=C.house43.creator;
const E=require('../campaign/dm-house-events43.cjs');
const powers=require('../campaign/session-powers43.cjs').create(E);
const F=require('../campaign/character-build/feats/index.cjs');
const engine=require('../campaign/character-build/engine.cjs').create([F]);
const {wood}=require('../campaign/character-build/feats/fixtures.cjs');
const choice='origin-wood-magic',values={racialFeat:true};
const cantrip='produce-flame',provider='feat-xge-wood-elf-magic',pool=provider+'-longstrider';
const trace=provider+'-pass-without-trace';
function draft(cls,spell){
 const d=K.defaults(cls);
 d.origin='Elf';d.picks['origin-subrace']=['Wood'];
 if(spell)d.picks[choice]=[spell];
 return K.adjust(d);
}
const empty=draft('wizard'),hero=draft('wizard',cantrip),ally=draft('fighter','druidcraft');
assert.deepEqual(K.actor(empty),K.actor(empty,'hero',values));
assert.throws(()=>K.actor(hero));
assert.throws(()=>K.party(hero,ally,{}));
const area={heroes:{creator:2,classes:['wizard','fighter']},startLevel:1};
const partyBuild=K.party(hero,ally,values);
assert(P.canBuild(area,partyBuild,values));assert(!P.canBuild(area,partyBuild,{}));
const create=()=>E.start({inventory:{entry:'fixture'}},{partyBuild,creationRules:values,play:'f'.repeat(32),seed:81});
const s=create();
assert.deepEqual(s,create());
for(const who of ['hero','ally']){
 const a=s.sheets[who],profile=C.profile(a),f=a.racialAward;
 const {context:c,key}=wood(who,1);
 c.award.kind='racial-feat';c.award.id=c.acquisition='racial-feat-'+who;
 c.switches={racialFeat:true};c.record.policy.cls=a.cls;
 c.scores=a.scores;c.record.mods=Object.fromEntries(Object.keys(c.record.mods).map(k=>[k,profile.mods[k]]));
 if(a.cls==='wizard'){
   const {library}=require('../campaign/character-build/spells.cjs');
   const view=require('../campaign/dm-spell-lists.cjs').view(library,c.record.policy);
   c.record.book=require('../campaign/spell-preparation.cjs').create(view,
     {actor:who,cls:a.cls,level:1,mods:c.record.mods,cantrips:a.cantrips},
     {learned:a.learned,prepared:a.prepared});
 }
 const eligible=F.racialOptions(c);
 const preview=engine.evaluate(key,c,{cantrip:f.cantrip});
 assert(preview.eligible,preview.reasons.join(','));
 assert.deepEqual(eligible,[key]);
 assert.equal(f.digest,c.approved[0]);assert.equal(f.provider,key.id);assert.equal(f.revision,key.revision);
 assert.equal(f.actor,who);assert.equal(f.acquisition,c.acquisition);assert.equal(f.since,1);
 const effects=preview.grants.map(g=>g.effect);
 assert.equal(effects.length,3);
 assert.equal(effects[0].id,f.cantrip);assert.equal(effects[0].mode,'cantrip');
 assert.deepEqual(profile.innate,[f.cantrip]);assert.equal(profile.innateCasting,'wis');
 assert.equal(CreatorCasting43.attackMod({profile},f.cantrip),effects[0].attack);
 assert.deepEqual(f.uses,effects.slice(1).map(x=>({spell:x.id,pool:x.pool,rank:x.rank})));
 for(const effect of effects.slice(1)){
   assert.equal(effect.stat,'wis');assert.equal(effect.mode,'use');
   assert.equal(a.resources[effect.pool],1);
   assert.deepEqual(profile.resourceLimits[effect.pool],{max:effect.max,reset:effect.reset+'-rest'});
 }
 assert.equal(f.stat,effects[0].stat);
 assert.deepEqual(F.racialOptions({...c,spent:[c.acquisition]}),[]);
 assert.deepEqual(F.racialOptions({...c,approved:[]}),[]);
 assert.deepEqual(F.racialOptions({...c,lineage:{...c.lineage,subrace:'High'}}),[]);
 const forged=structuredClone(a);forged.racialAward.actor=who==='hero'?'ally':'hero';
 assert.throws(()=>C.validate(forged));
 const unsupported=structuredClone(a);unsupported.resources[trace]=0;assert.throws(()=>C.validate(unsupported));
 assert(C.house43.inactive(trace));
}
for(const bad of [[],[cantrip,'druidcraft'],['fire-bolt'],['pass-without-trace'],[''],['__proto__']])
 assert.throws(()=>K.actor({...hero,picks:{...hero.picks,[choice]:bad}},'hero',values));
const stale=structuredClone(hero);stale.picks['origin-subrace']=['High'];
assert.throws(()=>K.actor(stale,'hero',values));
const changed=K.adjust(stale);
assert(!Object.hasOwn(changed.picks,choice));
const revised=K.members(K.party(changed,ally,values),values);
assert(!revised.hero.racialAward);assert.deepEqual(revised.ally,s.sheets.ally);
assert(!draft('druid',cantrip).picks[choice]);
function offers(s){
 const result=[];powers.options(s,(op,key,label,verb)=>result.push({op,key,label,verb}));return result;
}
function get(s,id){return offers(s).find(c=>c.key.id===id&&c.key.target===s.actor)}
const slots=s.sheets.hero.slots.slice();
const first=get(s,'longstrider');
assert(first.label.includes('Wood Elf Magic')&&first.key.amount===0);
assert(!get(s,'pass-without-trace'));
powers.perform(s,first,[]);
assert.equal(s.sheets.hero.resources[pool],0);assert.equal(s.sheets.hero.resources[trace],1);
assert.deepEqual(s.sheets.hero.slots,slots);assert(s.buffs.some(b=>b.spell==='longstrider'&&b.left>0));
assert.throws(()=>powers.perform(s,first,[]));
powers.perform(s,get(s,cantrip),[]);assert.equal(s.members.hero.light.kind,cantrip);
s.actor='ally';assert(!get(s,'longstrider'));assert.equal(s.sheets.ally.resources[pool],1);
const torch=get(s,'druidcraft');assert(torch);powers.perform(s,torch,[]);
assert.equal(s.members.ally.light.kind,torch.key.supply);
const restored=JSON.parse(JSON.stringify(s));
assert.deepEqual(offers(restored),offers(s));
const a=restored.sheets.hero;
const next=C.growth.apply(a,{level:2,picks:C.house43.level(a,2).picks});
assert.deepEqual(next.racialAward,a.racialAward);assert.equal(next.resources[pool],0);
assert.deepEqual(C.profile(next).innate,[cantrip]);
assert.equal(C.shortRest(next).resources[pool],0);
assert.equal(C.longRest(next).resources[pool],1);
console.log('Two seats, two racial cantrips, one field use, provenance, replay, level 2, rest and denials passed.');
