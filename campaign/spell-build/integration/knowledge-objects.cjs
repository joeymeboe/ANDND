'use strict';
// The table holds only what this observer is entitled to learn. Touch,
// physical identity, inscription and reader are independent permissions.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,choice,valid,stamp,subject}=require('../../spell-rulings/host.cjs');
const {reviewed}=require('../../spell-rulings/influence.cjs');
const {effect}=require('../../spell-rulings/routes.cjs');
const K=require('../../spell-rulings/knowledge.cjs');
const {bind}=require('../../spell-world/targets.cjs');
const {same}=require('../../spell-world/surfaces.cjs');
const {distance}=require('../../spell-world/geometry.cjs');
const C=require('../../spell-engine/conditions.cjs');
const {save}=require('../../spell-levels/5/circle-of-power.cjs');
const {permits}=require('../../spell-levels/3/nondetection.cjs');
const {object}=require('../../spell-levels/2/arcane-lock.cjs');
const int=Number.isSafeInteger;
const light='light',script='illusory-script';
function identify(s,k,t,a,item){
  const v=subject(s,t),proof=a.findings;
  check(permits(s,{method:'divination-target',kind:item?'object':'creature',subject:t,
    permitted:true,reviewed:true,stamp:s.sceneStamp,revision:s.revision}));
  check(a.continuous===true&&proof?.actor===k&&proof.subject===t&&proof.permitted===true&&
    proof.complete===true&&Array.isArray(proof.spells)&&proof.spells.every(valid));
  // This narrow reader only identifies spells represented by active links.
  // Reject an incomplete report rather than inferring an undetectable curse.
  const ids=[...new Set(s.effects.filter(r=>r.target===t&&C.inTime(s,r)&&r.spell&&
    (!item||!r.object||r.object===v.instance)).map(r=>r.spell))].sort();
  check(equal(ids,[...proof.spells].sort()));
  const lines=[ids.length?'Active spells · '+ids.join(', '):'No active spells.'];
  if(item){
    check(typeof proof.magical==='boolean'&&(proof.createdBy===null||valid(proof.createdBy)));
    if(v.magical!==undefined)check(v.magical===proof.magical);
    if(v.createdBy!==undefined)check(v.createdBy===proof.createdBy);
    if(proof.magical){
      check(Array.isArray(proof.properties)&&proof.properties.length&&typeof proof.attunement==='boolean'&&
        (proof.charges===null||int(proof.charges)&&proof.charges>=0));
      if(v.charges!==undefined)check(v.charges===proof.charges);
      lines.push(...proof.properties.map(K.text),K.text(proof.use),
        proof.attunement?'Requires attunement.':'No attunement required.',
        proof.charges===null?'No charges.':'Charges · '+proof.charges);
    }else lines.push('Nonmagical object.');
    if(proof.createdBy)lines.push('Created by '+proof.createdBy+'.');
  }
  return lines.map(K.text);
}
function inspect(d,{s,q,a,scene,stats}){
  const k=q.actor,t=q.targets[0],u=subject(s,t),item=u.kind==='object';
  const frame=bind(scene,k,{kind:d.id==='identify'?'either':'object',range:5,sight:false},q.targets);
  check(q.targets.length===1&&a.target===t&&a.touch===true&&same(u.position,frame.positions[1])&&!u.dead);
  const data=item?object(s,q,a,frame):{target:t,positions:frame.positions};
  if(d.id==='identify')return {...data,lines:identify(s,k,t,a,item)};
  check(item);
  if(d.id===light){
    check(Array.isArray(u.dimensionsFeet)&&u.dimensionsFeet.length===3&&
      u.dimensionsFeet.every(x=>Number.isFinite(x)&&x>0&&x<=10)&&typeof u.opaqueCover==='boolean'&&
      stamp(a.color)&&Object.hasOwn(u,'heldBy')&&Object.hasOwn(u,'wornBy'));
    const holders=[...new Set([u.heldBy,u.wornBy].filter(h=>h!==null))];
    check(holders.length<=1&&a.holder===(holders[0]??null)&&typeof a.hostile==='boolean'&&
      !s.effects.some(r=>r.spell===light&&r.target===t&&r.caster!==k&&C.inTime(s,r)));
    let dex=null;
    if(a.holder){
      const holder=subject(s,a.holder);
      check(K.present(s,a.holder)&&holder.place===a.place&&holder.kind!=='object'&&!holder.dead&&
        same(holder.position,u.position)&&(!holder.hostileTo?.includes(k)||a.hostile));
      if(a.hostile){
        dex=holder.saves?.dex;
        check(k!==a.holder&&int(dex));
      }
    }else check(!a.hostile);
    return {...data,dc:stats.dc,color:a.color,holder:a.holder,dex,covered:u.opaqueCover};
  }
  check(d.id===script&&a.continuous===true&&a.writingApproved===true&&u.writable===true&&
    !s.effects.some(r=>r.spell===script&&r.target===t&&C.inTime(s,r))&&
    Array.isArray(a.readers)&&new Set(a.readers).size===a.readers.length&&
    a.readers.every(id=>K.present(s,id)&&subject(s,id).kind!=='object'&&
      (scene.known(k,id)===true||s.units[k].familiar?.includes(id))));
  const words=K.text(a.original);
  if(a.decoy!==null)check(stamp(a.decoy.language)&&s.units[k].languages?.includes(a.decoy.language)&&
    stamp(a.decoy.hand)&&K.text(a.decoy.words)!==words);
  return {...data,words,readers:a.readers,decoy:a.decoy===null?null:{
    words:a.decoy.words,language:a.decoy.language,hand:a.decoy.hand}};
}
function apply(d,s,c,p,die,scene){
  const t=p.target;
  if(d.id==='identify'){
    // Use the existing actor-only identification receipt, never a generic
    // list of objects or their private property records.
    const proof={actor:c.actor,revision:s.revision,stamp:s.sceneStamp};
    const facts=p.lines.map(publicFinding=>({actor:c.actor,kind:'identified',subject:t,
      permitted:true,feet:distance(...p.positions),place:scene.id,completed:true,contact:true,publicFinding}));
    const lines=K.perceive(s,c.actor,{...proof,facts},{...proof,kind:'identify',subject:t});
    check(lines.length&&p.lines.every(x=>lines.includes(x)));
    for(const line of lines)K.remember(s,c.actor,line);
    return [];
  }
  if(d.id===script){
    effect(s,c,t,d.seconds,{object:p.object,words:p.words,readers:p.readers,decoy:p.decoy});
    return [];
  }
  s.effects=s.effects.filter(r=>r.spell!==light||r.caster!==c.actor);
  const events=[];
  if(p.dex!==null){
    const result=save(s,scene,p.holder,{key:'dex',dc:p.dc,magical:true,cover:0,half:false,causes:[]},die);
    events.push({id:p.holder,save:result.save});
    if(result.save.passes)return events;
  }
  effect(s,c,t,d.seconds,{object:p.object,color:p.color});
  return events;
}
function active(s,k,id){
  const u=subject(s,k);
  if(u.kind!=='object'||u.destroyed||!K.present(s,k))return null;
  return s.effects.find(r=>r.spell===id&&r.target===k&&r.object===u.instance&&!r.suppressed&&C.inTime(s,r));
}
function glow(s,k){
  const r=active(s,k,light);
  if(!r)return null;
  const u=subject(s,k);
  if(u.opaqueCover!==false)return null;
  return {center:{...u.position},place:u.place,bright:20,dim:20,color:r.color};
}
function dismiss(s,e){
  reviewed(s,e);
  const r=active(s,e.target,light);
  check(r&&r.caster===e.actor&&r.instance===e.instance&&s.turn.active===e.actor&&
    int(s.turn.actions)&&s.turn.actions>0&&C.traits(s,e.actor).canAct&&!s.focusSave);
  const out=structuredClone(s);
  out.turn.actions--;
  out.effects.splice(s.effects.indexOf(r),1);
  out.revision++;
  return require('../../spell-engine/links.cjs').reconcile(s,out);
}
function read(s,e,scene){
  reviewed(s,e);
  const r=active(s,e.target,script),v=subject(s,e.target),u=subject(s,e.actor);
  check(r&&r.instance===e.instance&&r.caster===e.caster&&r.object===e.object&&e.permitted===true&&
    e.audience===e.actor&&e.visible===true&&K.present(s,e.actor)&&!K.localSenses(s,e.actor).blinded&&
    scene.id===v.place&&u.place===v.place&&scene.revision===s.revision&&scene.known(e.actor,e.target)&&
    !v.hidden&&scene.ray(u.position,v.position,e.target)?.visible&&C.traits(s,e.actor).canRead!==false);
  const trueSight=K.live(s,e.actor,'true-seeing')&&distance(u.position,v.position)<=120||
    e.truesightReviewed===true&&Number.isFinite(u.truesight)&&u.truesight>=distance(u.position,v.position);
  const original=trueSight||r.caster===e.actor||r.readers.includes(e.actor);
  const out=structuredClone(s);
  if(original)K.remember(out,e.actor,r.words);
  else if(r.decoy&&u.reads?.includes(r.decoy.language))K.remember(out,e.actor,r.decoy.words);
  else K.remember(out,e.actor,'The writing is unintelligible.');
  out.revision++;
  return out;
}
function hooks({id}){
  if(id===light)return {light:glow,dismiss};
  if(id===script)return {read};
  return {};
}
module.exports=Object.freeze({inspect,apply,hooks});
