'use strict';
// C.3.1 and C.3.3. The printed join is safe to check in. It contains
// only public class identifiers and rule reasons. Never count availability,
// training or a spell route as a successful cast.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const archive=require('../evidence/production/death-house/class-coverage43.json');
const {evaluate}=require('./creator5-starts.cjs');
const digest=id=>createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',id))).digest('hex');
const hashRows=Object.entries(archive.inputsSHA256).map(([id,sha])=>[id,digest(id)===sha]);
const domains={
 knowledge:'blessings-of-knowledge command identify',life:'disciple-of-life bless cure-wounds',
 light:'warding-flare burning-hands faerie-fire',nature:'acolyte-of-nature animal-friendship speak-with-animals',
 tempest:'wrath-of-the-storm fog-cloud thunderwave',trickery:'blessing-of-the-trickster charm-person disguise-self',
 war:'war-priest divine-favor shield-of-faith'
};
const patrons={fiend:'dark-ones-blessing',archfey:'fey-presence','great-old-one':'awakened-mind'};
const map={
 'domain':Object.keys(domains).map(id=>'domain-'+id),
 'patron':Object.keys(patrons).map(id=>'patron-'+id),
 'fighting-style':['defense','archery','dueling','great-weapon-fighting','protection','two-weapon-fighting'].map(id=>'style-'+id),
 'sorcerous-origin':['wild-magic','draconic-bloodline']
};
const gaps={
 'terrain':['natural-explorer'],
 'surge':['wild-magic-surge'],
 'beast':['animal-friendship','speak-with-animals'],
 'social':['friends','command','charm-person'],
 'objects':['mending','purify-food-and-drink'],
 'watcher':['alarm'],
 'entities':['find-familiar','tensers-floating-disk','unseen-servant'],
 'obscurement':['fog-cloud'],
 'sleep':['sleep'],
 'laughter':['tashas-hideous-laughter']
};
const other={
 'awakened-mind':'signal','druidic':'signal','thieves-cant':'signal','divine-sense':'sense',
 'arcane-recovery':'rest','warding-flare':'reaction','favored-enemy':'language',
 'dragon-ancestor':'lineage','divine-domain':'domain','otherworldly-patron':'patron'
};
function collect(){
 const routes=require('../campaign/magic-spells-readers.cjs').inventory();
 const a=evaluate(),packages={};
 for(const [key,grants] of a.core){
  const [cls,,id]=key.split('/');
  const expected=cls==='cleric'?['divine-domain','domain-'+id,...domains[id].split(' ')]:
   cls==='warlock'?['otherworldly-patron','patron-'+id,patrons[id]]:
   cls==='fighter'?['fighting-style','style-'+id]:
   ['sorcerous-origin',id,...(id==='wild-magic'?['wild-magic-surge','tides-of-chaos']:['dragon-ancestor','draconic-resilience'])];
  for(const g of expected)assert(grants.includes(g),key+' missing '+g);
  packages[key]=expected;
 }
 assert.equal(a.core.size,18);
 const rows=archive.effects.map(({id,status,classes})=>{
  const owners=[...(a.effects.get(id)||[])].sort(),ritual=id.startsWith('ritual-'),spell=id.replace(/^ritual-/,'');
  const used=routes.filter(x=>x.status==='playable'&&x.id===spell&&(x.mode==='field/ritual')===ritual);
  const modes=used.map(x=>x.mode);
  const reason=Object.keys(gaps).find(g=>gaps[g].includes(spell));
  const branch=other[id]||Object.keys(map).find(g=>g===id||map[g].includes(id));
  assert(!reason||!used.length,'Recheck newly routed '+id);
  if(status==='missing')assert(reason||modes.length,'Unexplained gap '+id);
  if(status==='candidate')assert(branch||modes.length,'Unexplained candidate '+id);
  const missing=classes.filter(cls=>!owners.includes(cls));
  const record={id,archive:status,owners};
  if(missing.length)record.unwitnessedClasses=missing;
  if(modes.length)record.routes=modes;
  if(reason)record.gap=reason;
  if(branch)record.context=branch;
  if(!owners.length)assert(reason,'No owner for '+id);
  return record;
 });
 const auto=['animal-friendship','charm-person','command','fog-cloud','speak-with-animals'];
 for(const id of auto){
  assert(a.owners.has('cleric/'+id)&&C.house43.inactiveSpell(id),id);
 }
 assert(C.house43.inactiveSpell('speak-with-animals',true));
 for(const id of ['identify','thunderwave','disguise-self','color-spray'])assert(!C.house43.inactiveSpell(id));
 const count=predicate=>rows.filter(predicate).length;
 const indexed=rows.length;
 assert.equal(indexed,147);
 const results={indexed,routes:routes.length,unchangedPins:hashRows.filter(([,b])=>b).length,
  sourcePins:hashRows.length,options:a.options.length,seatWitnesses:a.options.length*2,denied:a.held.length,
  archivedMissingNowRouted:count(r=>r.archive==='missing'&&r.routes),remainingOfMissing:count(r=>r.archive==='missing'&&r.gap),
  candidatesRouted:count(r=>r.archive==='candidate'&&r.routes),candidateContexts:count(r=>r.archive==='candidate'&&r.context),
  missingClassGrants:count(r=>r.unwitnessedClasses),groups:a.core.size};
 return {basis:archive.revision,results,unchanged:hashRows.filter(([,b])=>b).map(([id])=>id),
  automaticInactive:auto,packages,denied:a.held,rows};
}
module.exports={collect};
if(require.main===module){
 const data=collect();
 if(process.argv.includes('--json'))console.log(JSON.stringify(data,null,2));
 else console.log(JSON.stringify(data.results));
}
