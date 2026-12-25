'use strict';
// Private acquisition reader. ERLW p. 52, BMT p. 49, BGG p. 18, SCC p. 37,
// MTF p. 114 and TCE p. 81. Ephemeral inscriptions and approved familiar
// forms stay outside the permanent entitlement table.
const {isDeepStrictEqual:equal}=require('node:util');
const L=require('./dm-spell-lists.cjs'),A=require('./spell-access.cjs');
const R=require('./dm-spell-rights.cjs'),C=require('../game/spell-components.js');
const P=require('../game/spell-progression.js');
const mark='feat-erlw-aberrant-dragonmark',cards='feat-bmt-cartomancer',rune='feat-bgg-rune-shaper';
const mascot='feat-scc-strixhaven-mascot',gnome='feat-mtf-svirfneblin-magic',hand='feat-tce-telekinetic';
const initiate='feat-scc-strixhaven-initiate',mental=['int','wis','cha'];
const spells={cloud:'fog-cloud',death:'inflict-wounds',dragon:'chromatic-orb',enemy:'disguise-self',
  fire:'burning-hands',friend:'speak-with-animals',frost:'armor-of-agathys',hill:'goodberry',
  journey:'longstrider',king:'command',mountain:'entangle',stone:'sanctuary',storm:'thunderwave'};
const forms={lorehold:'spirit-statue',prismari:'art-elemental',quandrix:'fractal',
  silverquill:'inkling',witherbloom:'pest'};
const supports=k=>[mark,cards,rune,mascot,gnome,hand].includes(k);
const number=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const key=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{0,45}$/.test(x);
function check(x,why){if(!x)throw Error('Insignia: '+why)}
function exact(x,keys){
  check(x&&Object.getPrototypeOf(x)===Object.prototype&&equal(Object.keys(x).sort(),keys.slice().sort()),'fields');
}
function verified(x,actor,keys){
  exact(x,['actor','verified',...keys]);
  check(x.verified===true&&x.actor===actor,'acquisition');
}
function raised(p,r,f,stats){
  const x=f.increase;
  exact(x,['stat','before','after']);
  check(stats.includes(x.stat)&&number(x.before,1,19)&&x.after===x.before+1&&
    (f.since!==p.level||Math.floor((x.after-10)/2)===r.mods[x.stat]),'ability increase');
  return x.stat;
}
function spellcasting(p,at){
  return p.cls!=='warlock'&&p.ability&&P.progression(p.cls,at,p.subclass).ability===p.ability;
}
function selection(lib,r,provider,id){
  const s=lib.lookup(id),g=L.get(provider);
  check(typeof id==='string'&&s?.id===id&&L.hasSource(s,r.policy.books)&&!s.tags.includes('restricted')&&
    g.routes.some(t=>t.spells.includes(id)),'spell selection');
  return s;
}
function add(lib,p,r,provider,id,stat,mode,pool=null,extra={}){
  const {level:rank}=selection(lib,r,provider,id);
  check((rank===0)===(mode==='cantrip')&&!p.grants.some(g=>g.provider===provider&&g.id===id),'grant');
  // Neither of these two spells has an attack or saving throw. Their
  // granting feats assign no spellcasting ability. Leave all three null.
  if(stat===null)check(provider===cards||provider===mascot,'missing ability');
  else check([...mental,'con'].includes(stat)&&number(r.mods[stat],-5,10),'modifier');
  const attack=stat===null?null:p.proficiency+r.mods[stat],dc=stat===null?null:attack+8;
  p.grants.push({id,provider,stat,attack,dc,rank,mode,pool,...extra});
}
function once(lib,p,r,provider,id,stat,reset='long',extra={}){
  const pool=provider+'-'+id,rank=selection(lib,r,provider,id).level;
  check(!Object.hasOwn(p.pools,pool),'counter');
  p.pools[pool]={spell:id,rank,remaining:1,max:1,reset};
  add(lib,p,r,provider,id,stat,'use',pool,extra);
  if(provider!==rune)return;
  const g=p.grants.at(-1);
  for(const [key,v] of Object.entries(p.pools))
    if((key==='pact'||/^slot-[1-7]$/.test(key))&&v.spell===null&&number(v.rank,rank,7))
      p.grants.push({...g,rank:v.rank,mode:'slot',pool:key});
}
function study(p,r,f){
  const a=r.additionalFeats?.find(t=>t.group===initiate);
  const college=a?.option?.split('-')[0];
  check(a?.actor===p.actor&&a.verified===true&&a.since<=f.since&&Object.hasOwn(forms,college)&&
    p.grants.some(t=>t.provider===initiate&&t.mode==='use'&&t.id===a.first&&t.stat===a.ability),
    'earned college');
  return forms[college];
}
function bind(lib,base,r){
  if(!Object.hasOwn(r,'insignia'))return base;
  const {actor,level}=base,{books=[]}=r.policy;
  check(Array.isArray(r.insignia)&&r.insignia.length<=6&&r.edition===lib.edition&&base.edition===lib.edition&&
    r.revision===L.digest&&['hero','ally'].includes(actor)&&r.policy.actor===actor&&r.policy.cls===base.cls&&
    r.policy.level===level&&base.characterLevel===level&&number(level,1,20)&&Array.isArray(books)&&
    new Set(books).size===books.length,'host');
  if(!r.insignia.length)return base;
  const p=structuredClone(base);
  const used=new Set([...p.grants.map(g=>g.provider),...[...(r.feats??[]),...(r.origins??[]),
    ...(r.additionalFeats??[]),...(r.planarFeats??[]),...(r.features?.learned??[])].map(t=>t.group)]);
  for(const f of r.insignia){
    const k=f?.group;
    check(supports(k)&&!used.has(k),'duplicate or unknown feat');
    used.add(k);
    const g=L.get(k);
    check(g.kind==='feat'&&g.gate==='feat-and-prerequisites'&&books.includes(g.source)&&
      g.routes.every(t=>number(f.since,t.min,level)),'level or source');
    const fields=(...keys)=>verified(f,actor,['group','since',...keys]);
    if(k===mark){
      fields('increase','unmarked','cantrip','first');
      const stat=raised(p,r,f,['con']);
      check(f.unmarked===true&&r.policy.mark===undefined&&
        !p.grants.some(x=>x.provider.startsWith('race-erlw-')&&x.provider.includes('mark-')),'other mark');
      for(const [rank,id] of [f.cantrip,f.first].entries()){
        const row=selection(lib,r,k,id);
        check(row.level===rank&&row.classes.includes('sorcerer')&&g.routes[rank].spells.includes(id),'sorcerer list');
      }
      add(lib,p,r,k,f.cantrip,stat,'cantrip');
      once(lib,p,r,k,f.first,stat,'short');
    }else if(k===cards){
      fields();
      check(spellcasting(p,f.since),'Spellcasting feature');
      add(lib,p,r,k,'prestidigitation',null,'cantrip');
    }else if(k===hand){
      fields('increase','prior');
      const stat=raised(p,r,f,mental),a=f.prior;
      verified(a,actor,['level','provider']);
      const existing=p.grants.filter(t=>t.id==='mage-hand'&&t.mode==='cantrip');
      check(a.level===f.since&&(a.provider===null?existing.length===0:
        existing.some(t=>t.provider===a.provider&&t.provider!==hand)),'prior knowledge');
      add(lib,p,r,k,'mage-hand',stat,'cantrip',null,{handRange:a.provider===null?30:60});
    }else if(k===gnome){
      const later=r.origins?.find(x=>x.group==='race-mpmm-deep-gnome');
      fields(...(later?[]:['lineage']));
      check(r.policy.mark===undefined&&!r.ancestry,'other ancestry');
      if(later)check(later.actor===actor&&later.verified===true&&later.since===1,'Deep Gnome');
      else{
        verified(f.lineage,actor,['race','subrace','since']);
        check(f.lineage.since===1&&f.lineage.race==='Gnome'&&f.lineage.subrace==='Deep'&&
          !r.origins?.some(o=>o.group.startsWith('race-'))&&!p.grants.some(t=>t.provider.startsWith('race-')),
          'deep lineage');
      }
      add(lib,p,r,k,'nondetection','int','use',null,{selfOnly:true});
      for(const id of g.routes[1].spells)once(lib,p,r,k,id,'int');
    }else if(k===rune){
      const normal=spellcasting(p,f.since);
      fields('ability','runes',...(normal?[]:['carver']));
      if(!normal){
        verified(f.carver,actor,['since','background']);
        check(!r.background&&f.carver.background==='Rune Carver'&&f.carver.since===1,'carver');
      }
      check(mental.includes(f.ability)&&Array.isArray(f.runes)&&f.runes.length===Math.floor(p.proficiency/2)&&
        new Set(f.runes).size===f.runes.length&&f.runes.every(t=>key(t)&&Object.hasOwn(spells,t)),'rune choices');
      once(lib,p,r,k,'comprehend-languages',f.ability);
    }else{
      fields();
      study(p,r,f);
      // A permanent ritual grant would allow an unverified form.
    }
  }
  return p;
}
function funded(p,g){check(A.funding(p,g.id).some(t=>equal(t,g)),'unfunded grant')}
function components(p,g,spec){
  if(!supports(g.provider))return spec;
  funded(p,g);
  if(g.provider===hand){
    check(g.id==='mage-hand'&&g.mode==='cantrip'&&g.rank===0&&[30,60].includes(g.handRange),'hand');
    return {...spec,verbal:false,somatic:false};
  }
  if(g.provider===gnome&&g.id==='nondetection'){
    check(g.rank===3&&g.selfOnly===true&&g.mode==='use'&&g.pool===null&&g.stat==='int','self');
  }else if(g.provider===rune&&g.mode==='use'&&g.id!=='comprehend-languages'){
    check(g.rank===1&&g.pool===rune+'-'+g.id&&g.inscribed&&spells[g.inscribed.rune]===g.id&&
      p.pools[g.pool].spell===g.id&&p.pools[g.pool].remaining===1,'inscribed object');
  }else return spec;
  const out=structuredClone(spec);delete out.material;
  return out;
}
// Rebuild from the same acquisition and spent-use history as an ordinary
// request. Only the host may issue authority for possession or timing.
function temporary(lib,h,a,group){
  check(h&&a&&a.verified===true&&['hero','ally'].includes(a.actor)&&h.revision===a.revision&&
    !h.interrupt&&!h.pending&&Number.isSafeInteger(a.revision),'temporary authority');
  const k=a.actor,r=h.records[k],history=h.balances[k];
  check(history.actor===k&&history.serial===a.serial,'stale history');
  const p=require('./dm-spell-access.cjs').rebuild(lib,r);
  const f=r.insignia?.find(t=>t.group===group);
  check(p.actor===k&&f,'missing feat');
  return {r,p,f,history};
}
function inscribed(lib,h,a){
  const {r,p,f,history}=temporary(lib,h,a,rune);
  const last=history.receipts.findLast(t=>t.kind==='long'&&t.outcome==='complete');
  const x=a.inscription,i=a.item;
  verified(x,p.actor,['instance','rest','level','touched','nonmagical','rune']);
  check(last?.verified===true&&last.actor===p.actor&&last.edition===lib.edition&&last.id===x.rest&&
    number(x.level,f.since,p.level)&&f.runes.includes(x.rune)&&x.touched===true&&x.nonmagical===true&&
    key(x.instance)&&x.instance===i.instance&&i.verified===true&&i.holder===p.actor&&
    i.destroyed===false&&(i.worn===true||i.carried===true),'inscription or custody');
  const id=spells[x.rune],proof={rune:x.rune,rest:x.rest,instance:x.instance};
  once(lib,p,r,rune,id,f.ability,'long',{inscribed:proof});
  return R.restore(p,history);
}
// Call at the existing paid boundary only. The host owns the game state,
// inventory, roll outcomes and revision change in the same transaction.
function runeRecord(lib,h,a,grant,paid){
  const p=inscribed(lib,h,a);
  check(grant.provider===rune&&grant.inscribed,'rune projection');
  funded(p,grant);
  const expected=A.spend(p,grant);
  check(Object.keys(expected).every(k=>equal(expected[k],paid[k])),'changed payment');
  return R.record(h.balances[p.actor],expected,a.serial);
}
// SCC p. 37, PHB pp. 201 and 240. Preflight the grant for a single
// approved form. The companion owner must still complete the long cast,
// spend the quoted materials once and create the approved familiar.
function ritual(lib,h,a){
  const {r,p,f,history}=temporary(lib,h,a,mascot);
  const form=study(p,r,f),id='find-familiar',s=selection(lib,r,mascot,id);
  check(s.level===1&&s.tags.includes('ritual')&&s.costCp===1000&&s.consumes&&
    equal(s.casting,[[1,'hour']])&&a.form===form&&key(a.template)&&a.templateApproved===true&&
    a.noFamiliar===true&&a.unoccupied===true&&a.pathClear===true&&number(a.feet,0,10)&&
    a.timeApproved===true&&number(a.seconds,4200,Number.MAX_SAFE_INTEGER),'form or ritual');
  const inv=a.components;
  check(inv.items.some(t=>t.id===a.brazier&&t.owner===p.actor&&t.type==='brass-brazier'&&
    t.quantity>0)&&a.brazierReady===true,'brazier');
  add(lib,p,r,mascot,id,null,'ritual',null,{form,template:a.template});
  const caster={...R.restore(p,history),components:structuredClone(inv)};
  const quote=C.plan(caster,{verbal:true,somatic:true,
    material:{id:'incense-charcoal-herbs',minCopper:s.costCp,consume:true}});
  check(inv.items.some(t=>t.id===quote.itemId&&t.owner===p.actor),'material owner');
  return {actor:p.actor,revision:h.revision,serial:history.serial,grant:p.grants.at(-1),
    seconds:4200,quote,brazier:a.brazier};
}
module.exports=Object.freeze({bind,supports,components,inscribed,runeRecord,ritual});
