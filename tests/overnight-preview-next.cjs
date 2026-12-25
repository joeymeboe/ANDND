'use strict';
// Run the staged display code against the release64a writers. Synthetic
// reciprocal space only. No real campaign, saves, live app or store.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'),frozen=path.join(root,'private/zerotier44/release64a');
const diff=fs.readFileSync(path.join(root,'evidence/production/spells/overnight/preview-next/integration.patch'),'utf8');
function staged(file){
  const hunks=diff.split('--- a/'+file+'\n')[1].split('--- a/')[0].split(/^@@ .*@@\n/m).slice(1);
  let text=fs.readFileSync(path.join(frozen,file),'utf8');
  for(const h of hunks){
    const side=omit=>h.trimEnd().split('\n').filter(s=>s[0]!==omit).map(s=>s.slice(1)).join('\n')+'\n';
    const from=side('+');assert.equal(text.split(from).length,2);text=text.replace(from,()=>side('-'));
  }
  return text;
}
const file='campaign/session-spell-preview.cjs',load=createRequire(path.join(frozen,file)),output={};
Function('require','module',staged(file))(load,output);
const {present}=output.exports;
const ui=staged('game/session-ui.js');
const focus=Function(ui.slice(ui.indexOf(' function focusChoice('),ui.indexOf(' function carryNote('))+'\nreturn focusChoice')();
const {Characters:C,TarocchiDeck44:D,ExpandedClasses44:X}=load('./game-runtime.cjs');
const K=C.creator2,E=load('./dm-house-events43.cjs'),powers=load('./session-powers43.cjs');
const field=powers.create(E,{adjacent:()=>true});
const entries=[[1,0,0],[1,1,0]];
const room=load('./spell-build/integration/overnight-exchange-more.cjs').bind({places:{road:{
  status:'measured',barriers:[],cells:entries.map((at,i)=>({at,neighbors:[entries[1-i]]}))}}});
function scene(card=false){
  const d=K.defaults(card?'tarocchi':'cleric');
  const picks=card?{'gear-ready':['unarmed'],'gear-pack':['explorer'],'class-cantrips':['light','produce-flame','resistance','spare-the-dying'],
    'class-known':['cure-wounds','create-or-destroy-water']}:{'gear-guard':['none'],'class-cantrips':['light','spare-the-dying','guidance']};
  const hero=K.adjust({...d,origin:'Dwarf',picks:{...d.picks,...picks}});
  const other=K.adjust({...K.defaults(card?'fighter':'tarocchi'),name:'Echo',origin:'Elf'});
  const s=E.start({inventory:{entry:'road'}},{play:'a'.repeat(32),seed:2,partyBuild:K.party(hero,other)});
  s.members.hero.position=entries[0];s.members.ally.position=entries[1];
  s.members.ally.light={kind:'torch',until:1000};
  s.fight={place:'road',party:['hero','ally'],effects:{hero:{},ally:{}},order:['hero','ally'],index:0};
  s.sheets.hero.hp=1;s.sheets.ally.hp=1;
  return s;
}
function offered(s,id,t='hero'){
  const out=[];
  room.offer(s,(action,key,label,args)=>out.push({op:'battle',key:{action,key,...args},label,verb:'tactic'}));
  const found=out.find(c=>c.key.spell===id&&c.key.key===t);assert(found,id);return found;
}
function pair(s,c){
  const original=structuredClone(c);
  const [shown]=present(s,[c]);
  const [confirm,cancel]=present({...s,pending:c},[{op:'confirm',label:'Confirm · '+c.label},{op:'cancel',label:'Cancel'}]);
  assert.deepEqual(c,original);
  assert.deepEqual(shown.key,c.key);
  assert.equal(confirm.label,'Confirm · '+shown.label);assert.equal(cancel.label,'Cancel');
  assert(Buffer.byteLength(confirm.label)<=192);return {confirm,cancel};
}
const name=(s,c,encounter=true,effects=powers.describe(s,s.actor))=>focus({encounter,sheet:{creator:2,effects}},pair(s,c));
function options(s){
  const out=[];field.options(s,(op,key,label,verb)=>out.push({op,key,label,verb}));return out;
}
{
  const s=scene(),before=structuredClone(s);
  const self=offered(s,'cure-wounds'),other=offered(s,'healing-word','ally');
  assert.match(pair(s,self).confirm.label,/Action · Slot 1 · Heal 7–14 HP \(roll\) · 50%/);
  const guard={...s,sheets:{hero:s.sheets.hero,get ally(){assert.fail('target sheet')}}};
  const shown=pair(guard,other).confirm.label;
  assert.match(shown,/Echo · Bonus action · Slot 1 · Heal 7–10 HP/);assert(!shown.includes('%'));
  assert.deepEqual(s,before);
  const h=structuredClone(s);
  h.aid={sources:[{caster:'hero',target:'hero',rank:2,until:h.clock+1}],extra:{}};
  assert.match(pair(h,self).confirm.label,/0%/);
  const long={...other,label:'界'.repeat(60)};
  assert.equal(pair(s,long).confirm.label,'Confirm · '+long.label);
  room.cast(s,other.key,[]);
  assert.equal(s.sheets.hero.slots[0],1);assert.deepEqual(s.sheets.ally.cards,before.sheets.ally.cards);
  s.checkAids=[{caster:'hero',target:'hero',id:'resistance',until:s.clock+54}];
  const c=offered(s,'guidance','ally');
  const button=name(s,c);
  assert.equal(button.cancel,'Keep Resistance');
  assert.match(button.confirm,/Replace Resistance · Cast Guidance · Echo .*Action · Cantrip · Concentration · \+1d4/);
  assert(!name(s,c,true,[]));assert(!name(s,c,true,['a · concentrating','b · concentrating']));
  room.cast(s,c.key,[]);assert.equal(s.checkAids[0].id,'guidance');
  delete s.fight;s.checkAids[0].waiting=1;
  const fieldCast=options(s).find(c=>c.key.id==='guidance'&&c.key.target==='hero');
  assert.equal(name(s,fieldCast,false).cancel,'Keep Guidance');
  assert(!name(s,fieldCast,true));
}
{
  const s=scene(true),a=s.sheets.hero;
  a.cards=D.step(a.cards,X.profile(C.profile(a)),{kind:'draw'}).state;
  const c=offered(s,'cure-wounds','ally'),before=structuredClone(s);
  const guard={actor:s.actor,sheets:{hero:{cls:a.cls,picks:a.picks,scores:a.scores,get cards(){assert.fail('draw')}}}};
  const shown=pair(guard,c).confirm.label;
  const p=C.profile(a),mod=p.mods[p.casting];
  assert(shown.includes('Play '+D.label(c.key.payment.card)));
  assert(shown.includes('Heal '+(1+mod)+'–'+(8+mod)+' HP'));assert(!shown.includes('%'));
  const resistance=offered(s,'resistance');
  assert.match(pair(s,resistance).confirm.label,/Concentration · \+1d4/);
  assert.deepEqual(s,before);room.cast(s,c.key,[]);
  assert(a.cards.discard.includes(c.key.payment.card));assert.deepEqual(a.slots,before.sheets.hero.slots);
}
{
  const s=scene(true);delete s.fight;
  for(const level of [2,3]){
    const a=s.sheets.hero,picks=C.growth.options(a,level,{'growth-subclass':['spades']}).picks;
    s.sheets.hero=C.growth.apply(a,{level,picks});
  }
  function use(id,attrs={}){
    const c=options(s).find(c=>c.key.id===id&&Object.entries(attrs).every(([k,v])=>c.key[k]===v));
    assert(c,id);field.perform(s,c,[]);
  }
  use('cards-force-menu');use('cards-rank',{rank:9});use('cards-force',{card:36});use('cards-select',{card:36});
  use('cards-store',{spell:'cure-wounds'});use('cards-pass');s.actor='ally';
  const choice=options(s).find(c=>c.key.id==='cure-wounds'&&c.key.target==='ally');
  assert(choice);assert.equal(choice.key.amount,2);
  const {kitty}=s.sheets.hero.cards,mod=kitty.attack-2;
  const guard={actor:'ally',sheets:{hero:{cards:{kitty,get deck(){assert.fail('deck')}}},get ally(){assert.fail('holder')}}};
  const shown=pair(guard,choice).confirm.label;
  assert(shown.includes('Heal '+(2+mod)+'–'+(16+mod)+' HP'));assert(!shown.includes('%'));
  const before=s.sheets.ally.slots.slice();
  field.perform(s,choice,[]);assert.deepEqual(before,s.sheets.ally.slots);assert.equal(s.sheets.hero.cards.kitty,null);
  assert.equal(pair(s,choice).confirm.label,'Confirm · '+choice.label);
}
console.log('PASS staged on release64a. Room and card costs, ally privacy, active and waiting focus, transferred Kitty, cancellation labels.');
