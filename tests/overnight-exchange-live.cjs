'use strict';
// N2.6. Exercise the integrated reader directly. The disposable party
// starts at an actual inbound threshold. No private names or points in output.
const fs=require('node:fs'),path=require('node:path'),{fileURLToPath}=require('node:url');
const {registerHooks}=require('node:module'),{isDeepStrictEqual:eq}=require('node:util');
const root=path.resolve(__dirname,'..');
const folder='evidence/production/spells/overnight/exchange-live/';
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const check=(v,what)=>{if(!v)throw Error('N2.6 '+what)};
const pinned=JSON.parse(read(folder+'allowlist.json'));
const extra='campaign/spell-build/integration/overnight-exchange-more.cjs';
if(read('campaign/mapmaking/v2/release/manage.cjs').includes("'"+extra+"'")){
  pinned.push(extra);
  pinned.sort();
}
const hook=registerHooks({load(url,context,next){
  if(url.startsWith('file:')){
    const name=path.relative(root,fileURLToPath(url));
    check(!/dm-spell-(sources|aliases)\.json|(^|\/)tests\//.test(name),'authoring import');
    if(/^campaign\/(dm-)?spell-|^game\/spell-/.test(name)&&!['game/spell-data.js','game/spell-practice.js',
        'campaign/spell-preview.cjs','campaign/spell-levels/0/fire-bolt.cjs','campaign/spell-levels/2/scorching-ray.cjs'].includes(name))
      check(pinned.includes(name),'unstaged dependency '+name);
  }
  return next(url,context);
}});
const load=name=>require('../campaign/'+name+'.cjs');
const G=load('room-geometry43'),geo=G.load(G.full),pr=G.proximity(),x=load('dm-house-sources43').sources();
const C=load('game-runtime').Characters,K=C.house43.creator,E=load('dm-house-events43');
const world=load('dm-house-crossings43').bind(x,geo);
const live='spell-build/integration/overnight-exchange-live';
const book=load('spell-build/integration/overnight-exchange-book');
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
const hero=K.adjust({...d,origin:'Dwarf',picks:{...d.picks,'gear-guard':['none']}});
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
function cast(a){return a.target?.action==='guiding-bolt'}
choose(function cross(a){return a.op==='go'&&a.target===entry.key});
choose(confirm);
const before=s.play,f=before.fight;
check(f&&f.id===entry.id&&!f.board&&before.actor==='hero'&&!f.used,'ordinary incident');
const menu=choices(),offers=menu.filter(cast);
check(offers.length>=2&&offers.every(o=>o.label.includes('Disadvantage')&&o.label.includes('Slot 1')&&
  menu.some(n=>n.target?.action==='inflict-wounds'&&n.target.key===o.target.key)),'measured offers');
check(new Set(offers.map(t=>t.label)).size===offers.length,'distinct label');
const [i,j]=offers.map(t=>t.target.key);
choose(cast);choose(cancel);
check(eq(s.play.fight,f)&&s.play.dice===before.dice&&eq(s.play.sheets,before.sheets),'cancel');
choose(cast);choose(confirm);
const paid=s.play,g=paid.fight;
check(g.used&&paid.sheets.hero.slots[0]===before.sheets.hero.slots[0]-1&&
  eq(paid.sheets.ally,before.sheets.ally)&&paid.dice===before.dice+6,'one slot and two d20 plus four d6');
check(g.hp.every((hp,n)=>hp===f.hp[n]-(n===i?19:0))&&g.guidedByTarget?.[i]&&!g.guidedByTarget?.[j],
  'only chosen recipient');
const cold=load('dm-house43').open();
check(eq(cold.restore(JSON.parse(JSON.stringify(s)),dm.head(s)),s),'cold replay');
const incidents=load('dm-house-incidents43').bind(x,world);
const deny=mutate=>{
  const h=structuredClone(before);
  mutate(h);
  const options=[];
  incidents.options(h,(_,key)=>options.push(key));
  check(!options.some(k=>k.action==='guiding-bolt'&&k.key===i),'held target');
};
deny(h=>h.fight.origins.reverse());
deny(h=>h.npc['active.'+h.fight.slot]={place:h.fight.place});
deny(h=>h.world.smoke=[h.fight.place]);
deny(h=>h.members.hero.light={kind:'torch',until:600});
deny(h=>h.sheets.hero.slots[0]=0);
choose(function end(a){return a.target?.action==='end'});choose(confirm);
check(s.play.actor==='ally','second seat');
const second=s;
for(const key of [j,i]){
  s=second;
  choose(function attack(a){return a.target?.action==='strike'&&a.target.key===key});
  choose(confirm);
  check(Boolean(s.play.fight.guidedByTarget?.[i])===(key!==i),'one target rider');
}
// Each domain follows the same paid attack permission. Verify their actual
// associated spells on creator sheets, including Light and Nature cantrips.
for(const domain of book.domains){
  if(domain==='life')continue;
  const changed=K.adjust({...hero,picks:{...hero.picks,'class-subclass':[domain]}});
  const current=E.start(x,{...input,partyBuild:K.party(changed,ally)});
  const h=structuredClone(before);
  h.sheets.hero=current.sheets.hero;
  h.partyBuild=current.partyBuild;
  h.members.hero.equipment=current.members.hero.equipment;
  const paidChoices=[];
  incidents.options(h,(_,key)=>{if(key.action==='guiding-bolt')paidChoices.push(key)});
  check(paidChoices.length===offers.length,'domain '+domain);
}
E.start=start;
hook.deregister();
const runtime=new Set(['campaign/dm-spell-printings.json']);
function trace(m){
  const name=path.relative(root,m.filename);
  if(runtime.has(name)||!/^campaign\/(dm-spell-|spell-|rules-expansion\/)|^game\/spell-/.test(name))return;
  runtime.add(name);
  for(const child of m.children)trace(child);
}
trace(require.cache[require.resolve('../campaign/'+live+'.cjs')]);
const files=[...runtime].sort();
check(files.includes('campaign/spell-build/integration/overnight-dispatch.cjs')&&
  files.includes('campaign/dm-spell-funding.cjs')&&!files.some(n=>n.includes('dm-spell-sources')),'scope');
check(eq(files,pinned),'allowlist drift');
// Test-only comparison, after the reader hooks are removed. Never import
// or stage the authoring library in the ordinary reader.
const canonical=JSON.parse(read('campaign/dm-spell-sources.json'));
const grants=JSON.parse(read('campaign/dm-spell-grants.json'));
const identities=['class-cleric',...book.domains.map(k=>'subclass-phb-cleric-'+k)];
const required=[...new Set(grants.groups.filter(g=>identities.includes(g.id)).flatMap(g=>
  g.routes.filter(t=>t.min<=3&&(!t.requiresList||t.requiresList==='base')).flatMap(t=>t.spells)))].sort();
const conditions=JSON.parse(read('campaign/dm-spell-conditions.json'));
const wands=['dmg-item-281','dmg-item-282',...conditions.rows.filter(r=>r.disposition==='conditional').map(r=>r.id)];
const source=read('campaign/dm-spell-wands.cjs');
const ranks=grants.groups.filter(g=>wands.includes(g.id)).flatMap(g=>g.routes.flatMap(t=>t.spells));
for(const id of ranks){
  const level=canonical.spells.find(r=>r.id===id).level;
  check(source.includes("['"+id+"',"+level+"]"),'wand base rank');
}
check(eq(required,book.entries.map(t=>t.id)),'subset ids');
for(const row of book.entries){
  const base=canonical.spells.find(t=>t.id===row.id);
  check(row.source===base.source&&row.level===base.level&&row.classes.includes('cleric')===base.classes.includes('cleric')&&row.tags.includes('ritual')===base.tags.includes('ritual')&&
    (row.id!=='guiding-bolt'||eq(base,row)),'catalog mismatch');
}
console.log('PASS N2.6 measured incident, seven domain offers, target-specific disadvantage, debit, cold replay, refusals and targeted consumption. Runtime files',files.length);
