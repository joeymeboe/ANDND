// Isolated, public 2014 level-one fixtures. No browser, network or campaign state.
'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../game/creator-gear.js'),'utf8');
const Gear=vm.runInThisContext('(()=>{'+source+';return CreatorGear})()');
const scores={str:15,dex:14,con:12,wis:16,int:9,cha:10};
const base={scores,speed:30,backgroundGear:[],gold:0};
const picks=o=>Object.fromEntries(Object.entries(o).map(([key,v])=>['gear-'+key,[String(v)]]));
const item=(g,key)=>g.inventory.find(i=>i.type===key);
const field=(g,key)=>g.fields.find(f=>f.id==='gear-'+key);
function build(cls,choices={},props={},origin='Human',id='hero'){
  const draft={creator:2,cls,origin,picks:picks(choices)};
  const o={...base,...props};
  const g=Gear.resolve(draft,o,id);
  // Reopening a draft sends the same canonical fields and no extra grants.
  assert.deepEqual(Gear.resolve({...draft,picks:g.picks},o,id),g);
  assert.equal(g.fields.length,Object.keys(g.picks).length);
  for(const f of g.fields){
    assert.equal(f.count,1);assert.equal(f.group,'Equipment');
    assert(f.id.startsWith('gear-'));assert.equal(g.picks[f.id].length,1);
    assert(Object.hasOwn(f.options,g.picks[f.id][0]));
  }
  assert.equal(new Set(g.inventory.map(x=>x.id)).size,g.inventory.length);
  for(const row of g.inventory){
    assert.equal(row.owner,id);assert(row.id.startsWith(id+'-'));
    assert(row.quantity>0&&Number.isInteger(row.quantity));assert(row.weight>=0);
  }
  return g;
}
// Every class has its own package, primary action, and alternative wealth.
const cases={
  barbarian:[13,'greataxe',78,2,'explorer','javelin',4],
  bard:[13,'rapier',51,5,'diplomat','lute',1],
  cleric:[18,'mace',80.5,5,'priest','shield',1],
  druid:[15,'scimitar',78,2,'explorer','wood-shield',1],
  fighter:[18,'longsword',132,5,'dungeon','bolts',1],
  monk:[15,'shortsword',66,5,'dungeon','dart',10],
  paladin:[18,'longsword',93,5,'priest','javelin',5],
  ranger:[13,'shortsword',79.5,5,'dungeon','shortsword',2],
  rogue:[13,'rapier',66.5,4,'burglar','dagger',2],
  sorcerer:[12,'crossbow',72,3,'dungeon','dagger',2],
  warlock:[13,'crossbow',31.5,4,'scholar','dagger',3],
  wizard:[12,'quarterstaff',19,4,'scholar','book',1]
};
for(const [cls,[ac,weapon,load,dice,pack,type,quantity]] of Object.entries(cases)){
  const g=build(cls);
  assert.deepEqual([g.ac,g.attack.id,g.load],[ac,weapon,load],cls);
  assert.equal(g.attack.bonus,4,cls);assert.equal(item(g,type).quantity,quantity);
  assert(item(g,pack).contents.every(i=>i.name&&i.quantity>0));
  const rolls=Gear.rollFunds(cls,()=>4);
  const funds=Gear.resolve({cls,picks:{...picks({mode:'funds'}),...rolls}},base);
  assert.equal(funds.gold,dice*4*(cls==='monk'?1:10));
  assert.deepEqual(funds.dice,Array(dice).fill(4));
  assert.equal(funds.inventory.length,0);
  assert.equal(funds.attack.id,'unarmed');
}
assert.throws(()=>Gear.rollFunds('fighter',()=>5),/d4/);
assert.throws(()=>Gear.rollFunds('rogue',()=>2.5),/d4/);
assert.throws(()=>Gear.rollFunds('constructor'),/class/);
assert.throws(()=>Gear.resolve({cls:'fighter'},base,'third'),/adventurer/);
// Copies must stay independent, including each nested pack.
const fighter=build('fighter',{},{gold:10,backgroundGear:[{name:'Common clothes',weight:3,quantity:1},
  {name:'Badge',weight:0,quantity:2}]});
assert.equal(fighter.load,135.2);assert.equal(fighter.copper,1000);
assert.equal(fighter.capacity,225);assert.equal(fighter.overCapacity,false);
assert.equal(fighter.stealthDisadvantage,true);
assert.equal(item(fighter,'dungeon').weight,61.5);
const torch=contents=>contents.find(i=>i.type==='torch');
torch(item(fighter,'dungeon').contents).quantity=99;
assert.equal(torch(item(build('fighter'),'dungeon').contents).quantity,10);
assert.equal(item(build('barbarian'),'explorer').weight,59);
assert.deepEqual(build('wizard').unknownWeights,['Bag of sand','Small knife']);
// Conditional choices, legal stacked duplicates, and actions after edits.
const odd=build('barbarian',{martial:'greatsword',simple:'javelin'});
assert.equal(item(odd,'javelin').quantity,5);assert.equal(odd.attack.dice,2);assert.equal(odd.attack.die,6);
const bard=build('bard',{primary:'dagger',instrument:'panflute',pack:'entertainer'});
assert.equal(item(bard,'dagger').quantity,2);assert(item(bard,'panflute'));
assert.equal(item(bard,'entertainer').weight,38);assert.equal(Object.keys(field(bard,'instrument').options).length,10);
const altCleric={primary:'warhammer',armor:'mail',simple:'spear',symbol:'reliquary',pack:'explorer'};
const light=build('cleric',altCleric,{subclass:'light'});
assert.equal(field(light,'primary'),undefined);assert(!field(light,'armor').options.mail);
assert.equal(light.attack.id,'mace');assert.equal(light.armor,'scale');
const life=build('cleric',altCleric,{subclass:'life'});
assert.equal(life.armor,'mail');assert.equal(life.attack.id,'mace');
const war=build('cleric',altCleric,{subclass:'war'});
assert.equal(war.attack.id,'warhammer');assert(item(war,'reliquary'));assert(item(war,'spear'));
assert(!item(war,'crossbow'));assert(!item(war,'bolts'));
const dwarf=build('cleric',altCleric,{subclass:'life',speed:25,scores:{...scores,str:8}},'Dwarf','ally');
assert.equal(dwarf.attack.id,'warhammer');assert.equal(dwarf.speed,25);
const druid=build('druid',{offhand:'sling',primary:'dagger',focus:'totem'});
assert.equal(druid.ac,13);assert.equal(druid.shield,false);assert.equal(druid.attack.id,'dagger');
assert(item(druid,'totem'));assert(!druid.attacks.some(a=>a.id==='sling'));
const twin=build('fighter',{armor:'leather',martial:'rapier',offhand:'rapier',extra:'handaxe',pack:'explorer'});
assert.equal(twin.ac,13);assert.equal(twin.stealthDisadvantage,false);assert.equal(twin.attack.id,'rapier');
assert.equal(item(twin,'rapier').quantity,2);assert.equal(item(twin,'handaxe').quantity,2);
assert(item(twin,'longbow'));assert(item(twin,'arrows'));assert(!item(twin,'shield'));
const slow=build('fighter',{},{scores:{...scores,str:8},fightingStyle:'defense'});
assert.equal(slow.ac,19);assert.equal(slow.speed,20);assert.equal(slow.overCapacity,true);
const stowed=build('fighter',{wear:'none',guard:'none'},{scores:{...scores,str:8},fightingStyle:'defense'});
assert.equal(stowed.ac,12);assert.equal(stowed.speed,30);assert.equal(stowed.stealthDisadvantage,false);
const two=build('fighter',{grip:'two'},{fightingStyle:'dueling'});
assert.equal(two.ac,16);assert.equal(two.attack.die,10);assert.equal(two.attack.damage,2);
assert.equal(field(two,'guard'),undefined);assert.equal(item(two,'shield').equipped,false);
assert.equal(build('fighter',{},{fightingStyle:'dueling'}).attack.damage,4);
const archer=build('fighter',{ready:'crossbow'},{fightingStyle:'archery'});
assert.equal(archer.attack.bonus,6);assert.equal(archer.shield,false);
const monk=build('monk',{primary:'spear',pack:'explorer'},{scores:{...scores,str:9}});
assert.equal(monk.attack.ability,'dex');assert.equal(monk.attack.finesse,false);
assert.equal(monk.attacks.find(a=>a.id==='unarmed').die,4);
const paladin=build('paladin',{martial:'maul',offhand:'flail',simple:'sickle',symbol:'emblem',pack:'explorer'});
assert(item(paladin,'flail'));assert(item(paladin,'sickle'));assert.equal(paladin.shield,false);
const ranger=build('ranger',{pair:'simple',first:'dagger',second:'dagger',armor:'scale',pack:'explorer'});
assert.equal(item(ranger,'dagger').quantity,2);assert(item(ranger,'quiver'));
assert(!field(ranger,'first').options.crossbow);assert.equal(ranger.ac,16);
const rogue=build('rogue',{primary:'shortsword',other:'shortsword',pack:'dungeon'});
assert.equal(item(rogue,'shortsword').quantity,2);assert(!item(rogue,'arrows'));assert(item(rogue,'thieves'));
const sorc=build('sorcerer',{focus:'orb',simple:'dagger',pack:'explorer'},{subclass:'draconic-bloodline'});
assert.equal(sorc.ac,15);assert.equal(item(sorc,'dagger').quantity,3);assert(item(sorc,'orb'));
const warlock=build('warlock',{focus:'staff',simple:'mace',extra:'mace',pack:'dungeon'});
assert.equal(item(warlock,'mace').quantity,2);assert(item(warlock,'staff'));
const wizard=build('wizard',{primary:'dagger',focus:'wand',pack:'explorer'});
assert.equal(wizard.attack.id,'dagger');assert(!item(wizard,'components'));assert(item(wizard,'wand'));
// Prices are in copper. Funds supersede the entire class and background kit.
const cart={mode:'funds','buy-1':'torch','count-1':'3','buy-2':'rations','count-2':'2'};
const gold=build('monk',cart,{gold:20,backgroundGear:[{name:'Stone',quantity:1,weight:30}]});
assert.equal(gold.startingCopper,500);assert.equal(gold.copper,397);assert.equal(gold.gold,3.97);
assert.deepEqual(gold.currency,{gp:3,sp:9,cp:7});assert.equal(gold.load,7.38);
assert.equal(gold.inventory.length,2);assert(!field(gold,'buy-3').options.torch);
assert(!field(gold,'buy-3').options.mail);assert.equal(gold.attack.id,'unarmed');
const edited=build('monk',{...cart,'buy-1':'none'});
assert.equal(edited.copper,400);assert.equal(item(edited,'rations').quantity,2);
assert.deepEqual(edited.picks['gear-buy-1'],['rations']);
const empty=build('monk',{mode:'funds','buy-1':'rations','count-1':10});
assert.equal(empty.copper,0);assert.equal(field(empty,'buy-2'),undefined);
const fresh=build('fighter',{...cart,mode:'kit'});
assert.equal(fresh.copper,0);assert(!field(fresh,'die-1'));assert(!item(fresh,'torch'));
const forge=build('monk',{...cart,'die-1':5,'buy-2':'torch','buy-3':'plate','buy-4':'constructor','count-1':-3});
assert.equal(forge.copper,499);assert.equal(forge.inventory.length,1);assert.equal(item(forge,'torch').quantity,1);
assert.equal(forge.dice[0],1);
const untrained=build('wizard',{mode:'funds','buy-1':'leather','buy-2':'longsword'});
assert.equal(untrained.ac,12);assert.equal(untrained.attack.proficient,false);
const trained=build('wizard',{mode:'funds','buy-1':'leather','buy-2':'longsword'},{subrace:'High'},'Elf');
assert.equal(trained.attack.proficient,true);
const mountain=build('wizard',{mode:'funds','buy-1':'leather'},{subrace:'Mountain'},'Dwarf');
assert.equal(mountain.ac,13);
assert.equal(build('cleric',{},{scores:{...scores,dex:8}}).ac,15);
assert.equal(build('cleric',{},{scores:{...scores,dex:20}}).ac,18);
console.log('Creator gear 43 · 12 kits, conditional equipment, loads, attack and AC, 12 funds tables, edit and reopen checks passed.');
