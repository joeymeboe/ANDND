'use strict';
// Host-only, opt-in groups and point selections. The host supplies already
// witnessed choices, never client-provided victim lists or private effects.
const {bind,describe}=require('../bind.cjs');
const {admit}=require('../admission.cjs');
const {funding}=require('../../spell-access.cjs');
const {authorize}=require('../../spell-decision.cjs');
const {scene,sceneCapabilities}=require('./world-scene.cjs');
const World=require('../../spell-world/targets.cjs');
const Support=require('../../spell-support.cjs');
const Saves=require('../../spell-engine/saves.cjs');
const Attacks=require('../../spell-engine/attacks.cjs');
const list=s=>Object.freeze(s.trim().split(/\s+/));
const areaIds=list(`
  erupting-earth fireball lightning-bolt gravity-sinkhole ice-storm vitriolic-sphere
  cone-of-cold flame-strike synaptic-static circle-of-death`);
const groupIds=list(`
  bless aid hold-person scorching-ray beacon-of-hope intellect-fortress
  motivational-speech water-breathing water-walk fly mass-healing-word
  charm-monster compulsion hold-monster mass-cure-wounds chain-lightning`);
const ids=Object.freeze([...areaIds,...groupIds]);
const terrain=new Set(['erupting-earth','ice-storm']);
const consent=new Set(['intellect-fortress','water-breathing','water-walk','fly']);
const fields=list('reviewed actor stamp revision id rank label targets point boost');
const integer=Number.isSafeInteger;
const check=ok=>{if(!ok)throw Error('Unavailable measured spell choice.')};

// The ordinary scene adapter has no floor classifier. Do not infer ground
// from a walkable tile. Bind the same pinned survey again at the paid edge.
function withGround(handlers,groundFor){
  return Object.freeze(handlers.map(h=>{
    if(!terrain.has(h.id))return h;
    check(typeof h.bind==='function');
    return Object.freeze({...h,bind(frame,actor,...args){
      check(typeof groundFor==='function');
      function isGround(p){
        const value=groundFor(frame.id,frame.revision,actor,{q:p.q,r:p.r,z:p.z??0});
        check(typeof value==='boolean'&&(!frame.isGround||frame.isGround(p)===value));
        return value;
      }
      return h.bind({...frame,isGround},actor,...args);
    }});
  }));
}
function select(c,s,actor,id,rank,g,frame){
  check(c?.reviewed===true&&c.actor===actor&&c.stamp===s.sceneStamp&&c.revision===s.revision&&
    c.id===id&&c.rank===rank&&Object.keys(c).every(k=>fields.includes(k))&&
    typeof c.label==='string'&&c.label.trim()&&!/[\x00-\x1f\x7f]/.test(c.label)&&Array.isArray(c.targets));
  const area=areaIds.includes(id),at=area||id==='mass-cure-wounds';
  const boosted=id==='flame-strike'&&rank>5;
  check(at===Object.hasOwn(c,'point')&&boosted===Object.hasOwn(c,'boost')&&
    (!boosted||['fire','radiant'].includes(c.boost)));
  const out={targets:[...c.targets],target:c.label.trim()};
  if(at){
    const p=c.point;
    check(p&&Object.keys(p).every(k=>['q','r','z'].includes(k))&&integer(p.q)&&integer(p.r)&&
      (!Object.hasOwn(p,'z')||integer(p.z))&&frame.knownPoint(actor,p));
    out.point={q:p.q,r:p.r,z:p.z??0};
  }
  if(boosted)out.boost=c.boost;
  if(area){
    check(!out.targets.length);
    if(id==='gravity-sinkhole')require('../../spell-world/arrivals.cjs').ready(s,id);
    if(id==='lightning-bolt')check(g.includeBoltOrigin===undefined||g.includeBoltOrigin===false);
    if(id==='ice-storm'||id==='vitriolic-sphere')check(integer(s.turnNo)&&s.turnNo>=0);
    return out;
  }
  // Preserve the supplied order. Never truncate an invalid group to a
  // smaller spell, or convert one victim to several by repetition.
  const unique=new Set(out.targets),seen=g.observers[actor];
  check(unique.size>=2&&(id==='scorching-ray'||unique.size===out.targets.length));
  for(const k of unique){
    check(typeof k==='string'&&Object.hasOwn(s.units,k)&&seen.ids.includes(k)&&frame.known(actor,k));
    const u=s.units[k];
    check(u.place===g.id&&!u.hidden&&!u.dead&&!u.destroyed&&u.kind!=='object');
    if(consent.has(id)&&k!==actor){
      check(u.willing===true);
      if(s.roomHost||s.fieldHost||seen.willing!==undefined)
        check(Array.isArray(seen.willing)&&seen.willing.includes(k));
    }
  }
  return out;
}
function inspect(library,s,actor,row,rank,adapter,h,frame,choice,source){
  const {target:label,...selection}=choice;
  const q={schema:1,actor,revision:s.revision,id:row.id,rank,trigger:null,
    provider:source.provider,mode:source.mode,...selection};
  const {grant,debit}=authorize(s,q,library);
  if(adapter==='direct'){
    // These direct binders read the verified grant and debit, never spend
    // them. The actual quote independently verifies hands and materials.
    h.spec(row,grant);
    h.bind(s,q,frame,undefined,grant,debit);
    return;
  }
  const effect=adapter==='support'?Support.spec(row,grant):
    h.spec({rank,characterLevel:s.casters[actor].characterLevel,boost:q.boost});
  const binding=(h?.bind??World.bind)(frame,actor,effect.target,q.targets,q.point);
  if(effect.save)Saves.validate(s,q,effect,binding.result);
  else if(effect.hit)Attacks.validate(s,q,binding.result);
  else if(adapter==='support'||row.id==='mass-cure-wounds')
    Support.validate(s,q,row.id==='mass-cure-wounds'?{selected:true}:effect);
}
function measured(library,selection,choicesFor,groundFor){
  check(Array.isArray(selection)&&selection.every(id=>ids.includes(id))&&typeof choicesFor==='function');
  const handlers=new Map(withGround(bind(library,selection),groundFor).map(h=>[h.id,h]));
  return selection.map(id=>{
    const row=library.lookup(id),{adapter,decision}=describe(row),h=handlers.get(id);
    check(!decision&&['direct','standard','support'].includes(adapter));
    return {id,offers(s,actor,rank,g){
      if(terrain.has(id)&&typeof groundFor!=='function')return [];
      if(!['board','field','room'].includes(s.context)||s.context!==g.mode||
        !integer(rank)||rank<row.level||rank>7||!s.casters?.[actor]||s.units[actor]?.dead||
        id==='motivational-speech'&&s.context!=='field')return [];
      const sources=funding(s.casters[actor],id).filter(r=>r.rank===rank&&(r.mode!=='ritual'||s.context==='field'));
      if(!sources.length||!sceneCapabilities(s,g,{actor,id,stamp:s.sceneStamp,revision:s.revision,needs:['clock']}).ready)return [];
      const choices=choicesFor(s,actor,id,rank,g);
      if(!Array.isArray(choices)||!choices.length)return [];
      const frame=scene(s,actor,g),result=[],keys=new Set(),labels=new Set();
      for(const c of choices){
        let plan;
        try{plan=select(c,s,actor,id,rank,g,frame)}catch{continue}
        const valid=sources.some(source=>{
          try{inspect(library,s,actor,row,rank,adapter,h,frame,plan,source);return true}
          catch{return false}
        });
        if(!valid)continue;
        const key=JSON.stringify([plan.targets,plan.point,plan.boost]);
        // Ambiguous public labels cannot identify different choices.
        if(keys.has(key))continue;
        const display=JSON.stringify([plan.target,plan.boost]);
        if(labels.has(display))return [];
        labels.add(display);keys.add(key);result.push(plan);
      }
      return result;
    }};
  });
}
// admission has one owner per ID. Single-recipient and group modes are
// disjoint. A host should retain only its own reviewed subset of each.
function combine(...sets){
  const all=new Map();
  for(const p of sets.flat()){
    check(typeof p.offers==='function');
    if(!all.has(p.id))all.set(p.id,[]);
    all.get(p.id).push(p);
  }
  return [...all].map(([id,policies])=>({id,offers(...args){
    const rows=policies.flatMap(p=>p.offers(...args));
    return new Set(rows.map(r=>JSON.stringify([r.target,r.boost]))).size===rows.length?rows:[];
  }}));
}
function join(library,geometryFor,selection,choicesFor,groundFor){
  const {plans,handlers}=admit(library,geometryFor,measured(library,selection,choicesFor,groundFor));
  return {plans,handlers:withGround(handlers,groundFor)};
}
module.exports=Object.freeze({ids,areaIds,groupIds,measured,combine,withGround,join});
