'use strict';
// Trusted desktop book owner. PHB (2014) pp. 110 and 169. Only the
// authorized host supplies a written source, time, funds, and study result.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const L=require('./dm-spell-lists.cjs'),S=require('./dm-spell-special.cjs');
const feat='feat-phb-ritual-caster',ancient='optionalfeature-phb-book-of-ancient-secrets';
const tome='optionalfeature-phb-pact-of-the-tome';
const token=t=>typeof t==='string'&&/^[a-z][a-z0-9-]{0,45}$/.test(t);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const check=(v,key)=>{if(!v)throw Error('Ritual book: '+key)};
const hash=row=>createHash('sha256').update(JSON.stringify(row)).digest('hex');
function context(lib,p,r,group){
  const {policy,origins=[],features:f}=r;
  const {actor,level,cls}=p,books=policy.books||[];
  check(r.edition===lib.edition&&p.edition===lib.edition&&r.revision===L.digest&&
    policy.actor===actor&&policy.level===level&&policy.cls===cls&&p.characterLevel===level,'authority');
  const isFeat=group===feat;
  check(isFeat||group===ancient,'origin');
  const entry=(isFeat?origins:f?.learned)?.find(x=>x.group===group);
  const book=isFeat?entry?.book:f?.book;
  check(entry&&token(book?.instance)&&typeof book.present==='boolean'&&
    count(entry.since)&&entry.since<=level,'book identity');
  const selected=isFeat?entry.picks:entry.choices;
  const list=isFeat?entry.list:null;
  const choice=L.get(group).routes.find(t=>!isFeat||t.option===list+'-spells');
  check(choice&&entry.since>=choice.min&&Array.isArray(selected)&&
    selected.length===choice.count&&new Set(selected).size===choice.count&&selected.every(id=>
      choice.spells.includes(id)&&L.hasSource(lib.lookup(id),books)),'initial rituals');
  const held=book.present&&book.inHand===true;
  if(isFeat){
    check(entry.actor===actor&&entry.verified===true&&book.actor===actor&&book.group===feat&&
      (!held||selected.every(id=>p.grants.some(g=>g.provider===feat&&g.id===id&&
        g.mode==='ritual'&&g.ritualBook===book.instance))),'feat ownership');
  }else{
    check(cls==='warlock'&&f.active===true&&f.ritualsActive===true&&f.pact==='Tome'&&book.owner===actor&&
      typeof book.inHand==='boolean'&&(!book.inHand||book.present),'tome ownership');
    const oath=origins.find(o=>o.group===tome);
    if(oath)check(oath.since<=entry.since&&oath.book.instance===book.instance&&
      oath.book.present===book.present,'pact book mismatch');
    check(!origins.some(o=>o.group===feat&&o.book.instance===book.instance),'overlapping books');
    // Reuse the invocation reader for class, limit, prerequisite and identity.
    const offers=S.offers(lib,p,r,selected[0]);
    check(!held||offers.some(o=>o.provider===ancient&&o.mode==='ritual'&&o.book===book.instance),
      'invocation');
  }
  const provider=isFeat?'ritual-caster-copy':'ancient-secrets-copy';
  const allowed=isFeat?new Set(L.lists(lib,{actor,cls:list,level:20,books}).options):null;
  return {actor,level,cls,group,book,since:entry.since,selected,list,books,held,provider,
    routes:L.get(provider).routes,stat:choice.ability,allowed};
}
// Recompute every study at its original character level. A later level gain
// cannot make an early study legal or change its transcription cost.
function study(lib,c,history,{revision,level,source,budget}){
  check(count(revision)&&revision<Number.MAX_SAFE_INTEGER&&revision>history.revision&&
    count(level)&&level>=history.level&&level<=c.level,'sequence');
  const row=lib.resolve(source.ref);
  check(['spellbook','ritual-book'].includes(source.kind)&&token(source.instance)&&
    source.instance!==c.book.instance&&(!history.kinds.has(source.instance)||
      history.kinds.get(source.instance)===source.kind),'written source');
  if(source.kind==='spellbook')
    check(L.lists(lib,{actor:c.actor,cls:'wizard',level:20,books:c.books}).options.includes(row.id),
      'outside ordinary spellbook');
  const written={kind:source.kind,instance:source.instance,actor:c.actor,revision,
    ref:lib.reference(row.id),present:true,verified:true};
  check(equal(source,written),'reading authority');
  check(row.level>0&&row.tags.includes('ritual')&&L.hasSource(row,c.books)&&
    c.routes.some(t=>t.rank===row.level&&t.min<=level&&t.spells.includes(row.id))&&
    (!c.allowed||c.allowed.has(row.id))&&!history.ids.has(row.id),'copy access');
  const cost={minutes:120*row.level,copper:5000*row.level};
  const before={minutes:budget.minutes,copper:budget.copper};
  check(equal(before,budget)&&Object.keys(cost).every(k=>count(before[k])&&before[k]>=cost[k]),'study budget');
  const after={minutes:before.minutes-cost.minutes,copper:before.copper-cost.copper};
  return {edition:lib.edition,grants:L.digest,actor:c.actor,cls:c.cls,level,revision,group:c.group,
    book:c.book.instance,since:c.since,list:c.list,selected:[...c.selected],previous:history.head,
    source:written,budget:before,cost,after};
}
function completion(quote){
  const window={actor:quote.actor,revision:quote.revision,verified:true,complete:true,
    uninterrupted:true,minutes:quote.cost.minutes};
  return {quote,window,digest:hash([quote,window])};
}
function replay(lib,c){
  const h={ids:new Set(c.selected),kinds:new Map(),level:c.since,revision:-1,head:null};
  const entries=c.book.studies===undefined?[]:c.book.studies;
  check(Array.isArray(entries)&&entries.length<=lib.entries.length,'history');
  for(const row of entries){
    const receipt=completion(study(lib,c,h,row.quote));
    check(equal(row,receipt),'changed study');
    h.ids.add(receipt.quote.source.ref.id);
    h.kinds.set(receipt.quote.source.instance,receipt.quote.source.kind);
    h.level=receipt.quote.level;h.revision=receipt.quote.revision;h.head=receipt.digest;
  }
  check((c.book.studyHead??null)===h.head,'changed history');
  return h;
}
// Called after the original feat and pact readers. No changes to a prior
// feature snapshot unless the host has opted into the new Tome reader.
function bind(lib,p,r){
  const f=r.features,entries=[];
  if(r.origins?.some(o=>o.group===feat&&(o.book?.studies!==undefined||o.book?.studyHead!==undefined)))
    entries.push(feat);
  if(f?.active===true&&f.ritualsActive===true)entries.push(ancient);
  if(!entries.length)return p;
  const out=structuredClone(p);
  for(const group of entries){
    const c=context(lib,p,r,group),history=replay(lib,c);
    if(!c.held)continue;
    const stat=c.stat,attack=p.proficiency+r.mods[stat];
    check(Number.isSafeInteger(attack),'modifier');
    const add=(id,provider)=>{
      const s=lib.lookup(id);
      check(s?.id===id&&s.tags.includes('ritual')&&L.hasSource(s,c.books),'ritual');
      out.grants.push({id,provider,origin:group,mode:'ritual',rank:s.level,stat,attack,dc:8+attack,
        pool:null,ritualBook:c.book.instance});
    };
    for(const id of history.ids){
      if(c.selected.includes(id)){
        if(group===ancient)add(id,'book-of-ancient-secrets');
      }else add(id,c.provider);
    }
    if(group===ancient)for(const id of p.lists.learned)
      if(!history.ids.has(id)&&lib.lookup(id).tags.includes('ritual'))add(id,'book-of-ancient-secrets');
  }
  return out;
}
// The revision, source and budget must come from one authoritative snapshot.
// The content digest detects edits during replay. It cannot authorize input.
function plan(lib,s){
  check(!s.pending&&!s.interrupt,'pending action');
  const p=require('./dm-spell-access.cjs').rebuild(lib,s.record);
  const c=context(lib,p,s.record,s.group);
  check(c.held,'book unavailable');
  return study(lib,c,replay(lib,c),{revision:s.revision,level:p.level,source:s.source,budget:s.budget});
}
function finish(lib,s,quote,window){
  const expected=plan(lib,s);
  check(equal(quote,expected),'stale approval');
  const receipt=completion(expected);
  check(equal(window,receipt.window),'unearned time');
  const next=structuredClone(s);
  const book=s.group===feat?next.record.origins.find(o=>o.group===feat).book:next.record.features.book;
  (book.studies??=[]).push(structuredClone(receipt));book.studyHead=receipt.digest;
  next.revision++;next.budget=structuredClone(expected.after);
  require('./dm-spell-access.cjs').rebuild(lib,next.record);
  return {state:next,receipt};
}
module.exports=Object.freeze({bind,plan,finish});
