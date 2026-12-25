const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const source=['spell-data.js','spell-practice.js']
  .map(file=>fs.readFileSync(path.join(__dirname,'../game',file),'utf8')).join('\n');
const P=vm.runInNewContext(source+'\nSpellPractice');
const ids=(state,filters)=>Array.from(P.results(state,filters),s=>s.id);
const cantrips=['fire-bolt','light','mage-hand','ray-of-frost'];
const first=['feather-fall','magic-missile','shield'];
const second=['invisibility','misty-step'];
const third=['counterspell','fireball','fly'];

test('level sorts preserve alphabetical order within each level',()=>{
  const s=P.initial();
  assert.deepEqual(ids(s),[...cantrips,...first,...second,...third]);
  s.sort='high';
  assert.deepEqual(ids(s),[...third,...second,...first,...cantrips]);
});

test('usage sorts break ties by recency, with unused spells last alphabetically',()=>{
  const s=P.initial();
  const unused=['counterspell','feather-fall','fire-bolt','fireball','fly','invisibility','mage-hand','magic-missile','ray-of-frost'];
  P.cast(s,'light',0);
  P.cast(s,'light',0);
  P.cast(s,'misty-step',2);
  P.cast(s,'shield',1);
  s.sort='recent';
  assert.deepEqual(ids(s),['shield','misty-step','light',...unused]);
  s.sort='often';
  assert.deepEqual(ids(s),['light','shield','misty-step',...unused]);
  P.cast(s,'misty-step',2);
  assert.deepEqual(ids(s),['misty-step','light','shield',...unused]);
});

test('combine choices within a group and intersect groups without changing saved filters',()=>{
  const s=P.initial();
  const find=parts=>ids(s,{...P.clean(),...parts});
  assert.deepEqual(find({cost:['No slot']}),cantrips);
  assert.deepEqual(find({cost:['Uses a slot']}),[...first,...second,...third]);
  assert.deepEqual(find({level:['Level 1','Level 2'],action:['Reaction','Bonus action'],
    cost:['Uses a slot']}),['feather-fall','shield','misty-step']);
  assert.deepEqual(find({action:['Reaction'],cost:['No slot']}),[]);
  assert.deepEqual(find({level:['Cantrip','Level 1'],action:['Action']}),[...cantrips,'magic-missile']);
  assert.deepEqual(s.filters,P.clean());
});

test('availability includes upcasts, and cantrips never consume slots',()=>{
  const s=P.initial();
  s.slots=[0,0,1];
  s.filters.available=true;
  assert.deepEqual(ids(s),[...cantrips,...first,...second,...third]);
  assert.deepEqual([...P.slotsFor(s,P.get('magic-missile'))],[3]);
  P.cast(s,'magic-missile',3);
  assert.deepEqual(ids(s),cantrips);
  P.cast(s,'light',0);
  assert.deepEqual(s.slots,[0,0,0]);
  assert.deepEqual([...s.uses],['light','magic-missile']);
  s.filters.available=false;
  assert.equal(ids(s).length,12);
});

test('invalid casts leave both usage and resources unchanged',()=>{
  const s=P.initial();
  P.cast(s,'fly',3);
  P.cast(s,'fireball',3);
  const before=JSON.stringify(s);
  for(const [id,level] of [['unknown',1],['light',1],['shield',0],['misty-step',1],
    ['fly',3],['shield',3],['shield',4],['shield','1']]){
    assert.throws(()=>P.cast(s,id,level),/Slot unavailable/);
    assert.equal(JSON.stringify(s),before);
  }
});

test('storage restores preferences, history and remaining slots and discards invalid values',()=>{
  const s=P.initial();
  s.sort='often';
  s.filters={level:['Level 1','Level 2'],action:['Action'],cost:['Uses a slot'],available:true};
  P.cast(s,'magic-missile',2);
  P.cast(s,'magic-missile',1);
  const saved=P.read(JSON.stringify(s));
  assert.deepEqual(structuredClone(saved),structuredClone(s));
  assert.deepEqual(ids(saved),['magic-missile','invisibility']);
  assert.deepEqual(P.read(null),P.initial());
  const bad=P.read(JSON.stringify({sort:'bogus',filters:{level:['Level 9']},slots:[4,3,99],
    uses:['unknown','light','light'],counts:{light:2,shield:-1,unknown:1}}));
  assert.deepEqual(structuredClone(bad),{...structuredClone(P.initial()),uses:['light'],counts:{light:2}});
});
