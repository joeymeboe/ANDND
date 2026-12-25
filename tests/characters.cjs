// Independent expected values from design/character-rules.md, including all 18 skill totals.
const assert=require('node:assert/strict'),{test}=require('node:test');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=['spell-data','characters'].map(n=>fs.readFileSync(path.join(__dirname,'../game/'+n+'.js'),'utf8')).join('\n');
const C=vm.runInNewContext(src+'\nCharacters');
const clone=x=>JSON.parse(JSON.stringify(x));
const eq=(actual,expected)=>assert.deepEqual(clone(actual),clone(expected));
const build=(cls='wizard',patch={},id='hero')=>C.create({...C.defaults(cls),...patch},id);
const wizard=build(), fighter=build('fighter');
const w6=C.levelUp(wizard), f6=C.levelUp(fighter,'str');
const names=['Acrobatics','Animal Handling','Arcana','Athletics','Deception','History','Insight',
  'Intimidation','Investigation','Medicine','Nature','Perception','Performance','Persuasion',
  'Religion','Sleight of Hand','Stealth','Survival'];
const default5=['feather-fall','magic-missile','shield','invisibility','misty-step','counterspell','fireball','fly'];
const leveled=[...default5,'scorching-ray'];
const cantrips=['fire-bolt','light','mage-hand','ray-of-frost'];

test('four independent examples match every ability, save, skill and combat total',()=>{
  for(const [a,mods,saves,skills,hp,ac,attack,damage,spellAttack,dc,slots] of [
    [wizard,[-1,2,2,3,2,1],[-1,2,2,6,5,1],
      [2,2,3,-1,1,3,5,1,6,2,3,5,1,1,3,2,2,5],32,12,0,0,6,14,[4,3,2]],
    [w6,[-1,2,2,3,2,1],[-1,2,2,6,5,1],
      [2,2,3,-1,1,3,5,1,6,2,3,5,1,1,3,2,2,5],38,12,0,0,6,14,[4,3,3]],
    [fighter,[4,2,2,-1,1,0],[7,2,5,-1,1,0],
      [2,1,-1,7,0,-1,1,3,-1,1,-1,4,0,0,-1,2,2,4],44,19,7,4,0,0,[0,0,0]],
    [f6,[5,2,2,-1,1,0],[8,2,5,-1,1,0],
      [2,1,-1,8,0,-1,1,3,-1,1,-1,4,0,0,-1,2,2,4],52,19,8,5,0,0,[0,0,0]]
  ]){
    const p=C.profile(a), order=['str','dex','con','int','wis','cha'];
    eq(order.map(k=>p.mods[k]),mods);
    eq(order.map(k=>p.saves[k]),saves);
    eq(names.map(k=>C.skill(a,k)),skills);
    eq([p.maxHp,p.ac,p.attack,p.damage,p.spellAttack,p.dc,p.maxSlots,p.proficiency,p.speed],
       [hp,ac,attack,damage,spellAttack,dc,slots,3,6]);
    eq([a.hp,a.slots,a.hitDice],[hp,slots,a.level]);
    assert(Object.isFrozen(p)&&Object.isFrozen(p.mods)&&Object.isFrozen(p.prepared));
    console.log(a.cls,a.level,JSON.stringify({mods,saves,skills,hp,ac,attack,damage,spellAttack,dc,slots}));
  }
  assert.throws(()=>C.skill(fighter,'constructor'));
  eq([C.profile(fighter).hitDie,C.profile(fighter).crit],[10,19]);
  eq([C.profile(wizard).hitDie,C.profile(wizard).crit],[6,20]);
});

test('all allowed builds remain legal through equipment changes and advancement',()=>{
  let total=0;
  for(const cls of ['fighter','wizard'])for(const background of ['Scholar','Traveler']){
    const o=C.options(cls,background);
    for(const scores of o.scores)for(let i=0;i<o.skills.length;i++)for(let j=i+1;j<o.skills.length;j++){
      const a=build(cls,{scores,background,skills:[o.skills[i],o.skills[j]]});
      assert.equal(new Set(C.profile(a).trained).size,4);
      for(const kit of Object.keys(o.kits))for(const choice of cls==='fighter'?['str','con']:[undefined]){
        const b=C.equip(a,kit),advanced=C.levelUp(b,choice);
        eq(C.validate(clone(advanced)),advanced);
        eq(b.inventory.map(it=>it.id),a.inventory.map(it=>it.id));
        assert.equal(advanced.level,6);
        total++;
      }
    }
  }
  console.log('Distinct score, background, skill, kit and level-up combinations tested',total);
  eq([C.profile(build('fighter',{scores:C.options('fighter').scores[1]})).maxHp,
      C.profile(build('wizard',{scores:C.options('wizard').scores[1]})).maxHp],[49,37]);
  assert.equal(C.skill(build('wizard',{scores:C.options('wizard').scores[1]}),'Insight'),4);
});

test('edited drafts and rejected inputs cannot mutate the actor or drafts',()=>{
  const d=C.defaults('wizard'),a=C.create(d);
  d.scores.int=1;d.skills[0]='Deception';d.prepared.pop();
  eq(a,wizard);
  for(const patch of [{name:''},{name:'  '},{name:'x'.repeat(31)},{name:'<img>'},{name:'bad\nname'},
    {cls:'bard'},{origin:'invented'},{background:undefined},{background:'toString'},
    {skills:['Insight','Insight']},{skills:['Arcana','History'],background:'Scholar'},
    {skills:['Arcana']},{skills:['Perception','Insight']},{kit:'guard'},{kit:'constructor'},
    {scores:{...wizard.scores,int:20}},{scores:[16,15,14,12,10,8]},{scores:C.legacy().scores}]){
    assert.throws(()=>build('wizard',patch));
  }
  assert.throws(()=>C.create({...C.defaults('wizard'),cls:'fighter'}));
  for(const bad of ['constructor','__proto__','',4])assert.throws(()=>build('fighter',{},bad));
  for(const [k,v] of Object.entries({wind:1,surge:1,recovery:2,hp:-1,slots:[0,0,3],level:4,
    learned:[],hitDice:6,id:'ally'}))assert.throws(()=>C.validate({...a,[k]:v}));
  eq(C.validate({...a,hp:0}).hp,0);
  eq(C.create(C.defaults('wizard')),a);
  const legacy=C.legacy(),p=C.profile(legacy);
  eq([legacy.name,legacy.scores,legacy.prepared,legacy.slots,p.ac,p.maxHp,p.strSave,p.conSave,p.dexSave,p.dc,p.spellAttack],
     ['Elara',{str:8,dex:14,con:14,int:16,wis:14,cha:12},default5,[4,3,2],12,32,-1,2,2,14,6]);
  assert.equal(C.profile(C.levelUp(legacy)).maxHp,38);
});

test('kits have independent owners, legal hands and effects. Tampering fails closed',()=>{
  const first=clone(fighter),ally=build('fighter',{},'ally');
  const great=C.equip(fighter,'great'),p=C.profile(great),guard=C.profile(fighter);
  eq([guard.ac,guard.dice,guard.die,p.ac,p.dice,p.die],[19,1,8,17,2,6]);
  eq(great.inventory.filter(x=>x.equipped).map(x=>x.type),['mail','great']);
  eq(C.equip(great,'guard'),fighter);
  const changed=clone(great);
  changed.inventory[2].equipped=true;
  assert.throws(()=>C.validate(changed));
  assert.throws(()=>C.validate({...fighter,inventory:ally.inventory}));
  assert.throws(()=>C.validate({...fighter,inventory:fighter.inventory.slice(1)}));
  assert.throws(()=>C.equip(fighter,'wand'));
  assert.throws(()=>C.equip(wizard,'guard'));
  assert.throws(()=>C.equip(fighter,ally.inventory[0].id));
  eq(fighter,first);
  const cloak=C.profile(C.equip(wizard,'cloak')),wand=C.profile(C.equip(wizard,'wand'));
  eq([cloak.ac,cloak.dexSave,cloak.strSave,cloak.saves.int,cloak.spellAttack,cloak.dc],[13,3,0,7,6,14]);
  eq([wand.ac,wand.dexSave,wand.strSave,wand.saves.int,wand.spellAttack,wand.dc],[12,2,-1,6,7,14]);
});

test('wizard knows nine supported leveled spells, prepares eight, then nine. Cantrips need no preparation',()=>{
  eq(C.profile(wizard).prepared,[...cantrips,...default5]);
  eq(C.profile(w6).prepared,[...cantrips,...leveled]);
  eq([C.profile(fighter).prepared,fighter.learned,fighter.slots],[[],[],[0,0,0]]);
  eq([...wizard.learned].sort(),[...leveled].sort());
  for(const omitted of leveled){
    const planned=leveled.filter(id=>id!==omitted);
    const a=C.longRest({...wizard,slots:[0,0,0]},planned);
    eq(a,C.create({...C.defaults(),prepared:planned}));
    const p=C.profile(a);
    assert(!p.prepared.includes(omitted)&&a.learned.includes(omitted));
    eq(p.prepared,[...cantrips,...planned]);
    eq(C.profile(C.levelUp(a)).prepared,[...cantrips,...planned,omitted]);
  }
  for(const bad of [[],default5.slice(1),leveled,['unknown',...default5.slice(1)],
                    ['light',...default5.slice(1)],['shield',...default5.slice(1)]]){
    assert.throws(()=>build('wizard',{prepared:bad}));
    assert.throws(()=>C.longRest(wizard,bad));
  }
  assert.throws(()=>C.longRest(fighter,default5));
});

test('short rest spends only needed Hit Dice, recovers eligible slots once and refreshes fighter resources',()=>{
  const a={...wizard,hp:21,slots:[1,1,0]};
  let rolls=0;
  const roll=sides=>{assert.equal(sides,6);rolls++;return 4};
  const b=C.shortRest(a,{dice:5,recover:[1,1,0]},roll);
  eq([b.hp,b.hitDice,b.recovery,b.slots,rolls],[32,3,0,[2,2,0],2]);
  assert.throws(()=>C.shortRest(b,{recover:[1,0,0]}));
  eq(C.shortRest(b,{dice:3},roll),b);
  eq([rolls,a.hp,a.hitDice,a.recovery,a.slots],[2,21,5,1,[1,1,0]]);
  for(const invalid of [{dice:6},{dice:-1},{recover:[2,1,0]},{recover:[0,0,-1]},{recover:[0]},{recover:[0,0,2]}]){
    assert.throws(()=>C.shortRest(a,invalid,roll));
  }
  assert.throws(()=>C.shortRest({...a,hitDice:0},{dice:1},roll));
  assert.throws(()=>C.shortRest({...a,hp:0},{}));
  assert.throws(()=>C.shortRest(wizard,{recover:[1,0,0]}));
  assert.throws(()=>C.shortRest(fighter,{recover:[0,1,0]}));
  assert.equal(rolls,2);
  eq(C.shortRest(a,{recover:[0,0,1]}).slots,[1,1,1]);
  const f=C.shortRest({...fighter,hp:2,surge:0,wind:0},{dice:1,recover:[0,0,0]},sides=>{
    assert.equal(sides,10);return 10;
  });
  eq([f.hp,f.hitDice,f.wind,f.surge,f.slots],[14,4,1,1,[0,0,0]]);
});

test('long rest caps Hit Dice, heals and restores slots and class uses',()=>{
  for(const a of [wizard,w6,fighter,f6]){
    const x=C.longRest({...a,hp:1,slots:[0,0,0],recovery:0,wind:0,surge:0,hitDice:0});
    eq(x,{...a,hitDice:a.level===5?2:3});
    eq(C.longRest(a),a);
    assert.throws(()=>C.longRest({...a,hp:0}));
  }
});

test('advancement grants only new capacity and preserves injuries, spent uses and inventory',()=>{
  const w=C.levelUp({...wizard,hp:17,hitDice:2,recovery:0,slots:[2,0,1]});
  eq([w.hp,w.hitDice,w.recovery,w.slots],[23,3,0,[2,0,2]]);
  const f=C.levelUp({...fighter,hp:1,hitDice:0,wind:0,surge:0},'con');
  eq([f.hp,f.hitDice,f.wind,f.surge,f.scores.con,C.profile(f).maxHp],[15,1,0,0,17,58]);
  eq(f.inventory,fighter.inventory);
  for(const bad of [[wizard,'str'],[fighter],[fighter,'wis'],[f6,'str'],[w6],[{...wizard,hp:0}]]){
    assert.throws(()=>C.levelUp(...bad));
  }
});
