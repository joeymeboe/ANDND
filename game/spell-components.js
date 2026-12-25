// 2014 components for one cast. Host-only inputs: the resolved spell/grant,
// current speech, equipment, accessible owned items and legal focus types.
// https://www.dndbeyond.com/sources/dnd/basic-rules-2014/spellcasting
// https://www.dndbeyond.com/sources/dnd/sac/sage-advice-compendium
const SpellComponents=(()=>{
  'use strict';
  const check=(ok,why='Invalid component record.')=>{if(!ok)throw Error(why)};
  const id=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9_-]*$/.test(x);
  const amount=n=>Number.isSafeInteger(n)&&n>=0;
  const record=v=>v&&typeof v==='object'&&!Array.isArray(v);
  function fields(v,allowed){
    check(record(v)&&Object.keys(v).every(k=>allowed.includes(k)));
  }
  function flag(v,k){
    if(!Object.hasOwn(v,k))return false;
    check(typeof v[k]==='boolean');
    return v[k];
  }
  // Each alternative is a complete reviewed recipe of physical items.
  // No implicit quantities, substitutions or prices from spell prose.
  function alternatives(m){
    fields(m,['alternatives']);
    function list(rows,read){
      check(Array.isArray(rows)&&rows.length>0);
      return Object.freeze(Array.from(rows,read));
    }
    const keys=['id','quantity','minCopper','consume'];
    function requirement(r){
      fields(r,keys);
      check(keys.every(k=>Object.hasOwn(r,k))&&id(r.id)&&amount(r.quantity)&&r.quantity>0&&
        amount(r.minCopper)&&typeof r.consume==='boolean');
      return Object.freeze({id:r.id,quantity:r.quantity,minCopper:r.minCopper,consume:r.consume});
    }
    return Object.freeze({alternatives:list(m.alternatives,recipe=>list(recipe,requirement))});
  }
  function requirements(input){
    fields(input,['verbal','somatic','material']);
    const spec={verbal:flag(input,'verbal'),somatic:flag(input,'somatic')};
    if(Object.hasOwn(input,'material')){
      const m=input.material;
      if(record(m)&&Object.hasOwn(m,'alternatives'))
        return Object.freeze({...spec,material:alternatives(m)});
      fields(m,['id','minCopper','consume']);
      const minCopper=Object.hasOwn(m,'minCopper')?m.minCopper:0;
      check(Object.hasOwn(m,'id')&&id(m.id)&&amount(minCopper));
      spec.material=Object.freeze({id:m.id,minCopper,consume:flag(m,'consume')});
    }
    return Object.freeze(spec);
  }
  function inventory(caster){
    check(record(caster)&&['hero','ally'].includes(caster.actor)&&
      typeof caster.edition==='string'&&caster.edition.length&&record(caster.components));
    const c=caster.components;
    check(typeof c.canSpeak==='boolean'&&typeof c.armorProficient==='boolean'&&
      amount(c.freeHands)&&c.freeHands<=2&&Array.isArray(c.items)&&Array.isArray(c.focusTypes));
    const seen=new Set();
    let hands=c.freeHands;
    for(const type of c.focusTypes)check(id(type)&&type!=='components');
    for(const row of c.items){
      check(record(row)&&id(row.id)&&!seen.has(row.id)&&id(row.type)&&amount(row.quantity)&&
        (!Object.hasOwn(row,'owner')||row.owner===caster.actor)&&
        (!Object.hasOwn(row,'copper')||amount(row.copper)));
      seen.add(row.id);
      if(flag(row,'held')){
        check(row.quantity>0);
        hands++;
      }
    }
    check(hands<=2);
    return c;
  }
  const cheapest=(a,b)=>(a.copper??0)-(b.copper??0)||(a.id<b.id?-1:1);
  function bundle(caster,c,spec){
    const {actor,edition}=caster;
    const stock=c.items.filter(r=>Object.hasOwn(r,'owner')&&r.owner===actor&&Object.hasOwn(r,'copper')&&r.quantity&&
      (flag(r,'held')||c.freeHands)).sort(cheapest);
    for(const [alternative,recipe] of spec.material.alternatives.entries()){
      // Reserve the most restrictive units first. Reusable units also
      // occupy stock until the entire recipe has been satisfied.
      const used=new Map();
      const ordered=[...recipe].sort((a,b)=>b.minCopper-a.minCopper||b.consume-a.consume);
      const complete=ordered.every(need=>{
        let left=need.quantity;
        for(const row of stock){
          if(row.type!==need.id||row.copper<need.minCopper)continue;
          const line=used.get(row.id)??{itemId:row.id,type:row.type,quantityBefore:row.quantity,
            copper:row.copper,held:flag(row,'held'),reserved:0,spent:0};
          const take=Math.min(left,row.quantity-line.reserved);
          line.reserved+=take;
          if(need.consume)line.spent+=take;
          used.set(row.id,line);
          left-=take;
          if(!left)return true;
        }
        return false;
      });
      if(!complete)continue;
      const items=Object.freeze(Array.from(used.values(),Object.freeze));
      const reservedCopper=items.reduce((n,r)=>n+r.reserved*r.copper,0);
      const spentCopper=items.reduce((n,r)=>n+r.spent*r.copper,0);
      check(amount(reservedCopper)&&amount(spentCopper));
      return Object.freeze({actor,edition,spec,method:'bundle',alternative,freeHands:c.freeHands,
        items,reservedCopper,spentCopper,consume:items.some(r=>r.spent>0)});
    }
    throw Error('Missing or inaccessible material component.');
  }
  function plan(caster,input){
    const c=inventory(caster),spec=requirements(input);
    check(c.armorProficient,'Armor prevents casting.');
    check(!spec.verbal||c.canSpeak,'Cannot supply verbal components.');
    const m=spec.material;
    if(m?.alternatives)return bundle(caster,c,spec);
    let method='none',item=null;
    if(m){
      // A held focus can share the material gesture. A pouch needs access
      // with a free hand. Neither substitutes for priced or consumed items.
      if(!m.minCopper&&!m.consume){
        item=c.items.find(r=>r.held&&c.focusTypes.includes(r.type));
        if(item)method='focus';
        else if(c.freeHands){
          item=c.items.find(r=>r.type==='components'&&r.quantity>0);
          if(item)method='pouch';
        }
      }
      if(!item){
        // Price is per unit. A stack of cheap items is not one costly item.
        const candidates=c.items.filter(r=>r.quantity>0&&r.type===m.id&&
          (r.copper??0)>=m.minCopper&&(r.held||c.freeHands));
        candidates.sort(cheapest);
        item=candidates[0];
        check(item,'Missing or inaccessible material component.');
        method='item';
      }
    }else{
      // A focus alone cannot perform an S-only spell with both hands full.
      check(!spec.somatic||c.freeHands,'A free hand is required.');
    }
    return Object.freeze({actor:caster.actor,edition:caster.edition,spec,method,
      itemId:item?.id??null,quantityBefore:item?.quantity??0,consume:m?.consume??false});
  }
  function matches(a,b){
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    if(Array.isArray(a)&&a.length!==b.length)return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&matches(a[k],b[k]));
  }
  // Only accept a host quote. The enclosing cast owns the trusted spell
  // definition, operation ID and revision. Recheck all physical requirements
  // without debiting other pools or mutating the supplied profile.
  function pay(caster,quote){
    check(record(quote));
    const fresh=plan(caster,quote.spec);
    const debits=new Map();
    if(fresh.method==='bundle'){
      check(matches(fresh,quote),'Component plan changed.');
      for(const r of fresh.items)if(r.spent)debits.set(r.itemId,r.spent);
    }else{
      fields(quote,Object.keys(fresh));
      for(const k of Object.keys(fresh))if(k!=='spec')
        check(Object.hasOwn(quote,k)&&quote[k]===fresh[k],'Component plan changed.');
      if(fresh.consume)debits.set(fresh.itemId,1);
    }
    if(!fresh.consume)return caster;
    const c=caster.components;
    let freeHands=c.freeHands;
    const items=c.items.map(row=>{
      const spent=debits.get(row.id);
      if(!spent)return row;
      if(row.held&&row.quantity===spent){
        freeHands++;
        return {...row,held:false,quantity:0};
      }
      return {...row,quantity:row.quantity-spent};
    });
    return {...caster,components:{...c,items,freeHands}};
  }
  return Object.freeze({plan,pay});
})();
if(typeof module!=='undefined')module.exports=SpellComponents;
