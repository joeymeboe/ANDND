'use strict';
// Background options expand an eligible class list. No automatic grants.
// Supply one verified origin for one actor and one approved campaign.
const L=require('./dm-spell-lists.cjs'),P=require('../game/spell-progression.js');
const check=(v,t)=>{if(!v)throw Error('Background list: '+t)};
function eligible(lib,host,origin){
  const g=L.get(origin.group);
  check(g.kind==='background'&&['scc','ggr'].includes(g.source)&&
    g.gate==='background-and-casting-feature','catalog');
  check(origin.actor===host.actor&&origin.edition===lib.edition&&origin.revision===L.digest&&
    origin.sourceAllowed===true&&origin.earned===true&&host.books?.includes(g.source),'permission');
  check(['artificer','bard','cleric','druid','paladin','ranger','sorcerer','wizard','warlock'].includes(host.cls),
    'class');
  const p=P.progression(host.cls,host.level);
  const out=new Set();
  if(!p.ability||p.maxLearnedRank===0)return [];
  for(const t of g.routes){
    check(t.access==='expanded-choice'&&t.gate==='corresponding-caster-rank','feature');
    if(t.min>host.level||t.rank>p.maxLearnedRank)continue;
    for(const id of t.spells){
      const row=lib.lookup(id);
      check(row?.level===t.rank,'rank');
      if(L.hasSource(row,host.books))out.add(id);
    }
  }
  return [...out].sort();
}
function view(lib,host,origin){
  const base=L.view(lib,host);
  const options=new Set(eligible(lib,host,origin));
  const entries=base.entries.map(row=>options.has(row.id)?
    Object.freeze({...row,classes:[host.cls],tags:row.tags.filter(t=>t!=='restricted')}):row);
  const rows=new Map(entries.map(r=>[r.id,r]));
  return Object.freeze({...base,entries:Object.freeze(entries),lookup:id=>rows.get(id)});
}
// Keep the ordinary checker in charge of every other Wizard choice. Only
// exact additional IDs eligible at that level may bypass its class filter.
// Spellbook sizes, rank checks and costs remain in spell-preparation.
function wizardCheck(lib,host,origin,state){
  check(host.cls==='wizard'&&host.actor===state.actor.actor&&host.level===state.actor.level&&
    state.actor.cls===host.cls&&state.edition===lib.edition,'book owner');
  const added=n=>new Set(eligible(lib,{...host,level:n},origin));
  const ordinary=state.learned.map((ids,i)=>{
    const a=added(i+1);return ids.filter(id=>!a.has(id));
  });
  const copies=state.copied.filter(row=>!added(row.level).has(lib.resolve(row.source.ref).id));
  L.wizardCheck(lib,host,ordinary,copies);
  return require('./spell-preparation.cjs').input(view(lib,host,origin),state);
}
module.exports=Object.freeze({eligible,view,wizardCheck});
