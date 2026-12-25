// Public synthetic equipment checks. No host, campaign, saved character or PDF required.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../game/creator-gear.js'),'utf8');
const G=vm.runInThisContext('(()=>{'+source+';return CreatorGear})()');
const defaults={scores:{str:16,dex:12,con:15,int:11,wis:10,cha:8},speed:30};
const gear=(cls,choices={},origin={},level=1,id='hero')=>{
  const picks=Object.fromEntries(Object.entries(choices).map(([k,v])=>['gear-'+k,[String(v)]]));
  const d={cls,level,origin:'Human',picks},o={...defaults,...origin};
  const g=G.resolve(d,o,id);
  assert.deepEqual(G.resolve({...d,picks:g.picks},o,id),g);
  assert(g.inventory.every(i=>i.owner===id&&i.id===id+'-'+i.type));
  return g;
};
const ids=g=>g.inventory.map(i=>i.type);
const choices=(g,key)=>Object.keys(g.fields.find(f=>f.id==='gear-'+key).options);
const simple=['club','dagger','greatclub','handaxe','javelin','light-hammer','mace','quarterstaff',
  'sickle','spear','crossbow','dart','shortbow','sling'];
const item=(name,weight)=>({name,weight,quantity:1});

test('Tarocchi kit grants only one of the two packs and tracks a single bundle of bolts',()=>{
  const a=gear('tarocchi');
  assert.deepEqual(choices(a,'simple'),['crossbow-set',...simple]);
  assert.deepEqual(choices(a,'pack'),['burglar','explorer']);
  assert.deepEqual(ids(a),['crossbow','bolts','burglar','leather','cards']);
  assert.deepEqual(a.ammoMax,{bolts:20});
  assert.deepEqual([a.ac,a.load,a.attack.id,a.attack.proficient,a.attack.ammo],[12,64,'crossbow',true,'bolts']);
  const b=gear('tarocchi',{simple:'dagger',pack:'explorer',wear:'none'},
    {backgroundGear:[item('Playing cards',0)],gold:10},1,'ally');
  assert.deepEqual(ids(b),['dagger','explorer','leather','cards']);
  assert.equal(b.inventory.find(i=>i.type==='cards').quantity,2);
  assert.deepEqual([b.armor,b.ac,b.attack.id,b.gold],[null,11,'dagger',10]);
  assert.deepEqual(b.ammoMax,{});
  assert.deepEqual(gear('tarocchi',{simple:'rapier',pack:'priest'}).picks,a.picks);
});

test('Tarocchi purchases replace all starting gear and background gold',()=>{
  const rolled=G.rollFunds('tarocchi',()=>4);
  assert.equal(Object.keys(rolled).length,5);
  const funds=G.resolve({cls:'tarocchi',picks:{...rolled,'gear-mode':['funds']}},
    {...defaults,backgroundGear:[item('Pouch',1)],gold:10});
  assert.deepEqual([funds.gold,funds.inventory,funds.dice],[200,[],[4,4,4,4,4]]);
  const cart=gear('tarocchi',{mode:'funds','buy-1':'cards','buy-2':'studded','buy-3':'dagger',
    'buy-4':'mail','buy-5':'explorer'});
  assert.deepEqual([cart.startingCopper,cart.copper,cart.ac],[5000,250,13]);
  assert.deepEqual(ids(cart),['cards','studded','dagger']);
  const mismatch=gear('tarocchi',{mode:'funds','buy-1':'hide','buy-2':'shield','buy-3':'rapier'});
  assert.deepEqual([mismatch.armor,mismatch.shield,mismatch.attack.proficient],[null,false,false]);
});

test('Pugilist equipment is a kit, independent of starting tool training',()=>{
  const g=gear('pugilist');
  assert.deepEqual(ids(g),['leather','dungeon','thieves']);
  assert.deepEqual(choices(g,'mode'),['kit']);
  assert.deepEqual(choices(g,'primary'),['leather',...simple]);
  assert.deepEqual(choices(g,'pack'),['dungeon','explorer']);
  const tools=choices(g,'tool');
  assert.equal(tools.length,22);
  for(const tool of tools){
    const x=gear('pugilist',{primary:'club',pack:'explorer',tool},
      {tools:['dice'],gold:15},1,'ally');
    assert.deepEqual(ids(x),['club','explorer',tool]);
    assert.deepEqual([x.gold,x.armor,x.ac,x.attack.id],[15,null,14,'club']);
  }
  assert.throws(()=>G.rollFunds('pugilist',()=>4),/equipment/);
  const invalid=gear('pugilist',{mode:'funds','die-1':4,'buy-1':'mail',primary:'whip',tool:'lute',pack:'priest'});
  assert.deepEqual(invalid,g);
});

test('Iron Chin uses Constitution, Fisticuffs thresholds include level five, finesse is optional',()=>{
  const agile={scores:{...defaults.scores,str:10,dex:18,con:16}};
  for(const [level,die] of [[1,6],[4,6],[5,8],[10,8],[11,10],[16,10],[17,12],[20,12]]){
    const g=gear('pugilist',{},agile,level);
    const w=g.attack;
    assert.deepEqual([g.ac,w.id,w.die,w.dice,w.ability,w.damage,w.fisticuffs],[15,'unarmed',die,1,'str',0,true]);
    assert.equal(gear('pugilist',{wear:'none'},agile,level).ac,15);
    const d=gear('pugilist',{primary:'dagger'},agile,level).attack;
    assert.deepEqual([d.ability,d.finesse,d.die,d.fisticuffs],['str',false,die,true]);
  }
  const normal=gear('pugilist',{primary:'dagger',technique:'normal'},agile).attack;
  assert.deepEqual([normal.ability,normal.finesse,normal.die,normal.fisticuffs],['dex',true,4,undefined]);
  const grip=gear('pugilist',{primary:'quarterstaff',grip:'two'}).attack;
  assert.deepEqual([grip.twoHanded,grip.fisticuffs,grip.die],[true,true,8]);
});

test('Pugilist loadout changes block the bonus until incompatible items are stowed',()=>{
  const g=gear('pugilist',{primary:'greatclub'});
  const bare=g.attacks.find(x=>x.id==='unarmed');
  assert.deepEqual([g.attack.die,g.attack.twoHanded,g.attack.fisticuffs],[8,true,undefined]);
  for(const args of [[g.attack],[bare,g.attack],[bare,null,true]]){
    const row=G.pugilistAttack(bare,...args);
    assert.deepEqual([row.dice,row.die,row.damage,row.fisticuffs],[0,0,4,undefined]);
  }
  assert.equal(G.pugilistAttack(bare,bare),bare);
  assert.equal(bare.die,6);
  const extra=gear('pugilist',{primary:'dart'},{backgroundGear:[
    item('Whip',3),item('Hand crossbow',3),item('20 bolts',1.5),item('Rapier',2)
  ]});
  const row=id=>extra.attacks.find(w=>w.id===id);
  assert.equal(row('dart').fisticuffs,undefined);
  assert.deepEqual([row('whip').proficient,row('whip').fisticuffs,row('whip').reach],[true,true,10]);
  assert.deepEqual([row('hand-crossbow').proficient,row('hand-crossbow').fisticuffs],[true,undefined]);
  assert.equal(row('rapier').proficient,false);
  assert.equal(G.pugilistAttack(row('whip'),row('whip'),null,true).die,4);
  assert.equal(gear('pugilist',{primary:'crossbow'}).attack.id,'unarmed');
});
