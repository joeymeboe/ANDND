'use strict';
// Public choices only. Compare the two advancement steps with the 2014
// PHB tables, independently of edition selection, effects or grant storage.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {Characters:{creator2:K},Area}=require('../campaign/game-runtime.cjs');
const source=['creator-classes','creator-spells43'].map(name=>
  fs.readFileSync(path.join(__dirname,'../game',name+'.js'),'utf8')).join('\n;');
const {resolve}=vm.runInThisContext('(()=>{'+source+'\n;return CreatorGrowthSpells})()');
const field=(result,name)=>result.fields.find(x=>x.id==='growth-spell-'+name);
const options=(result,name)=>Object.keys(field(result,name).options);
const has=(result,name,spell)=>options(result,name).includes(spell);
const build=(cls,subclass,changes={})=>{
  const d=K.defaults(cls);
  if(subclass)d.picks['class-subclass']=[subclass];
  const {actor,training}=K.review(K.adjust({...d,...changes}));
  return {...actor,subclass:training.subclass,alwaysPrepared:training.alwaysPrepared};
};
let checks=0;
function advance(actor,path=actor.subclass,picks={}){
  const level=actor.level+1;
  const result=resolve(Area.freeze(actor),level,path,Area.freeze(picks));
  assert.deepEqual(resolve(actor,level,path,{...picks,...result.picks}),result);
  assert.equal(result.maxPrepared,result.prepared.length);
  assert.ok(result.alwaysPrepared.every(id=>result.prepared.includes(id)));
  for(const key of ['cantrips','learned','prepared','rituals','alwaysPrepared','expanded'])
    assert.equal(result[key].length,new Set(result[key]).size);
  assert.deepEqual(result.fields.map(x=>x.id),Object.keys(result.picks));
  for(const {id,count,group,options} of result.fields){
    assert.ok(id.startsWith('growth-spell-')&&group==='Spells');
    assert.equal(result.picks[id].length,count);
    assert.equal(new Set(result.picks[id]).size,count);
    assert.ok(result.picks[id].every(x=>Object.hasOwn(options,x)&&options[x]));
  }
  checks++;
  return {...actor,...result,level,subclass:path};
}

const slots={
  none:[[0,0,0],[0,0,0]],full:[[3,0,0],[4,2,0]],
  half:[[2,0,0],[3,0,0]],pact:[[2,0,0],[0,2,0]]
};
// Columns are progression, ability, cantrips, ready spells at 2 and 3
// for the starter scores. Cleric uses Life, Paladin uses Devotion.
const rows={
  barbarian:['none',null,0,0,0],bard:['full','cha',2,5,6],cleric:['full','wis',3,7,10],
  druid:['full','wis',2,5,6],fighter:['none',null,0,0,0],monk:['none',null,0,0,0],
  paladin:['half','cha',0,3,5],ranger:['half','wis',0,2,3],rogue:['none',null,0,0,0],
  sorcerer:['full','cha',4,3,4],warlock:['pact','cha',2,3,4],wizard:['full','int',3,5,6]
};
assert.deepEqual(Object.keys(rows).sort(),Object.keys(K.classes).sort());
const pairs={};
for(const [cls,[progression,casting,count,n,m]] of Object.entries(rows)){
  const two=advance(build(cls),cls==='druid'?'circle-of-the-moon':undefined);
  const three=advance(two,cls==='paladin'?'oath-of-devotion':two.subclass,{'growth-boon':['blade']});
  pairs[cls]=[two,three];
  for(const actor of pairs[cls]){
    assert.deepEqual(actor.slots,slots[progression][actor.level-2]);
    assert.equal(actor.slotReset,progression==='none'?null:progression==='pact'?'short-rest':'long-rest');
    assert.equal(actor.casting,casting);
    assert.equal(actor.cantrips.length,count);
    assert.equal(actor.prepared.length,actor===two?n:m);
  }
}
for(const [cls,size] of Object.entries({bard:43,sorcerer:44,warlock:27,ranger:13})){
  const [two,three]=pairs[cls],old=two.learned[0];
  assert.equal(options(three,'learn').length+two.learned.length,size);
  const swapped=advance(two,two.subclass,{'growth-boon':['blade'],'growth-spell-replace':[old]});
  assert.equal(swapped.learned.length,three.learned.length);
  assert.ok(!swapped.learned.includes(old));
  assert.equal(field(swapped,'learn').count,2);
  assert.ok(two.learned.slice(1).every(x=>swapped.learned.includes(x)));
  const forged=advance(two,two.subclass,{'growth-boon':['blade'],'growth-spell-replace':['bogus'],
    'growth-spell-learn':['fireball',old]});
  assert.deepEqual(forged,three);
}
assert.equal(field(pairs.ranger[0],'replace'),undefined);
assert.equal(pairs.paladin[0].learned.length,15);
assert.ok(!pairs.ranger[1].learned.includes('spike-growth'));
assert.ok(!has(pairs.bard[0],'learn','shatter')&&has(pairs.bard[1],'learn','shatter'));

for(const [domain,spell] of Object.entries({life:'spiritual-weapon',knowledge:'suggestion',light:'scorching-ray',
  nature:'spike-growth',tempest:'shatter',trickery:'pass-without-trace',war:'magic-weapon'})){
  const two=advance(build('cleric',domain)),three=advance(two);
  assert.equal(two.alwaysPrepared.length,2);
  assert.equal(three.alwaysPrepared.length,4);
  assert.ok(three.alwaysPrepared.includes(spell)&&!has(three,'prepared',spell));
  assert.equal(field(three,'prepared').count,6);
  assert.equal(three.learned.length,32+three.alwaysPrepared.filter(x=>!pairs.cleric[1].learned.includes(x)).length);
}
for(const [oath,spell] of [['devotion','sanctuary'],['the-ancients','ensnaring-strike'],['vengeance','hunters-mark']]){
  const paladin=advance(pairs.paladin[0],'oath-of-'+oath);
  assert.ok(paladin.alwaysPrepared.includes(spell)&&!has(paladin,'prepared',spell));
  assert.equal(paladin.selectable,3);
}
const land=advance(build('druid'),'circle-of-the-land');
assert.equal(land.cantrips.length,3);
assert.equal(land.learned.length,16);
for(const [type,spell] of Object.entries({arctic:'hold-person',coast:'misty-step',desert:'silence',forest:'barkskin',
  grassland:'invisibility',mountain:'spike-growth',swamp:'melfs-acid-arrow',underdark:'web'})){
  const druid=advance(land,land.subclass,{'growth-land':[type]});
  assert.equal(druid.alwaysPrepared.length,2);
  assert.ok(druid.alwaysPrepared.includes(spell)&&!has(druid,'prepared',spell));
  assert.equal(druid.maxPrepared,8);
  assert.deepEqual(druid.cantrips,land.cantrips);
}
assert.throws(()=>advance(land,land.subclass,{'growth-land':['unknown']}));
assert.throws(()=>advance(land,'circle-of-the-moon'));

const book=advance(build('wizard'),'school-of-illusion');
assert.equal(book.learned.length,8);
assert.equal(book.cantrips.length,4);
assert.ok(book.cantrips.includes('minor-illusion')&&!has(book,'book','misty-step'));
assert.equal(options(book,'book').length,24);
const grown=advance(book,book.subclass,{'growth-spell-book':['magic-mouth','misty-step'],
  'growth-spell-prepared':['misty-step','fireball']});
assert.equal(options(grown,'book').length,56);
assert.equal(grown.learned.length,10);
assert.ok(book.learned.every(x=>grown.learned.includes(x)));
assert.ok(grown.rituals.includes('magic-mouth')&&!grown.prepared.includes('magic-mouth'));
assert.ok(grown.prepared.includes('misty-step')&&!grown.prepared.includes('fireball'));
const gnome=advance(build('wizard',null,{origin:'Gnome'}),'school-of-illusion');
assert.equal(field(gnome,'bonus-cantrips').count,1);
assert.ok(!has(gnome,'bonus-cantrips','minor-illusion'));
const low=advance({...build('cleric'),scores:{wis:3}});
assert.equal(low.selectable,1);
assert.equal(low.prepared.length,3);

for(const [cls,path,n,spell,other] of [
  ['fighter','eldritch-knight',9,'shield','sleep'],['rogue','arcane-trickster',7,'sleep','shield']
]){
  const arcane=advance(pairs[cls][0],path,{'growth-spell-school':[spell,other],'growth-spell-free':[other]});
  assert.equal(arcane.casting,'int');
  assert.deepEqual(arcane.slots,[2,0,0]);
  assert.equal(options(arcane,'school').length,n);
  assert.equal(field(arcane,'school').count,2);
  assert.ok(has(arcane,'school',spell)&&!has(arcane,'school',other));
  assert.equal(options(arcane,'free').length,28);
  assert.ok(arcane.learned.includes(other)&&arcane.learned.length===3);
  assert.equal(arcane.cantrips.length,cls==='fighter'?2:3);
  if(cls==='rogue')assert.ok(arcane.cantrips.includes('mage-hand')&&!has(arcane,'cantrips','mage-hand'));
}

for(const [patron,spell] of [['fiend','scorching-ray'],['archfey','calm-emotions'],['great-old-one','detect-thoughts']]){
  const two=advance(build('warlock',patron));
  const chain=advance(two,patron,{'growth-boon':['chain']});
  assert.ok(!has(two,'learn',spell)&&has(chain,'learn',spell));
  assert.ok(!chain.prepared.includes(spell)&&chain.learned.length===4);
  assert.deepEqual(chain.alwaysPrepared,['find-familiar']);
  assert.deepEqual(chain.rituals,['find-familiar']);
  const tome=advance(two,patron,{'growth-boon':['tome'],'growth-invocations':['book-of-ancient-secrets'],
    'growth-spell-learn':[spell],'growth-spell-rituals':['alarm','purify-food-and-drink']});
  assert.equal(options(tome,'bonus-cantrips').length,25);
  assert.equal(tome.cantrips.length,5);
  assert.equal(tome.learned.length,4);
  assert.equal(options(tome,'rituals').length,11);
  assert.ok(tome.prepared.includes(spell)&&tome.rituals.includes('alarm')&&!tome.prepared.includes('alarm'));
  assert.throws(()=>advance(two,patron,{'growth-boon':['blade'],'growth-invocations':['book-of-ancient-secrets']}));
}
assert.throws(()=>resolve(build('bard'),3,null,{}));
assert.throws(()=>resolve(pairs.bard[1],4,null,{}));
console.log('PASS',checks,'level 2–3 spell choice round trips, all 12 classes, domains, oaths, circle lands, patrons, book, pact and school restrictions.');
