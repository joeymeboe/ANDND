'use strict';
// Reader 9. Apply the proposed shared hooks to modules in memory only.
// This test can also run directly once the shared hooks have landed.
const fs=require('node:fs'),path=require('node:path'),{fileURLToPath}=require('node:url');
const {registerHooks}=require('node:module'),{isDeepStrictEqual:eq}=require('node:util');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const check=(v,what)=>{if(!v)throw Error('N2.7 '+what)};
const staged=new Map(),liveFile='campaign/spell-build/integration/overnight-exchange-live.cjs';
const integrated=read(liveFile).includes("require('./overnight-exchange-more.cjs')");
if(!integrated)for(const part of read('evidence/production/spells/overnight/exchange-more/integration.patch').split(/^--- a\//m).slice(1)){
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
check((staged.get(manager)||read(manager)).includes("'campaign/spell-build/integration/overnight-exchange-more.cjs'"),'stage');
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
const d=K.defaults('cleric');
const hero=K.adjust({...d,origin:'Dwarf',picks:{...d.picks,'gear-guard':['none'],
  'class-prepared':['guiding-bolt','sanctuary','healing-word','inflict-wounds']}});
const ally=K.adjust({...K.defaults('fighter'),name:'Echo',origin:'Elf'});
const input={play:'a'.repeat(32),seed:53,partyBuild:K.party(hero,ally)};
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
function owned(cls,cantrips,prepared){
  const d=K.defaults(cls),picks={...d.picks};
  if(picks['gear-ready'][0]==='crossbow')picks['gear-ready']=['dagger'];
  if(picks['gear-guard'])picks['gear-guard']=['none'];
  if(cantrips)picks['class-cantrips']=cantrips;
  if(prepared)picks[picks['class-prepared']?'class-prepared':'class-known']=prepared;
  const a=K.adjust({...d,origin:'Dwarf',picks});
  const current=E.start(x,{...input,partyBuild:K.party(a,ally)});
  const h=structuredClone(base);
  h.sheets.hero=current.sheets.hero;
  h.partyBuild=current.partyBuild;
  h.members.hero.equipment=current.members.hero.equipment;
  return h;
}
const cases=[];
function add(h,id,test,init=()=>{}){
  cases.push({h,id,test,init});
}
const cleric=owned('cleric',['thaumaturgy','guidance','resistance'],['sanctuary','cure-wounds','healing-word','guiding-bolt']);
const druid=owned('druid',['druidcraft','produce-flame'],['jump','goodberry','longstrider','create-or-destroy-water']);
const arcane=owned('sorcerer',['prestidigitation','light','fire-bolt','ray-of-frost'],['mage-armor','false-life']);
const warlock=owned('warlock');
const buff=id=>h=>h.buffs?.some(b=>b.spell===id&&b.target==='hero'&&b.caster==='hero');
const wound=h=>h.sheets.hero.hp--;
add(cleric,'cure-wounds',h=>h.sheets.hero.hp===cleric.sheets.hero.hp&&!pick(h,'sanctuary'),wound);
add(cleric,'healing-word',h=>h.sheets.hero.hp===cleric.sheets.hero.hp&&!pick(h,'cure-wounds')&&
  !list(h).some(c=>c.key.action==='guiding-bolt')&&pick(h,'guidance'),h=>h.sheets.hero.hp-=1);
add(cleric,'sanctuary',buff('sanctuary'));
for(const id of ['guidance','resistance'])add(cleric,id,h=>h.checkAids.some(v=>v.id===id&&v.until===h.clock+60));
add(cleric,'thaumaturgy',h=>h.members.hero.light.tint.until===h.clock+60,h=>h.members.hero.light={kind:'candle',until:h.clock+600});
for(const id of ['jump','longstrider'])add(druid,id,buff(id));
add(druid,'goodberry',h=>h.berries[0].count===10);
add(druid,'create-or-destroy-water',h=>h.members.hero.equipment.water===druid.members.hero.equipment.water-1);
add(druid,'produce-flame',h=>h.members.hero.light.kind==='produce-flame');
for(const [h,id] of [[druid,'druidcraft'],[arcane,'prestidigitation']])
  add(h,id,(r,c)=>r.members.hero.equipment[c.key.supply]===h.members.hero.equipment[c.key.supply]-1&&r.members.hero.light.kind===c.key.supply);
for(const id of ['false-life','mage-armor'])add(arcane,id,buff(id));
add(warlock,'armor-of-agathys',h=>buff('armor-of-agathys')(h)&&h.buffs[0].hp===5);
const failures=[];
for(const {h,id,test,init} of cases){
  if(process.argv[2]&&!process.argv.slice(2).includes(id))continue;
  const r=structuredClone(h);
  init(r);
  try{
    const c=pick(r,id);
    check(c&&c.label.includes(c.key.slot?'Slot '+c.key.slot:'Cantrip')&&/ · (Action|Bonus action)/.test(c.label),'missing cost');
    const quick=['healing-word','sanctuary'].includes(id);
    apply(r,c);
    check(test(r,c)&&r.sheets.hero.slots[0]===h.sheets.hero.slots[0]-c.key.slot&&
      r.fight.used===!quick&&r.fight.bonus===quick,'outcome');
  }catch(e){failures.push(id+' '+e.message.slice(0,64)+' '+e.stack.split('\n')[1].trim().split('/').pop())}
}
// Isolate a wall without moving either seat. Remove just the return
// edge on a disposable geometry copy, never in the registered room.
function edge(){
  const h=structuredClone(cleric),place=h.fight.place;
  h.sheets.ally.hp--;
  const c=pick(h,'cure-wounds','ally');
  check(c,'adjacent target');
  const g=structuredClone(geo.places[place]);
  const from=h.members.hero.position,to=h.members.ally.position;
  const cell=g.cells.find(v=>eq(v.at,to));
  cell.neighbors=cell.neighbors.filter(n=>!eq(n,from));
  const api=load('spell-build/integration/overnight-exchange-more').bind({places:{[place]:g}});
  const before=structuredClone(h),rows=[];
  let refused=false;
  try{api.cast(h,c.key,rows)}catch(e){refused=e.message==='Unavailable room spell.'}
  check(refused&&!rows.length&&eq(h,before),'one-way edge denied before debit');
}
if(!process.argv[2]||process.argv.includes('edge'))edge();
function exercise(){
  const down=structuredClone(cleric);
  down.sheets.ally.hp=0;
  Object.assign(down.fight.effects.ally,{pass:1,fail:2});
  const cure=pick(down,'cure-wounds','ally');
  check(cure,'touch opportunity');
  const moved=structuredClone(down);
  moved.members.ally.position=moved.members.hero.position;
  deny(moved,cure);
  deny(down,{...cure,key:{...cure.key,slot:2}});
  apply(down,cure);
  check(down.sheets.ally.hp>0&&!down.fight.effects.ally.pass&&!down.fight.effects.ally.fail,'revived adjacent ally');
  const other=structuredClone(cleric);
  wound(other);
  const heal=pick(other,'healing-word');
  apply(other,pick(other,'guidance'));
  apply(other,heal);
  check(other.fight.used&&other.fight.bonus,'cantrip then bonus');
  const forged=structuredClone(cleric);
  const planned=pick(forged,'sanctuary');
  forged.fight.reaction={k:'hero'};
  deny(forged,planned);
  delete forged.fight.reaction;
  forged.sheets.hero.slots[0]=0;
  deny(forged,planned);
  const origin=s;
  choose(spell('guidance'));choose(cancel);
  check(eq(s.play.sheets,base.sheets)&&eq(s.play.fight,base.fight)&&!s.play.checkAids,'cancel');
  const native=choices().find(a=>a.target?.action==='inflict-wounds');
  check(native&&choices().some(spell('sanctuary')),'paid menu');
  choose(spell('sanctuary'));choose(confirm);
  check(s.play.fight.bonusSpell&&!s.play.fight.used&&
    s.play.sheets.hero.slots[0]===base.sheets.hero.slots[0]-1&&
    !choices().some(a=>['inflict-wounds','guiding-bolt'].includes(a.target?.action))&&
    choices().some(a=>a.target?.action==='sacred-flame'),'bonus blocks leveled attacks only');
  deny(structuredClone(s.play),{op:'battle',key:native.target,label:native.label});
  choose(spell('guidance'));choose(confirm);
  check(s.play.fight.used&&s.play.checkAids[0].id==='guidance'&&s.play.clock===base.clock,'action committed');
  check(eq(load('dm-house43').open().restore(JSON.parse(JSON.stringify(s)),dm.head(s)),s),'cold replay');
  choose(a=>a.target?.action==='end');choose(confirm);
  check(s.play.actor==='ally'&&!s.play.fight.bonusSpell&&!s.play.fight.used&&!s.play.fight.bonus,'fresh turn');
  s=origin;
  choose(function bolt(a){return a.target?.action==='guiding-bolt'});choose(confirm);
  check(s.play.fight.actionSpell&&!choices().some(spell('sanctuary')),'native leveled action excludes bonus');
  deny(structuredClone(s.play),planned);
}
if(!process.argv[2]||process.argv.includes('joined'))try{exercise()}catch(e){failures.push('joined '+e.message.slice(0,65)+' '+e.stack.split('\n').slice(1,5).map(t=>t.split('/').pop()).join(' '))}
hook.deregister();
check(!failures.length,failures.join('\n'));
console.log('PASS N2.7',integrated?'integrated':'staged',process.argv[2]?process.argv.slice(2).join(','):'16 creator casts, payment, round, revival, refusals and cold replay');
