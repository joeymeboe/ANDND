'use strict';
// Reader 10. Apply the proposed shared hooks to modules in memory only.
// This test can also run directly once the shared hooks have landed.
const fs=require('node:fs'),path=require('node:path'),{fileURLToPath}=require('node:url');
const {registerHooks}=require('node:module'),{isDeepStrictEqual:eq}=require('node:util');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const check=(v,what)=>{if(!v)throw Error('N2.8 '+what)};
const staged=new Map(),liveFile='campaign/spell-build/integration/overnight-exchange-more.cjs';
const integrated=read(liveFile).includes("require('../../session-exchange-next.cjs')");
if(!integrated)for(const part of read('evidence/production/spells/overnight/exchange-next/integration.patch').split(/^--- a\//m).slice(1)){
  const [header,...blocks]=part.split(/^@@ .*@@\n/m),name=header.split('\n')[0];
  check(/^campaign\/[\w/-]+\.cjs$/.test(name)&&header===name+'\n+++ b/'+name+'\n','scope');
  let text=read(name);
  for(const hunk of blocks){
    const lines=hunk.replace(/\n$/,'').split('\n');
    const side=omit=>lines.filter(s=>s[0]!==omit).map(s=>s.slice(1)).join('\n')+'\n';
    const from=side('+'),to=side('-');
    check(text.split(from).length===2,'stale hook '+name);
    text=text.replace(from,()=>to);
  }
  staged.set(name,text);
}
const manager='campaign/mapmaking/v2/release/manage.cjs';
check((staged.get(manager)||read(manager)).includes("'session-exchange-next'"),'stage');
const hook=registerHooks({load(url,context,next){
  if(url.startsWith('file:')){
    const name=path.relative(root,fileURLToPath(url));
    check(!/dm-spell-(sources|aliases)\.json/.test(name),'authoring import');
    if(staged.has(name))return {format:'commonjs',shortCircuit:true,source:staged.get(name)};
  }
  return next(url,context);
}});
const load=name=>require('../campaign/'+name+'.cjs');
const G=load('room-geometry43'),geo=G.load(G.full),pr=G.proximity(),x=load('dm-house-sources43').sources();
const C=load('game-runtime').Characters,K=C.house43.creator,E=load('dm-house-events43');
const world=load('dm-house-crossings43').bind(x,geo);
function entrance(){
  for(const [id,rec] of Object.entries(pr.records)){
    const marks=rec.marks.filter(m=>m.role==='printed-X');
    if(rec.hold||!marks.length||!rec.trigger)continue;
    for(const [key,edge] of Object.entries(geo.endpoints)){
      if(!rec.places.includes(edge.destination)||x.rules.gates[edge.route].mode!=='free')continue;
      const seats=G.arrival(edge,{grouped:true}),reverse=geo.endpoints[edge.reverse];
      if(!seats||!eq(seats[0],rec.trigger)||seats.some(a=>marks.some(m=>eq(m.at,a))))continue;
      const pair=G.arrival(reverse,{grouped:true});
      if(pair&&eq(pair[0],edge.at))return {id,key,pair,place:edge.origin};
    }
  }
  throw Error('No witnessed threshold');
}
const entry=entrance(),start=E.start;
E.start=(rules,input)=>{
  const h=start(rules,input);
  h.grouped=true;
  for(const [i,k] of ['hero','ally'].entries()){
    const m=h.members[k];
    m.place=entry.place;m.position=entry.pair[i];world.notice(h,k,E.canSee(h,k));
  }
  return h;
};
check(process.env.ANDND_MYSTIC10==='1'&&Object.hasOwn(C.creator2.classes,'mystic'),'reader 10');
const {TarocchiDeck44:D,ExpandedClasses44:X}=load('game-runtime');
const d=K.defaults('tarocchi');
function build(cantrips){
  return K.adjust({...d,origin:'Dwarf',picks:{...d.picks,'gear-ready':['unarmed'],'gear-pack':['explorer'],
    'class-cantrips':cantrips,'class-known':['cure-wounds','create-or-destroy-water']}});
}
const hero=build(['light','produce-flame','resistance','spare-the-dying']);
const ally=K.adjust({...K.defaults('fighter'),name:'Echo',origin:'Elf'});
const input={play:'a'.repeat(32),seed:2,partyBuild:K.party(hero,ally)};
const dm=load('dm-house43').open();
let s=dm.start(input);
const choices=()=>dm.scene(s).actions;
const choose=predicate=>{
  const row=choices().find(predicate);
  check(row,'missing '+predicate.name);
  s=dm.choose(s,{id:row.id,head:dm.head(s)});
};
function confirm(a){return a.op==='confirm'}
function cancel(a){return a.op==='cancel'}
// Exercise the one exploration boundary affected by extracting the
// funding function. Draw and select through the original field menu.
function exploration(){
  const initial=s;
  const select=id=>{choose(a=>a.op==='ability'&&a.target?.id===id);if(s.play.pending)choose(confirm)};
  select('cards-draw');
  const {clock,sheets}=s.play;
  select('cards-select');
  const card=s.play.members.hero.cardMenu.card;
  select('light');
  check(s.play.clock===clock+6&&s.play.members.hero.light?.kind==='magic'&&
    !s.play.members.hero.cardMenu&&s.play.sheets.hero.cards.discard.includes(card)&&
    eq(s.play.sheets.hero.cards.hand,sheets.hero.cards.hand.filter(c=>c!==card)),'quiet debit and clock');
  s=initial;
}
if(!process.argv[2]||process.argv.includes('field'))exploration();
if(process.argv.length===3&&process.argv[2]==='field'){
  hook.deregister();
  console.log('PASS N2.8 exploration draw, selection, debit and six-second clock');
  return;
}
choose(function cross(a){return a.op==='go'&&a.target===entry.key});
choose(confirm);
const base=s.play;
check(base.fight?.id===entry.id&&base.actor==='hero','ordinary incident');
const spell=(id,k='hero')=>a=>a.target?.action==='room-spell'&&a.target.spell===id&&a.target.key===k;
const incidents=load('dm-house-incidents43').bind(x,world);
function list(h){
  const result=[];
  incidents.options(h,(op,key,label)=>result.push({op,key,label}));
  return result;
}
function pick(h,id,t='hero'){
  return list(h).find(c=>c.key.action==='room-spell'&&c.key.spell===id&&c.key.key===t);
}
function apply(h,c){
  const rows=[],clock=h.clock;
  incidents.perform(h,c,rows);
  check(h.clock===clock&&rows.some(r=>r.cause==='personal.'+c.key.spell),'single room clock '+c.key.spell);
}
function deny(h,c){
  const before=structuredClone(h);
  let refused=false;
  try{incidents.perform(h,c,[])}catch{refused=true}
  check(refused&&eq(before,h),'refused without mutation');
}
check(!list(base).some(c=>c.key.action==='room-spell'),'no free card casting');
choose(a=>a.target?.action==='card-draw');choose(confirm);
const drawn=s.play,held=drawn.sheets.hero.cards.hand;
const charge=held.find(card=>D.slot(card,1)===1);
check(drawn.fight.bonus&&!drawn.fight.used&&held.length===5&&charge!==undefined,'real bonus draw');
const cases={
  light:h=>h.members.hero.light.kind==='magic'&&h.members.hero.light.until===h.clock+3600,
  'produce-flame':h=>h.members.hero.light.kind==='produce-flame'&&h.members.hero.light.until===h.clock+600,
  resistance:h=>h.checkAids.some(a=>a.id==='resistance'&&a.until===h.clock+60),
  'spare-the-dying':h=>h.fight.effects.ally.pass===3&&h.fight.effects.ally.fail===0&&!h.sheets.ally.hp,
  'cure-wounds':h=>h.sheets.ally.hp>0&&!h.fight.effects.ally.fail&&!h.fight.effects.ally.pass,
  prestidigitation:h=>h.members.hero.light.kind==='torch'&&h.members.hero.equipment.torch===9
};
function fresh(pair){
  const h=structuredClone(drawn),init=E.start(x,{...input,partyBuild:pair});
  h.partyBuild=init.partyBuild;h.sheets=init.sheets;
  for(const k of ['hero','ally'])h.members[k].equipment=init.members[k].equipment;
  return h;
}
function down(h){
  h.sheets.ally.hp=0;
  Object.assign(h.fight.effects.ally,{fail:2,pass:1});
}
function trial(id){
  const h=structuredClone(drawn);
  if(id==='prestidigitation'){
    const a=fresh(K.party(build(['prestidigitation','light','produce-flame','resistance']),ally));
    h.partyBuild=a.partyBuild;h.sheets.hero=a.sheets.hero;
    const t=h.sheets.hero;
    t.cards=D.step(t.cards,X.profile(C.profile(t)),{kind:'draw'}).state;
  }
  const other=['cure-wounds','spare-the-dying'].includes(id);
  if(other)down(h);
  const c=pick(h,id,other?'ally':'hero');
  check(c&&c.key.payment.owner==='hero'&&c.label.includes(D.label(c.key.payment.card)),id+' paid choice');
  const t=h.sheets.hero,rank=Number(id==='cure-wounds');
  const expected=D.step(t.cards,X.profile(C.profile(t)),{kind:'cast',card:c.key.payment.card,slot:rank,ace:false}).state;
  if(other){
    const moved=structuredClone(h);moved.members.ally.position=null;
    deny(moved,c);
    if(!rank){
      const stable=structuredClone(h);stable.fight.effects.ally.pass=3;
      deny(stable,c);
    }
  }
  apply(h,c);
  check(cases[id](h)&&h.fight.used&&h.fight.bonus&&eq(t.cards,expected)&&eq(t.slots,drawn.sheets.hero.slots),id+' effect');
}
function joined(){
  const water=spell('create-or-destroy-water'),offer=choices().find(water);
  check(offer&&offer.target.slot===1&&offer.target.payment.card===charge,'earned slot');
  const before=pick(drawn,'create-or-destroy-water');
  const bad=structuredClone(before);
  bad.key.payment.card=held.find(card=>!D.slot(card,1));
  deny(structuredClone(drawn),bad);
  const stale=structuredClone(drawn);
  stale.sheets.hero.cards=D.step(stale.sheets.hero.cards,X.profile(C.profile(stale.sheets.hero)),
    {kind:'discard',card:charge}).state;
  deny(stale,before);
  choose(water);choose(cancel);
  check(eq(s.play.sheets,drawn.sheets)&&eq(s.play.fight,drawn.fight)&&s.play.dice===drawn.dice,'cancel');
  choose(water);choose(confirm);
  const t=s.play.sheets.hero;
  check(s.play.members.hero.equipment.water===0&&s.play.fight.used&&s.play.fight.actionSpell&&
    s.play.clock===drawn.clock&&s.play.dice===drawn.dice&&t.cards.discard.includes(charge)&&
    eq(t.cards.hand,held.filter(v=>v!==charge))&&eq(t.slots,drawn.sheets.hero.slots),'single payment');
  check(eq(load('dm-house43').open().restore(JSON.parse(JSON.stringify(s)),dm.head(s)),s),'paid cold replay');
}
function mixed(){
  const d=K.defaults('cleric');
  const hero=K.adjust({...d,origin:'Dwarf',picks:{...d.picks,'gear-guard':['none'],
    'class-cantrips':['light','spare-the-dying','guidance']}});
  const h=fresh(K.party(hero,{...K.defaults('tarocchi'),name:'Echo'}));
  h.fight=structuredClone(base.fight);
  down(h);
  const pack=structuredClone(h.sheets.ally.cards);
  const word=pick(h,'healing-word','ally');
  check(word&&!word.key.payment,'mixed-party caster');
  const lit=structuredClone(h);
  apply(lit,pick(lit,'light'));
  check(cases.light(lit)&&eq(lit.sheets.ally.cards,pack),'ordinary light');
  const spare=structuredClone(h);
  apply(spare,pick(spare,'spare-the-dying','ally'));
  check(cases['spare-the-dying'](spare),'ordinary stabilization');
  apply(h,word);
  check(!pick(h,'cure-wounds')&&h.sheets.ally.hp&&h.fight.bonusSpell&&
    h.sheets.hero.slots[0]===1&&eq(h.sheets.ally.cards,pack),'only caster funded');
  apply(h,pick(h,'guidance'));
  check(h.fight.used&&h.fight.bonusSpell&&eq(h.sheets.ally.cards,pack),'bonus followed by cantrip');
}
const selected=process.argv.slice(2).filter(id=>id!=='field'),failures=[];
for(const id of selected.length?selected:[...Object.keys(cases),'joined','mixed']){
  try{if(id==='joined')joined();else if(id==='mixed')mixed();else trial(id)}
  catch(e){failures.push(id+' '+e.message.slice(0,70)+' '+e.stack.split('\n').slice(1,5).map(x=>x.split('/').pop()).join(' '))}
}
hook.deregister();
check(!failures.length,failures.join('\n'));
console.log('PASS N2.8',integrated?'integrated':'staged',selected.length?selected.join(','):'7 paid card spells, mixed party, targeting, timing, cancellation, debit and cold replay');
