'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');

const api=vm.runInNewContext(readFileSync(join(__dirname,'../game/creator-origins.js'),'utf8')+'\nCreatorOrigins');
const base={str:15,dex:14,con:13,int:12,wis:10,cha:8};
const draft={creator:2,cls:'fighter',origin:'Human',background:'Soldier',ability:{method:'standard',base},picks:{}};
function resolve(changes,opts){
  return structuredClone(api.resolve({...draft,...changes},opts));
}
const options=(result,id)=>result.fields.find(field=>field.id===id).options;
const forms=[ // origin, subrace, bonuses, speed, size, darkvision, extra skills, extra tools, languages
  ['Human',null,{str:1,dex:1,con:1,int:1,wis:1,cha:1},30,'Medium',0,0,0,2],
  ['Dwarf','Hill',{con:2,wis:1},25,'Medium',60,0,1,2],
  ['Dwarf','Mountain',{con:2,str:2},25,'Medium',60,0,1,2],
  ['Elf','High',{dex:2,int:1},30,'Medium',60,1,0,3],
  ['Elf','Wood',{dex:2,wis:1},35,'Medium',60,1,0,2],
  ['Elf','Drow',{dex:2,cha:1},30,'Medium',120,1,0,2],
  ['Halfling','Lightfoot',{dex:2,cha:1},25,'Small',0,0,0,2],
  ['Halfling','Stout',{dex:2,con:1},25,'Small',0,0,0,2],
  ['Dragonborn',null,{str:2,cha:1},30,'Medium',0,0,0,2],
  ['Gnome','Forest',{int:2,dex:1},25,'Small',60,0,0,2],
  ['Gnome','Rock',{int:2,con:1},25,'Small',60,0,1,2],
  ['Half-Elf',null,{str:1,dex:1,cha:2},30,'Medium',60,2,0,3],
  ['Half-Orc',null,{str:2,con:1},30,'Medium',60,1,0,2],
  ['Tiefling',null,{int:1,cha:2},30,'Medium',60,0,0,2]
];
const backgrounds={ // gp, extra languages, fixed background skills
  Acolyte:[15,2,'Insight','Religion'],Charlatan:[15,0,'Deception','Sleight of Hand'],
  Criminal:[15,0,'Deception','Stealth'],Entertainer:[15,0,'Acrobatics','Performance'],
  FolkHero:[10,0,'Animal Handling','Survival'],GuildArtisan:[15,1,'Insight','Persuasion'],
  Hermit:[5,1,'Medicine','Religion'],Noble:[25,1,'History','Persuasion'],
  Outlander:[10,1,'Athletics','Survival'],Sage:[10,2,'Arcana','History'],
  Sailor:[10,0,'Athletics','Perception'],Soldier:[10,0,'Athletics','Intimidation'],
  Urchin:[10,0,'Sleight of Hand','Stealth']
};

test('all 14 forms × 13 standard backgrounds rebuild identically, including fixed class tools',()=>{
  assert.deepEqual(Object.keys(api.races),Array.from(new Set(forms.map(f=>f[0]))));
  assert.deepEqual(Object.keys(api.backgrounds),Object.keys(backgrounds));
  for(const [origin,subrace,bonus,speed,size,darkvision,s,t,l] of forms){
    for(const [background,[gold,n,...skills]] of Object.entries(backgrounds)){
      for(const cls of ['fighter','rogue','druid']){
        const input={cls,origin,background,picks:subrace?{'origin-subrace':[subrace]}:{}};
        const result=resolve(input);
        assert.deepEqual(resolve({...input,picks:result.picks}),result);
        assert.deepEqual([result.subrace,result.speed,result.size,result.darkvision,result.gold],
          [subrace,speed,size,darkvision,gold]);
        for(const key of Object.keys(base))assert.equal(result.scores[key],base[key]+(bonus[key]||0));
        assert.equal(result.skills.length,s+2);
        assert.equal(result.tools.length,t+2-n);
        assert.equal(result.languages.length,l+n);
        assert.ok(skills.every(skill=>result.skills.includes(skill)));
        assert.ok(result.languages.includes('Common'));
        if(cls==='rogue')assert.ok(!result.tools.includes('thieves'));
        if(cls==='druid')assert.ok(!result.tools.includes('herbalism'));
        for(const key of ['skills','tools','languages','features']){
          assert.equal(result[key].length,new Set(result[key]).size);
        }
        assert.ok(result.backgroundGear.length>0);
        for(const gear of result.backgroundGear){
          assert.ok(gear.name&&gear.weight>=0&&Number.isInteger(gear.quantity)&&gear.quantity>0);
        }
        assert.deepEqual(result.fields.map(f=>f.id),Object.keys(result.picks));
        for(const {id,label,count,options} of result.fields){
          assert.match(id,/^(origin|bg)-[a-z-]+$/);
          assert.ok(label&&Number.isInteger(count)&&count>0);
          assert.equal(new Set(result.picks[id]).size,count);
          assert.ok(result.picks[id].every(k=>typeof k==='string'&&Object.hasOwn(options,k)));
        }
      }
    }
  }
});

test('flexible bonuses and overlapping skills never double-count or mutate the submitted draft',()=>{
  const picks={'origin-abilities':['wis','cha','wis','int'],'origin-skills':['Stealth','Deception'],
    'bg-skill-replacement':['Medicine','Stealth','Religion'],'origin-language':['Elvish','Giant']};
  const before=structuredClone(picks);
  const r=resolve({origin:'Half-Elf',background:'Criminal',picks});
  assert.deepEqual(r.picks['origin-abilities'],['wis','int']);
  assert.deepEqual(r.scores,{...base,wis:11,int:13,cha:10});
  assert.deepEqual(r.skills,['Stealth','Deception','Medicine','Religion']);
  assert.deepEqual(r.languages,['Common','Elvish','Giant']);
  assert.ok(!('cha' in options(r,'origin-abilities')));
  assert.deepEqual(picks,before);
  const soldier=resolve({origin:'Half-Orc',picks:{'bg-skill-replacement':['Perception']}});
  assert.deepEqual(soldier.skills,['Intimidation','Athletics','Perception']);
  const sailor=resolve({origin:'Elf',background:'Sailor'});
  assert.ok(!('Perception' in options(sailor,'bg-skill-replacement')));
  assert.ok(sailor.skills.includes('Perception'));
});

test('class reservations, conflicts and optional language grants stay separate',()=>{
  const r=resolve({background:'Urchin',picks:{
    'origin-language':['Elvish','Sylvan'],'bg-skill-replacement':['Nature'],
    'bg-tool-replacement':['disguise','thieves','smith']
  }},{classSkills:['Stealth'],classTools:['thieves'],classLanguages:['Elvish'],languageOptions:{Sylvan:'Sylvan'}});
  assert.deepEqual(r.tools,['disguise','smith']);
  assert.deepEqual(r.skills,['Sleight of Hand','Nature']);
  assert.deepEqual(r.languages,['Common','Sylvan']);
  assert.ok(!('Elvish' in options(r,'origin-language')));
  const hermit=resolve({cls:'druid',background:'Hermit',picks:{'bg-tool-replacement':['brewer']}});
  assert.deepEqual(hermit.tools,['brewer']);
  assert.ok(hermit.backgroundGear.some(item=>item.name==='Herbalism kit'));
  const rock=resolve({origin:'Gnome',background:'FolkHero',picks:{'origin-subrace':['Rock'],'bg-artisan':['tinker']}});
  assert.ok(!('tinker' in options(rock,'bg-artisan')));
  assert.ok(rock.tools.includes('tinker'));
});

test('custom training picks any two skills, a feature and exactly two language or tool slots',()=>{
  for(const count of [0,1,2]){
    const r=resolve({cls:'rogue',background:'Noble',picks:{
      'bg-plan':['custom'],'bg-feature':['Sage'],'bg-skills':['Arcana','Arcana','Perception'],
      'bg-language-count':[String(count)],'bg-languages':['Elvish','Orc','Goblin'],
      'bg-tools':['thieves','poisoner','mason','dice']
    }});
    assert.deepEqual(r.skills,['Arcana','Perception']);
    assert.equal(r.backgroundFeature,'Researcher');
    assert.equal(Object.keys(options(r,'bg-feature')).length,15);
    assert.deepEqual(r.languages,['Common','Elvish',...['Orc','Goblin'].slice(0,count)]);
    assert.deepEqual(r.tools,['mason','dice'].slice(0,2-count));
    assert.equal(r.gold,25);
    assert.equal('bg-game' in r.picks,false);
    assert.equal('bg-tools' in r.picks,count<2);
    assert.equal('bg-languages' in r.picks,count>0);
    assert.ok(r.backgroundGear.some(item=>item.name==='Signet ring'));
  }
});

test('all five variants keep independent equipment and optional features',()=>{
  const variant=(background,name,picks={})=>resolve({background,picks:{'bg-variant':[name],...picks}});
  assert.equal(variant('Criminal','Spy').variant,'Spy');
  const gladiator=variant('Entertainer','Gladiator',{'bg-instrument':['horn'],'bg-instrument-item':['net']});
  assert.deepEqual(gladiator.tools,['disguise','horn']);
  assert.ok(gladiator.backgroundGear.some(item=>item.name==='Net'&&item.weight===3));
  const merchant=variant('GuildArtisan','GuildMerchant',{'bg-trade':['language']});
  assert.equal(merchant.languages.length,4);
  assert.equal(merchant.tools.length,0);
  assert.ok(merchant.backgroundGear.some(item=>item.name==='Mule and cart'&&item.weight===0));
  assert.equal(variant('Noble','Knight').backgroundFeature,'Retainers');
  assert.equal(variant('Sailor','Pirate').backgroundFeature,'Bad Reputation');
  assert.equal(variant('Noble','Knight',{'bg-feature':['Noble']}).backgroundFeature,'Position of Privilege');
});

test('starting funds suppress only the background package and its selectors',()=>{
  for(const background of Object.keys(backgrounds)){
    const kit=resolve({background});
    const funds=resolve({background,picks:{...kit.picks,'gear-mode':['funds']}});
    assert.deepEqual(funds.backgroundGear,[]);
    assert.equal(funds.gold,0);
    for(const key of ['skills','tools','languages','traits'])assert.deepEqual(funds[key],kit[key]);
    assert.ok(!funds.fields.some(f=>/(-item|bg-symbol|bg-favor|bg-prayer|bg-prop)$/.test(f.id)));
    assert.deepEqual(resolve({background,picks:funds.picks}),kit);
  }
});

test('ancestry grants include proficiencies, hp, resistances and level-one innate casting',()=>{
  const form=(origin,id)=>resolve({origin,picks:{'origin-subrace':[id]}});
  assert.equal(form('Dwarf','Hill').hpPerLevel,1);
  const mountain=form('Dwarf','Mountain');
  assert.equal(mountain.hpPerLevel,0);
  assert.deepEqual(mountain.armorProficiencies,['light','medium']);
  assert.deepEqual(mountain.resistances,['poison']);
  assert.ok(mountain.weaponProficiencies.includes('warhammer'));
  const high=resolve({origin:'Elf',picks:{'origin-cantrip':['mage-hand']}});
  assert.equal(Object.keys(options(high,'origin-cantrip')).length,16);
  assert.deepEqual(high.spells,['mage-hand']);
  assert.equal(high.casting,'int');
  for(const [origin,id,spell,stat] of [['Elf','Drow','dancing-lights','cha'],
      ['Gnome','Forest','minor-illusion','int'],['Tiefling',null,'thaumaturgy','cha']]){
    const r=form(origin,id);
    assert.deepEqual([r.spells,r.casting],[[spell],stat]);
  }
  const ancestry=options(resolve({origin:'Dragonborn'}),'origin-ancestry');
  assert.equal(Object.keys(ancestry).length,10);
  for(const id of Object.keys(ancestry)){
    const r=resolve({origin:'Dragonborn',picks:{'origin-ancestry':[id]}});
    assert.deepEqual(r.resistances,[r.breath.damage]);
    const cone=['Gold','Green','Red','Silver','White'].includes(id);
    assert.equal(r.breath.feet,cone?15:30);
    assert.equal(r.breath.shape,cone?'cone':'line');
    assert.equal(r.breath.save,['Green','Silver','White'].includes(id)?'con':'dex');
  }
});

test('invalid fixed choices fail while stale and illegal optional picks are discarded',()=>{
  for(const origin of ['__proto__','toString','Variant Human',['Elf']])assert.throws(()=>resolve({origin}));
  assert.throws(()=>resolve({background:'constructor'}));
  for(const dex of [undefined,'10',2,19,10.5])assert.throws(()=>resolve({ability:{base:{...base,dex}}}));
  const elf=resolve({origin:'Elf',background:'Noble'});
  const r=resolve({picks:{...elf.picks,'bg-plan':'custom','bg-game':['constructor','__proto__'],'origin-language':[] }});
  assert.deepEqual(r,resolve({}));
  r.fields[0].options.madeUp='New';
  assert.ok(!('madeUp' in resolve({}).fields[0].options));
});
