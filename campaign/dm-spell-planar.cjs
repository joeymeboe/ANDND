'use strict';
// 2014 SATO pp. 10, 12 and DSotDQ pp. 31–32. A book and a character
// level never establish the setting, a feat, its prerequisite or a choice.
const {isDeepStrictEqual:equal}=require('node:util');
const L=require('./dm-spell-lists.cjs'),A=require('./spell-access.cjs');
const scion='feat-sato-scion-of-the-outer-planes',envoy='feat-sato-outlands-envoy';
const initiate='feat-dsotdq-initiate-of-high-sorcery',divine='feat-dsotdq-divinely-favored';
const robes={
  'feat-dsotdq-adept-of-the-black-robes':['nuitari','enchantment','necromancy'],
  'feat-dsotdq-adept-of-the-red-robes':['lunitari','illusion','transmutation'],
  'feat-dsotdq-adept-of-the-white-robes':['solinari','abjuration','divination']
};
const settings={sato:'Planescape',dsotdq:'Dragonlance'};
const alignments={LG:'good',NG:'good',CG:'good',LN:'neutral',N:'neutral',CN:'neutral',
  LE:'evil',NE:'evil',CE:'evil'};
const number=(x,l,h)=>Number.isSafeInteger(x)&&x>=l&&x<=h;
const mental=['int','wis','cha'];
const supports=k=>typeof k==='string'&&([scion,envoy,initiate,divine].includes(k)||Object.hasOwn(robes,k));
function check(v,why){if(!v)throw Error('Setting feat: '+why)}
function exact(x,keys){
  check(x&&Object.getPrototypeOf(x)===Object.prototype&&equal(Object.keys(x).sort(),keys.slice().sort()),'fields');
}
function proof(x,actor,keys){
  exact(x,['actor','verified',...keys]);
  check(x.actor===actor&&x.verified===true,'receipt');
}
function selections(p,r,f,prior){
  const {actor}=p,base=['group','since'],id=f.group;
  if(id===scion){
    proof(f,actor,[...base,'ability','option']);
    return {option:f.option,stat:f.ability};
  }
  if(id===envoy){
    proof(f,actor,[...base,'increase']);
    const from=prior.get(scion),x=f.increase;
    check(from?.option==='the-outlands'&&f.since>=4,'Outlands Scion required');
    exact(x,['stat','before','after']);
    check([...mental,'str','dex','con'].includes(x.stat)&&number(x.before,1,19)&&
      x.after===x.before+1,'score receipt');
    if(f.since===p.level&&Object.hasOwn(r.mods,x.stat))
      check(Math.floor((x.after-10)/2)===r.mods[x.stat],'score modifier');
    return {stat:from.ability};
  }
  if(id===initiate){
    const byClass=['sorcerer','wizard'].includes(p.cls);
    proof(f,actor,[...base,'ability','option','cantrip','firsts',...(byClass?[]:['mage'])]);
    if(!byClass){
      proof(f.mage,actor,['since','background']);
      check(!r.background&&f.mage.since===1&&f.mage.background==='Mage of High Sorcery','background');
    }
    check(Array.isArray(f.firsts)&&f.firsts.length===2&&new Set(f.firsts).size===2,'two spells');
    return {option:f.option,stat:f.ability};
  }
  if(id===divine){
    proof(f,actor,[...base,'ability','alignment','cantrip','first']);
    const a=f.alignment;
    proof(a,actor,['level','value']);
    check(f.since>=4&&a.level===f.since&&typeof a.value==='string'&&Object.hasOwn(alignments,a.value),
      'alignment at acquisition');
    return {option:alignments[a.value],stat:f.ability};
  }
  proof(f,actor,[...base,'second']);
  const from=prior.get(initiate);
  check(f.since>=4&&from?.option===robes[id][0],'matching moon required');
  return {stat:from.ability};
}
function bind(lib,base,r){
  if(!Object.hasOwn(r,'planarFeats'))return base;
  const feats=r.planarFeats,{actor,level}=base,{books=[]}=r.policy;
  check(Array.isArray(feats)&&feats.length<=7&&r.edition===lib.edition&&base.edition===lib.edition&&
    r.revision===L.digest&&['hero','ally'].includes(actor)&&r.policy.actor===actor&&r.policy.cls===base.cls&&
    r.policy.level===level&&base.characterLevel===level&&number(level,1,20)&&Array.isArray(books)&&
    new Set(books).size===books.length,'host profile');
  if(!feats.length)return base;
  const authority=r.planarCampaign;
  proof(authority,actor,['setting','sourceAllowed']);
  check(authority.sourceAllowed===true,'setting permission');
  const p=structuredClone(base),prior=new Map(),used=new Set([...p.grants.map(t=>t.provider),
    ...[...(r.feats??[]),...(r.origins??[]),...(r.additionalFeats??[]),
      ...(r.features?.learned??[])].map(t=>t.group)]);
  let since=1;
  for(const f of feats){
    const provider=f?.group;
    check(supports(provider)&&!used.has(provider)&&number(f.since,since,level),'duplicate or out of order');
    const g=L.get(provider);
    check(g.kind==='feat'&&g.gate==='feat-and-prerequisites'&&books.includes(g.source)&&
      settings[g.source]===authority.setting,'book or setting');
    const {option,stat}=selections(p,r,f,prior);
    check(mental.includes(stat)&&number(r.mods[stat],-5,10),'casting ability');
    const routes=g.routes.filter(t=>t.option===option);
    check(routes.length===(provider===divine?3:provider===initiate?2:1)&&
      routes.every(t=>t.set===routes[0].set),'option');
    const attack=p.proficiency+r.mods[stat];
    for(const t of routes){
      check(t.min<=f.since&&(provider===envoy||t.ability.choose.includes(stat)),'route');
      const zero=t.access==='known';
      check(zero||(t.access==='special-use'&&equal(t.usage,['daily','1e'])),'usage');
      const picks=!t.count?t.spells:zero?[f.cantrip]:provider===initiate?f.firsts:
        [provider===divine?f.first:f.second];
      check(!t.count||t.count===picks.length,'count');
      for(const id of picks){
        check(typeof id==='string'&&t.spells.includes(id),'selection');
        const spell=lib.lookup(id);
        check(spell?.id===id&&!spell.tags.includes('restricted')&&L.hasSource(spell,books)&&
          (zero?spell.level===0:number(spell.level,1,3)),'spell source');
        if(t.filter?.includes('|class=')){
          const [levelText,classId]=t.filter.split('|class=');
          check(levelText==='level='+spell.level&&spell.classes.includes(classId),'class list');
        }
        if(Object.hasOwn(robes,provider))
          check(spell.level===2&&robes[provider].slice(1).includes(spell.school),'school');
        function add(mode,pool=null,rank=spell.level){
          check(!p.grants.some(t=>t.id===id&&t.provider===provider&&t.mode===mode&&t.rank===rank),
            'duplicate route');
          p.grants.push({id,provider,mode,stat,attack,dc:attack+8,pool,rank});
        }
        if(zero){add('cantrip');continue}
        const key=provider+'-'+id;
        check(!Object.hasOwn(p.pools,key),'duplicate counter');
        p.pools[key]={rank:spell.level,max:1,remaining:1,spell:id,reset:'long'};
        add('use',key);
        for(const [k,b] of Object.entries(p.pools)){
          if((k==='pact'||/^slot-[1-7]$/.test(k))&&b.spell===null&&number(b.rank,spell.level,7))
            add('slot',k,b.rank);
        }
      }
    }
    prior.set(provider,f);used.add(provider);since=f.since;
  }
  return p;
}
function funded(p,g){
  check(A.funding(p,g.id).some(t=>equal(t,g)),'unfunded grant');
}
function components(p,g,spec){
  if(!supports(g.provider))return spec;
  funded(p,g);
  if(g.provider===scion){
    check(g.mode==='cantrip'&&g.rank===0&&g.pool===null&&
      L.get(scion).routes.some(t=>t.spells.includes(g.id)),'scion cantrip');
  }else if(g.provider===envoy&&g.id==='tongues'&&g.mode==='use'){
    const b=p.pools[g.pool];
    check(g.rank===3&&g.pool===envoy+'-tongues'&&b?.spell===g.id&&b.rank===3&&
      b.reset==='long'&&b.max===1&&b.remaining===1,'envoy use');
  }else return spec;
  const out=structuredClone(spec);delete out.material;
  return out;
}
// Pass the result to the component reader for this cast only. Never add
// focus types to the persistent profile or accept an unowned symbol.
function focus(p,g){
  if(!p.grants.some(t=>t.provider===divine&&t.mode==='cantrip'&&t.stat===g.stat))return p;
  funded(p,g);
  const c=p.components;
  const owned=c.items.filter(t=>['emblem','amulet','reliquary'].includes(t.type)&&t.held===true&&
    t.owner===p.actor&&number(t.quantity,1,Number.MAX_SAFE_INTEGER)&&
    c.items.every(u=>u.type!==t.type||!u.held||u.owner===p.actor));
  if(!owned.length)return p;
  return {...p,components:{...c,focusTypes:[...new Set([...c.focusTypes,...owned.map(t=>t.type)])]}};
}
module.exports=Object.freeze({bind,supports,components,focus});
