'use strict';
// New reader, host-only. Base input comes from preparation, known replay or
// a validated sheet, never from a client. Re-enumerate origins on every turn.
const lists=require('./dm-spell-lists.cjs');
const Access=require('./spell-access.cjs');
const {isDeepStrictEqual:equal}=require('node:util');
const check=(x,reason)=>{if(!x)throw Error('Spell rights: '+reason)};
const token=x=>typeof x==='string'&&/^[a-z][a-z0-9-]{0,45}$/.test(x);
const seats=['hero','ally'];
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
function bind(lib,base,host){
  check(base.edition===lib.edition&&host.edition===lib.edition&&host.actor===base.actor&&seats.includes(base.actor),'owner');
  check(host.revision===lists.digest,'register');
  const p=structuredClone(base);
  const {mods,actor,items=[],feats=[],ancestry=null}=host;
  const enrolled=new Set();
  check(mods&&Array.isArray(feats)&&Array.isArray(items),'sources');
  function add(id,provider,stat,mode,rank,pool=null,extra={}){
    const row=lib.lookup(id);
    check(row?.id===id&&integer(rank,row.level,7)&&(!row.level)===(rank===0),'rank');
    check(!p.grants.some(r=>r.id===id&&r.provider===provider&&r.rank===rank&&r.mode===mode),'duplicate grant');
    let attack,dc;
    if(stat==='item'){attack=null;dc=null}
    else {
      check(['int','wis','cha','con'].includes(stat)&&integer(mods[stat],-5,10),'casting modifier');
      attack=p.proficiency+mods[stat];dc=attack+8;
    }
    p.grants.push({provider,stat,attack,dc,mode,pool,id,rank,...extra});
  }
  function counter(key,max,remaining,reset,spell,rank){
    check(!Object.hasOwn(p.pools,key)&&integer(remaining,0,max),'counter');
    p.pools[key]={max,remaining,reset,spell,rank};return key;
  }
  function daily(provider,id,stat,rank){
    const key=provider+'-'+id;
    add(id,provider,stat,'use',rank,counter(key,1,1,'long',id,rank));
  }
  function slots(provider,id,stat){
    for(const [key,v] of Object.entries(p.pools)){
      if(!v.spell&&v.rank>=lib.lookup(id).level)add(id,provider,stat,'slot',v.rank,key);
    }
  }
  if(ancestry){
    check(['race-phb-tiefling','race-phb-elf-drow'].includes(ancestry),'unreviewed ancestry');
    for(const t of lists.get(ancestry).routes)if(t.min<=p.characterLevel){
      for(const id of t.spells){
        const rank=t.castRank??lib.lookup(id).level;
        if(rank)daily(ancestry,id,t.ability,rank);
        else add(id,ancestry,t.ability,'cantrip',0);
      }
    }
  }
  for(const f of feats){
    const k=f.group;
    check(!enrolled.has(k),'duplicate feat');enrolled.add(k);
    check(['feat-tce-fey-touched','feat-tce-shadow-touched'].includes(k)&&['int','wis','cha'].includes(f.ability),'feat');
    const g=lists.get(k);
    const choice=g.routes.find(t=>t.count===1);
    check(choice.spells.includes(f.selected),'feat choice');
    check(lib.lookup(f.selected).source==='phb'||host.books?.includes(lib.lookup(f.selected).source),'book');
    for(const id of [g.routes.find(t=>!t.count).spells[0],f.selected]){
      daily(k,id,f.ability,lib.lookup(id).level);
      slots(k,id,f.ability);
    }
  }
  if(host.club!==undefined){
    const g=lists.get('andnd-pugilist-hand-of-dread');
    check(host.club==='hand-of-dread'&&p.cls==='pugilist'&&p.level>=3,'club');
    for(const id of g.routes[0].spells)add(id,g.id,g.ability,'cantrip',0);
  }
  for(const item of items){
    const {instance,holder,held,group,remaining}=item;
    check(token(instance)&&!enrolled.has('item-'+instance)&&seats.includes(holder),'item identity');
    enrolled.add('item-'+instance);
    if(holder!==actor||held!==true)continue;
    check(['dmg-item-281','dmg-item-282'].includes(group),'unreviewed item');
    const t=lists.get(group).routes[0],id=t.spells[0];
    const key=counter('item-'+instance,t.maxCharges,remaining,'never',id,t.rank);
    for(let rank=1;rank<=(t.perAdditionalRank?t.maxCharges:1);rank++){
      const cost=t.firstCharge+(rank-1)*(t.perAdditionalRank||0);
      add(id,key,'item','use',rank,key,{charges:cost,itemInstance:instance});
    }
  }
  return p;
}
// Resource history belongs to a single actor. The host supplies the next
// rebuilt profile and completed authorized recovery events. This does not
// authorize a rest, advance time or renew physical items.
function begin(p){
  check(seats.includes(p.actor),'owner');
  return {actor:p.actor,edition:p.edition,cls:p.cls,level:p.level,serial:0,used:{},receipts:[]};
}
function personal(pool){return !pool.startsWith('item-')}
function restore(p,h){
  check(p.actor===h.actor&&p.edition===h.edition&&p.cls===h.cls&&p.level>=h.level,'stale owner');
  const next=structuredClone(p);
  for(const [key,b] of Object.entries(next.pools)){
    if(!personal(key))continue;
    const v=h.used[key];
    if(!v)continue;
    check(v.reset===b.reset&&integer(v.n,0,Number.MAX_SAFE_INTEGER),'pool revision');
    // If a cap drops, retain all previously spent uses until a valid refresh.
    b.remaining=Math.max(0,Math.min(b.remaining,b.max-v.n));
  }
  return next;
}
function record(h,p,serial){
  check(h.actor===p.actor&&h.edition===p.edition&&p.level>=h.level&&p.cls===h.cls&&serial===h.serial,'stale snapshot');
  const n=structuredClone(h);
  for(const [k,v] of Object.entries(p.pools)){
    if(!personal(k))continue;
    check(integer(v.remaining,0,v.max),'balance');
    const prev=h.used[k];
    check(!prev||prev.reset===v.reset&&v.remaining<=Math.max(0,v.max-prev.n),'unearned refresh');
    n.used[k]={reset:v.reset,n:Math.max(prev?.n||0,v.max-v.remaining)};
  }
  n.level=p.level;n.serial++;
  return n;
}
function recover(h,e){
  check(e.actor===h.actor&&e.edition===h.edition&&token(e.id)&&['short','long'].includes(e.kind)&&
    ['complete','cancel'].includes(e.outcome),'recovery receipt');
  const old=h.receipts.find(r=>r.id===e.id);
  if(old){check(equal(old,e),'changed receipt');return structuredClone(h)}
  check(e.serial===h.serial,'stale recovery');
  const n=structuredClone(h);
  if(e.outcome==='complete')for(const v of Object.values(n.used)){
    if(v.reset===e.kind||v.reset==='short'&&e.kind==='long')v.n=0;
  }
  n.serial++;n.receipts.push(structuredClone(e));return n;
}
// Join a paid profile back to host inventory in the same transaction.
// If a final charge needs a destruction roll, leave that choice with the
// host and do not silently replace the item or approve another use.
function settleItem(items,before,after,q){
  const grant=Access.funding(before,q.id).find(r=>r.provider===q.provider&&r.mode===q.mode&&r.rank===q.rank);
  check(grant?.itemInstance&&q.actor===before.actor&&after.actor===before.actor&&after.edition===before.edition,'item grant');
  const match=items.filter(x=>x.instance===grant.itemInstance);
  check(match.length===1,'item receipt');
  const item=match[0],key=grant.pool,next=after.pools[key];
  check(item.held===true&&item.holder===q.actor&&before.pools[key].remaining===item.remaining&&
    lists.get(item.group).routes[0].spells.includes(q.id)&&next.remaining===item.remaining-grant.charges,'changed item');
  return {items:items.map(x=>x===item?{...item,remaining:next.remaining}:structuredClone(x)),
    finalCharge:next.remaining===0?item.instance:null};
}
module.exports=Object.freeze({bind,begin,restore,record,recover,settleItem});
