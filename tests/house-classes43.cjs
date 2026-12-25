// C.1.3. Public choices only. No application entry point, random rolls or storage.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'evidence/production/death-house');
const read=name=>fs.readFileSync(path.join(root,'game',name+'.js'),'utf8');
const source=read('creator-classes');
const C=Function(source+';return CreatorClasses')();
const modules=['spell-data','player-content','characters','creator-origins','creator-classes','creator-gear','creator-rules'];
const {O,K}=Function(modules.map(read).join('\n;\n')+';return {O:CreatorOrigins,K:Characters.creator2}')();
const hash=value=>createHash('sha256').update(value).digest('hex');
const sorted=a=>[...a].sort(),tokens=s=>s?s.split(' '):[];
const eq=assert.deepStrictEqual;
const distinct=a=>assert.equal(new Set(a).size,a.length);
const baseline={
 // die, saving throws, class skill count, casting ability, ordinary cantrips, ordinary spells known, level 1 features
 barbarian:[12,'str con',2,null,0,0,'rage unarmored-defense'],
 bard:[8,'dex cha',3,'cha',2,4,'spellcasting bardic-inspiration'],
 cleric:[8,'wis cha',2,'wis',3,0,'spellcasting divine-domain'],
 druid:[8,'int wis',2,'wis',2,0,'druidic spellcasting'],
 fighter:[10,'str con',2,null,0,0,'fighting-style second-wind'],
 monk:[8,'str dex',2,null,0,0,'unarmored-defense martial-arts'],
 paladin:[10,'wis cha',2,null,0,0,'divine-sense lay-on-hands'],
 ranger:[10,'str dex',3,null,0,0,'favored-enemy natural-explorer'],
 rogue:[8,'dex int',4,null,0,0,'expertise sneak-attack thieves-cant'],
 sorcerer:[6,'con cha',2,'cha',4,2,'spellcasting sorcerous-origin'],
 warlock:[8,'wis cha',2,'cha',2,2,'otherworldly-patron pact-magic'],
 wizard:[6,'int wis',2,'int',3,0,'spellcasting arcane-recovery']
};
const domains={
 knowledge:['command identify','blessings-of-knowledge'],life:['bless cure-wounds','disciple-of-life'],
 light:['burning-hands faerie-fire','warding-flare'],nature:['animal-friendship speak-with-animals','acolyte-of-nature'],
 tempest:['fog-cloud thunderwave','wrath-of-the-storm'],trickery:['charm-person disguise-self','blessing-of-the-trickster'],
 war:['divine-favor shield-of-faith','war-priest']
};
const patrons={archfey:['faerie-fire sleep','fey-presence'],fiend:['burning-hands command','dark-ones-blessing'],
 'great-old-one':['dissonant-whispers tashas-hideous-laughter','awakened-mind']};
const training={
 barbarian:['light medium shields','simple martial'],
 bard:['light','simple hand-crossbow longsword rapier shortsword'],
 cleric:['light medium shields','simple'],
 druid:['light medium shields','club dagger dart javelin mace quarterstaff scimitar sickle sling spear'],
 fighter:['light medium heavy shields','simple martial'],monk:['','simple shortsword'],
 paladin:['light medium heavy shields','simple martial'],ranger:['light medium shields','simple martial'],
 rogue:['light','simple hand-crossbow longsword rapier shortsword'],
 sorcerer:['','dagger dart sling quarterstaff crossbow'],warlock:['light','simple'],
 wizard:['','dagger dart sling quarterstaff crossbow']
};
// Independently normalized from the class columns in the official 2015 D&D
// Spell Lists v1.0. Sort lowercase, hyphen-separated IDs and join with spaces.
const arcane='184acdb59511a0f9ffdd6e099072c1a08d4dc78f17f6d23e04513a193a4b90bf';
const spells={
 bard:[11,21,'509df922294ac11cca38564528b7fe8904111990ca094c6bc1a6b03c5700e5d2','51f2ad0fb609a693b9247091fcb0200945d7cc2e0a2ff6d5b5f9532c666d6d4b'],
 cleric:[7,15,'73e267504c74d0b8e7800ca725422c7892f74e9231c28e5cd1d2abc5bcad078d','f635cffe6289b087585f2de6cfb7784d1046383efca4c2e338e6c130fe68cbcd'],
 druid:[8,16,'d540a9ba215228f8f300e079c654c2cdd9a954493ff6df16312d66ce42dbb025','a0ead02b1794346e9779ceed781ba0d40102e30f5b0722576ec6c4ca38384067'],
 sorcerer:[16,20,arcane,'ac3e0ebc33f6f931b8371dd1cba1899a827edc42f6ce344b082cffacdbd0f3b5'],
 warlock:[9,11,'b28ccf34c051ff2b3638af0eeffb45cc0625143dc14527ad38c9d193f841633b','1c725096c3e95971438bcabae83990f73988a881916e828f19e90696ee9ea110'],
 wizard:[16,30,arcane,'865f7935dc07f3e1833d1e1d90590363749dfdf874af8742d818890f339717bd']
};
const rituals=tokens('alarm comprehend-languages detect-magic detect-poison-and-disease find-familiar identify illusory-script purify-food-and-drink speak-with-animals tensers-floating-disk unseen-servant');
eq(sorted(C.ritualSpells),rituals);eq(sorted(Object.keys(C.classes)),Object.keys(baseline));
for(const [cls,[n,m,zero,one]] of Object.entries(spells)){
  const a=C.cantrips[cls],b=C.spells[cls];
  eq([a.length,b.length,hash(sorted(a).join(' ')),hash(sorted(b).join(' '))],[n,m,zero,one]);
  distinct([...a,...b]);
}
const effects=new Set(),actions=new Set();
const effectIds={},actionIds={};
function expected(cls,o,r){
 const [die,saves,count,casting,cantrips,known,features]=baseline[cls];
 const p=r.picks,sub=r.subclass;
 const mod=k=>Math.floor((o.scores[k]-10)/2);
 const required=tokens(features),limits={};
 const [armor,weapons]=training[cls].map(tokens);
 const charge=(name,n,reset='long-rest')=>limits[name]={max:n,reset};
 const requiredActions=[];
 eq([r.hitDie,r.saves,r.casting,r.slots,r.slotReset],[die,tokens(saves),casting,[casting?(cls==='warlock'?1:2):0,0,0],casting?(cls==='warlock'?'short-rest':'long-rest'):null]);
 eq(r.skills.length,count+(sub==='knowledge'?2:sub==='nature'?1:0));
 distinct([...r.skills,...o.skills]);distinct([...r.tools,...o.tools]);distinct([...r.languages,...o.languages]);
 distinct(r.actions);distinct(r.features);distinct(r.effects);
 for(const id of r.expertise)assert([...o.skills,...r.skills,...r.tools].includes(id));
 for(const id of r.tools)assert(Object.hasOwn(O.toolOptions,id));
 if(!['cleric','sorcerer','warlock'].includes(cls))eq(sub,null);
 if(cls!=='fighter')eq(r.fightingStyle,null);
 let bonus=[],always=[],extra=[];
 switch(cls){
 case 'barbarian':charge('rage',2);requiredActions.push('rage','end-rage');break;
 case 'bard':charge('bardic-inspiration',Math.max(1,mod('cha')));eq(r.tools.length,3);requiredActions.push('bardic-inspiration');break;
 case 'cleric':{
   const [ids,feature]=domains[sub];always=tokens(ids);required.push('domain-'+sub,feature);
   if(['life','war','tempest','nature'].includes(sub))armor.push('heavy');
   if(['tempest','war'].includes(sub))weapons.push('martial');
   if(['light','war','tempest'].includes(sub)){charge(feature,Math.max(1,mod('wis')));requiredActions.push(feature)}
   if(sub==='trickery')requiredActions.push(feature);
   if(sub==='knowledge'){
     eq(r.expertise,p['class-knowledge']);eq(r.languages.length,2);
     assert(!r.expertise.some(skill=>p['class-skills'].includes(skill)));
   }
   if(sub==='light'&&!o.spells.includes('light'))bonus=['light'];
   if(sub==='nature')bonus=p['class-nature-cantrip'];
   break;
 }
 case 'druid':eq(r.tools,['herbalism']);eq(r.languages,['Druidic']);break;
 case 'fighter':
   eq(p['class-style'],[r.fightingStyle]);charge('second-wind',1,'short-rest');
   required.push('style-'+r.fightingStyle);requiredActions.push('second-wind');
   if(r.fightingStyle==='protection')requiredActions.push('protection');
   break;
 case 'monk':eq(r.tools.length,1);requiredActions.push('martial-arts');break;
 case 'paladin':
   charge('lay-on-hands',5);charge('divine-sense',Math.max(0,mod('cha')+1));
   if(mod('cha')>=0)requiredActions.push('divine-sense');
   requiredActions.push('lay-on-hands');break;
 case 'ranger':
   eq(r.terrain,p['class-terrain'][0]);eq([r.favoredEnemy.kind],p['class-enemy']);
   eq(r.favoredEnemy.races.length,r.favoredEnemy.kind==='humanoids'?2:0);assert(r.languages.length<=1);
   {
     const {kind,races}=r.favoredEnemy;
     const tongues=kind==='humanoids'?races.map(k=>C.humanoids[k]):C.enemyLanguages[kind];
     const available=sorted(new Set(tongues.filter(s=>!o.languages.includes(s))));
     const menu=r.fields.find(f=>f.id==='class-languages');
     eq(sorted(Object.keys(menu?.options||{})),available);
     eq(r.languages,p['class-languages']||[]);
   }
   break;
 case 'rogue':eq(r.expertise,p['class-expertise']);eq(r.tools,['thieves']);requiredActions.push('sneak-attack');break;
 case 'sorcerer':
   required.push(sub);
   if(sub==='wild-magic'){
     charge('tides-of-chaos',1);required.push('wild-magic-surge','tides-of-chaos');requiredActions.push('tides-of-chaos');
   }else{
     eq(sub,'draconic-bloodline');eq(r.hpPerLevel,1);eq(p['class-dragon'],[r.ancestor.kind]);
     required.push('dragon-ancestor','draconic-resilience');assert([...o.languages,...r.languages].includes('Draconic'));
   }
   break;
 case 'warlock':
   extra=tokens(patrons[sub][0]);required.push('patron-'+sub,patrons[sub][1]);
   if(sub==='archfey')charge('fey-presence',1,'short-rest');
   if(sub!=='fiend')requiredActions.push(patrons[sub][1]);
   break;
 case 'wizard':charge('arcane-recovery',1,'day');requiredActions.push('arcane-recovery');break;
 }
 eq(sorted(r.armor),sorted(armor));eq(sorted(r.weapons),sorted(weapons));
 eq(r.resources,limits);eq(sorted(r.features),sorted(required));
 eq(r.bonusCantrips,bonus);eq(r.expanded,extra);eq(r.alwaysPrepared,always);
 eq(r.cantrips.length,cantrips+bonus.length);
 for(const key of ['book','cantrips','learned','prepared','rituals'])distinct(r[key]);
 if(casting){
   eq(r.cantrips,[...p['class-cantrips'],...bonus]);
   assert(p['class-cantrips'].every(id=>C.cantrips[cls].includes(id)));
   if(known){
     eq(r.learned.length,known);eq(r.prepared,r.learned);eq(r.learned,p['class-known']);
     assert(r.learned.every(id=>[...C.spells[cls],...extra].includes(id)));
   }else{
     eq(p['class-prepared'].length,Math.max(1,1+mod(casting)));
     if(cls==='wizard'){eq(r.book.length,6);eq(r.book,p['class-book']);eq(r.learned,r.book)}
     else eq(sorted(r.learned),sorted(new Set([...C.spells[cls],...always])));
     eq(r.prepared,[...p['class-prepared'],...always]);
     assert(r.prepared.every(id=>r.learned.includes(id)));
   }
   const pool=cls==='wizard'?r.book:['bard','druid','cleric'].includes(cls)?r.prepared:[];
   eq(sorted(r.rituals),sorted(rituals.filter(id=>pool.includes(id))));
   requiredActions.push(...r.cantrips,...r.prepared,...r.rituals.map(id=>'ritual-'+id));
 }else for(const key of ['learned','prepared','book','rituals'])eq(r[key],[]);
 eq(sorted(r.actions),sorted(requiredActions));
 eq(sorted(r.effects),sorted(new Set([...required,...requiredActions])));
 for(const id of r.effects){
   assert(/^[a-z]+(?:-[a-z]+)*$/.test(id));
   effects.add(id);(effectIds[cls]??=new Set()).add(id);
 }
 for(const id of r.actions){actions.add(id);(actionIds[cls]??=new Set()).add(id)}
}

// Check the integration owner's source choices and expected sheets exactly.
const fixture=JSON.parse(fs.readFileSync(path.join(dir,'party43.json'),'utf8'));
eq(fixture.revision,'2014.core.2');
const {ally,...hero}=fixture.draft;
for(const [seat,d] of Object.entries({hero,ally})){
  const {actor,profile,origin,gear}=K.review(d,seat);
  assert(C.inspect(d,origin).valid);
  const values={...actor,...profile,load:gear.load};
  if(Object.hasOwn(profile,'loadHundredths'))eq(profile.loadHundredths,Math.round(gear.load*100));
  for(const [key,value] of Object.entries(fixture.expected[seat]))
    eq(values[key],value,seat+' '+key);
}
const make=(cls,origin='Human',background='Soldier',picks={})=>({
  creator:2,cls,origin,background,name:'Example',
  ability:{method:'standard',base:{str:15,dex:14,con:13,int:12,wis:10,cha:8},rolls:[]},picks
});
const index=new Map(),groups={},coverage={},seeds=[],examples={};
const forms={
  Human:[null],Dwarf:['Hill','Mountain'],Elf:['High','Wood','Drow'],Halfling:['Lightfoot','Stout'],
  Dragonborn:[null],Gnome:['Forest','Rock'],'Half-Elf':[null],'Half-Orc':[null],Tiefling:[null]
};
eq(sorted(Object.keys(O.races)),sorted(Object.keys(forms)));
eq(Object.keys(O.backgrounds).length,13);
function observe(d){
  const o=O.resolve(d),r=C.resolve(d,o);
  expected(d.cls,o,r);
  const final={...d,picks:{...o.picks,...r.picks}};
  assert(C.inspect(final,o).valid);
  eq(Object.keys(r.picks),r.fields.map(f=>f.id));
  for(const {id,count,options,group} of r.fields){
    assert(id.startsWith('class-')&&['Class','Spells'].includes(group));
    eq(r.picks[id].length,count);
    distinct(r.picks[id]);
    for(const value of Object.keys(options)){
      const key=[d.cls,id,value].join('/');
      if(!index.has(key))index.set(key,{d,id,value});
    }
  }
  return r;
}
let matrix=0;
for(const cls of Object.keys(baseline)){
  const defaultDraft=K.defaults(cls);
  for(const seat of ['hero','ally'])eq(K.profile(K.actor(defaultDraft,seat)),K.review(defaultDraft,seat).profile);
  const {fields,...example}=K.review(defaultDraft).training;
  examples[cls]=example;
  for(const [origin,races] of Object.entries(forms))for(const subrace of races)for(const bg of Object.keys(O.backgrounds)){
    observe(make(cls,origin,bg,subrace?{'origin-subrace':[subrace]}:{}));
    matrix++;
  }
}
eq(matrix,2184);

// Trigger options invisible on a fresh sheet, including exhausted training lists.
for(const [cls,ids] of Object.entries({cleric:Object.keys(domains),warlock:Object.keys(patrons),
    sorcerer:['wild-magic','draconic-bloodline']}))for(const id of ids){
  for(const origin of ['Human','Half-Orc','Dragonborn'])for(const bg of ['Acolyte','Sage','FolkHero','Soldier'])
    observe(make(cls,origin,bg,{'class-subclass':[id]}));
}
for(const skill of C.catalog.bard.skills)observe(make('rogue','Human','Sage',{'bg-plan':['custom'],'bg-skills':[skill]}));
for(const spell of C.spells.wizard)observe(make('wizard','Gnome','Urchin',{'class-book':[spell]}));
for(const origin of ['Human','Half-Orc','Dragonborn']){
  for(const enemy of Object.keys(C.enemyLanguages))observe(make('ranger',origin,'Soldier',{'class-enemy':[enemy]}));
  for(const id of Object.keys(C.humanoids))observe(make('ranger',origin,'Soldier',{'class-enemy':['humanoids'],'class-humanoids':[id]}));
}
for(const d of [
  make('cleric','Half-Elf','Acolyte',{'origin-skills':['History','Medicine']}),
  make('cleric','Half-Elf','Acolyte',{'origin-skills':['Persuasion','Medicine']}),
  make('cleric','Half-Elf','FolkHero',{'class-subclass':['nature'],'origin-skills':['Nature','Acrobatics']}),
  make('cleric','Half-Elf','FolkHero',{'class-subclass':['nature'],'origin-skills':['Nature','History'],'class-skills':['Medicine','Religion']}),
  make('cleric','Half-Elf','FolkHero',{'class-subclass':['nature'],'origin-skills':['Nature','History'],'class-skills':['Persuasion','Religion']}),
  make('cleric','Human','Acolyte',{'class-subclass':['knowledge'],'class-knowledge':['Nature','Religion'],'class-skills':['Medicine','Persuasion']}),
  make('cleric','Human','Sage',{'class-subclass':['knowledge'],'class-skills':['Medicine','Persuasion']}),
  make('cleric','Human','FolkHero',{'class-subclass':['knowledge'],'class-knowledge':['Nature','History'],'class-skills':['History','Religion']}),
  make('cleric','Human','FolkHero',{'class-subclass':['knowledge'],'bg-plan':['custom'],'bg-skills':['Nature','Religion'],'class-skills':['History','Insight']}),
  make('cleric','Elf','Acolyte',{'class-subclass':['light'],'origin-cantrip':['light']})
])observe(d);

// For each unique (class, field, selection), choose that option in the editor
// and compare both restored sheets with the independently resolved class.
// A changed selection can expose more fields. Map iteration visits them too.
for(const {d,id,value} of index.values()){
  const picks={...d.picks,[id]:[value,...(d.picks[id]||[])]};
  const draft=K.adjust({...d,picks});
  eq(draft.picks[id][0],value,d.cls+' '+id+' '+value);
  const r=observe(draft);
  const cases=(groups[d.cls]??={});
  cases[id]=(cases[id]||0)+1;
  for(const seat of ['hero','ally']){
    const {actor:a,profile:p,origin:o,training:t,gear:g}=K.review(draft,seat);
    eq(t,r);
    eq(a.id,seat);
    eq([p.casting,p.style,p.subclass],[r.casting,r.fightingStyle,r.subclass]);
    eq(p.saveProficiencies,r.saves);
    eq(p.trained,[...o.skills,...r.skills]);
    eq(p.expertise,r.expertise);
    eq(p.features,[...new Set([...o.features,...r.features])]);
    eq([a.cantrips,a.learned,a.prepared,a.slots],[r.cantrips,r.learned,r.prepared,r.slots]);
    eq(p.maxSlots,r.slots);eq(p.actions,r.actions);eq(p.resourceLimits,r.resources);
    eq(a.hp,Math.max(1,r.hitDie+Math.floor((o.scores.con-10)/2)+o.hpPerLevel+(r.hpPerLevel||0)));
    for(const [key,limit] of Object.entries(r.resources))
      eq(({'second-wind':a.wind,'arcane-recovery':a.recovery})[key]??a.resources[key],limit.max);
    assert(!g.overCapacity);
    eq(K.profile(a),p);
  }
  const ID=JSON.stringify([d.origin,d.background,d.picks]);
  const row=(coverage[d.cls]??={});
  if(!seeds.includes(ID))seeds.push(ID);
  (row[id]??={})[value]=seeds.indexOf(ID);
}

// Independent choice counts ensure that deleting an option cannot turn a
// coverage failure into a smaller passing index.
const sizes={
  barbarian:{skills:6},
  bard:{skills:18,tools:10,cantrips:11,known:21},
  cleric:{skills:5,subclass:7,cantrips:7,prepared:15,knowledge:4,languages:7,replacement:13,
    'knowledge-replacement':18,'nature-skill':3,'nature-cantrip':8,'nature-replacement':15},
  druid:{skills:8,cantrips:8,prepared:16},
  fighter:{skills:8,style:6},
  monk:{skills:6,tools:27},
  paladin:{skills:6},
  ranger:{skills:8,enemy:14,languages:20,terrain:8,humanoids:16},
  rogue:{skills:11,expertise:19},
  sorcerer:{skills:6,subclass:2,dragon:10,cantrips:16,known:20},
  warlock:{skills:7,subclass:3,cantrips:9,known:17},
  wizard:{skills:6,cantrips:16,book:30,prepared:30}
};
for(const [cls,fields] of Object.entries(sizes))
  eq(groups[cls],Object.fromEntries(Object.entries(fields).map(([id,n])=>['class-'+id,n])),cls);
eq(sorted(Object.keys(coverage.rogue['class-expertise'])),sorted([...C.catalog.bard.skills,'thieves']));

// Exercise score-sensitive preparation and recharge limits. Scores are
// before the origin bonus. Resolve custom rolls independently of starting gear.
let scores=0;
for(const [cls,origin,field] of [
  ['bard','Half-Elf'],['cleric','Dwarf','war'],['cleric','Elf','tempest'],['cleric','Human','light'],
  ['druid','Dwarf'],['paladin','Tiefling'],['wizard','Gnome']
])for(let score=3;score<=18;score++){
  const d=make(cls,origin,'Soldier',field?{'class-subclass':[field]}:{});
  d.ability.method='manual';
  for(const k of Object.keys(d.ability.base))d.ability.base[k]=score;
  const draft=K.adjust(d);
  const {origin:o,training:r}=K.review(draft);
  expected(cls,o,r);
  if(cls==='wizard'&&score===18)eq(r.prepared.length,6);
  if(cls==='paladin'&&score===3)eq(r.resources['divine-sense'].max,0);
  scores++;
}
eq(scores,112);

const rejections=[];
function reject(d,id,kind,input){
  const picks={...d.picks};
  if(input===undefined)delete picks[id];
  else picks[id]=input;
  const bad={...d,picks},checked=C.inspect(bad,O.resolve(bad));
  assert(!checked.valid&&checked.errors.some(x=>x.field===id),[d.cls,id,kind].join(' '));
  assert.throws(()=>K.review(bad));
  rejections.push([d.cls,id,kind]);
}
const seen=new Set();
for(const {d,id} of index.values()){
  if(seen.has(d.cls+'/'+id))continue;
  seen.add(d.cls+'/'+id);
  const draft=K.adjust(d),selected=draft.picks[id];
  reject(draft,id,'missing');
  reject(draft,id,'excess',[...selected,selected[0]]);
  reject(draft,id,'wrong list',['constructor',...selected.slice(1)]);
  reject(draft,id,'scalar',selected[0]);
  if(selected.length>1)reject(draft,id,'duplicate',selected.map(()=>selected[0]));
}
for(const cls of Object.keys(baseline)){
  const draft=K.defaults(cls);
  if(!['cleric','sorcerer','warlock'].includes(cls))reject(draft,'class-subclass','premature subclass',['life']);
  if(!baseline[cls][3])reject(draft,'class-cantrips','premature casting',['light']);
}
const wizard=K.defaults('wizard'),cleric=K.defaults('cleric'),rogue=K.defaults('rogue'),warlock=K.defaults('warlock');
const replace=(d,id,what,value)=>reject(d,id,what,[value,...d.picks[id].slice(1)]);
replace(wizard,'class-book','wrong spell list','healing-word');
replace(wizard,'class-prepared','absent from spellbook','find-familiar');
replace(cleric,'class-prepared','already always prepared','bless');
replace(rogue,'class-expertise','untrained skill','Medicine');
const knowledge=K.adjust(make('cleric','Human','Soldier',{'class-subclass':['knowledge'],'class-skills':['History','Insight']}));
replace(knowledge,'class-knowledge','duplicate cleric skill','History');
replace(warlock,'class-known','different patron','dissonant-whispers');
replace(warlock,'class-subclass','different class','wild-magic');
reject(rogue,'class-style','another class style',['archery']);
for(const cls of ['constructor','__proto__','toString','unsupported'])assert.throws(()=>C.resolve({cls},{}),/supported class/);

// Scope outputs to each build and preserve compatible choices across edits.
const old=K.defaults('wizard');
const resolved=C.resolve(old,O.resolve(old));
resolved.saves.pop();
resolved.fields[0].options.Medicine='Changed';
resolved.picks['class-prepared'].length=0;
resolved.book.length=0;
resolved.resources['arcane-recovery'].max=9;
eq(C.resolve(old,O.resolve(old)),K.review(old).training);
const switched=K.adjust({...cleric,picks:{...cleric.picks,'class-subclass':['knowledge']}});
eq(switched.picks['class-skills'],cleric.picks['class-skills']);
assert(switched.picks['class-knowledge']);
const returned=K.adjust({...switched,picks:{...switched.picks,'class-subclass':['life']}});
eq(returned,cleric);

const counts={revision:fixture.revision,moduleSHA256:hash(source),matrix,selections:index.size,
  seatReconstructions:2*index.size,scoreCases:scores,invalidChoices:rejections.length,
  classes:Object.keys(groups).length,fields:seen.size,actions:actions.size,effects:effects.size};
const flatten=byClass=>Object.fromEntries(Object.keys(baseline).map(cls=>[cls,sorted(byClass[cls]||[])]));
const report={...counts,groups,examples,actionIds:flatten(actionIds),effectIds:flatten(effectIds),
  ability:make('fighter').ability,seeds:seeds.map(v=>JSON.parse(v)),coverage,rejections};
const file=path.join(dir,'classes43-options.json');
if(process.argv.includes('--write'))fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');
else eq(JSON.parse(fs.readFileSync(file,'utf8')),report);
console.log(JSON.stringify(counts,null,2));
