'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const source=require('../game/build-import-source.js'),prior=require('../game/build-imports.js');
const samples=require('../evidence/production/spells/overnight/import-source/projections.json');
const K=require('../campaign/game-runtime.cjs').Characters.house43.creator;
function sample(cls){
 const f=samples[cls],dir=process.env.N50_DOWNLOADS;
 if(!dir)return JSON.stringify(f.reduced);
 const data=fs.readFileSync(path.join(dir,cls+'.json'));
 assert.equal(createHash('sha256').update(data).digest('hex'),f.sha256);
 return data.toString('utf8');
}
function manual(){
 const d=(cls,name,background,base,picks={})=>{
   const start=K.defaults(cls);
   return K.adjust({...start,name,background,ability:{method:'manual',base,rolls:[]},picks:{...start.picks,...picks}});
 };
 const hero=d('fighter','Brynn','Soldier',{str:15,dex:15,con:14,int:13,wis:12,cha:9});
 const ally=d('wizard','Lyra','Acolyte',{str:14,dex:13,con:15,int:15,wis:12,cha:9},{
   'class-skills':['Arcana','History'],'class-cantrips':['prestidigitation','blade-ward','fire-bolt'],
   'class-book':['thunderwave','magic-missile','shield','feather-fall','detect-magic','burning-hands'],
   'class-prepared':['thunderwave','magic-missile','shield','feather-fall']});
 return K.party(hero,ally);
}
function run(){
 const access=(raw,seat='hero')=>source.read(raw,K,seat,()=>prior.inspect(raw,K.review(K.defaults('fighter'),seat)));
 const hero=access(sample('fighter')),ally=access(sample('wizard'),'ally');
 assert(hero.canApply&&ally.canApply);
 assert(ally.rows.some(r=>r.state==='Unsupported'&&r.reason.includes('illusory script')));
 const pair=K.party(hero.draft,ally.draft);
 assert.deepEqual(pair,manual());
 const members=K.members(pair);
 for(const a of Object.values(members)){
   for(const [key,n] of Object.entries(a.ability.base))assert.equal(a.scores[key],n+1);
   assert.equal(a.level,1);assert.deepEqual(a.ability.rolls,[]);
 }
 const reduced=()=>structuredClone(samples.wizard.reduced);
 for(const change of [d=>d.variant='dnd2024',d=>d.variant='brancalonia',d=>d.schemaVersion=1,
    d=>d.classes.push({classId:'fighter'}),d=>d.level=2,d=>d.feat='extra',d=>d._stats={},
    d=>d.racialBonuses.str++,d=>delete d.abilityScores.cha,d=>d.abilityScores.wis=21,
    d=>d.cantrips[0]='other',d=>d.featureEntries[0].count++,d=>d.name='<img>',
    d=>d.spellsPrepared=['shield'],d=>d.skillProficiencies[1]=d.skillProficiencies[0],
    d=>d.sessionNotes='x'.repeat(16384),d=>d.spellsKnown[0]='1-nonexistent']){
   const d=reduced();change(d);assert.equal(access(JSON.stringify(d)).canApply,false);
 }
 const injection=reduced();
 Object.assign(injection,{coins:{gp:99999},maxHp:999,sessionNotes:'https://invalid.example',
   personalityTraits:'<script>fail()</script>',equipment:['foreign'],armorClassOverride:90});
 assert.deepEqual(access(JSON.stringify(injection),'ally').draft,ally.draft);
 assert.equal(access('{"success":true,"build":{"ancestry":"human","class":"Fighter"}}').canApply,false);
 assert.equal(access('{"schemaVersion":1,"schemaVersion":2}').canApply,false);
 console.log('PASS',process.env.N50_DOWNLOADS?'pinned downloads':'redacted projections',
   'manual choices equal, bases once, mixed editions, unknowns and forged fields rejected or ignored');
}
module.exports={sample,manual};
if(require.main===module)run();
