// Host-only facts. A public view contains remembered words, never fact keys,
// recipients, hidden alternatives, resistance rolls, or an unfiltered catalog.
'use strict';
const {inTime,traits}=require('../spell-engine/conditions.cjs');
const {detect}=require('../spell-support.cjs');
function check(ok){if(!ok)throw Error('Unavailable observation.')}
function has(obj,key){return !!obj&&typeof key==='string'&&Object.hasOwn(obj,key)}
// An absent body retains its ID and its memories. A foreign exile has a
// real position in another place. Legacy fixtures may omit place entirely.
function absent(s,k){
  return typeof k==='string'&&(!!s.shunted?.[k]||!!s.banishmentTransit?.[k]?.native||
    s.units[k]?.place===null||!!s.calls?.some(g=>g.spell==='flock-of-familiars'&&g.stored?.length)&&
      require('../spell-levels/2/flock-of-familiars.cjs').reserved(s,k));
}
function present(s,k){
  return has(s.units,k)&&!!s.units[k]&&!absent(s,k);
}
function localSenses(s,actor){
  check(present(s,actor));
  const state=s.effects?s:{...s,effects:[]},u=s.units[actor],t=traits(state,actor);
  const remote=!!s.familiarSight?.[actor]||state.effects.some(e=>e.caster===actor&&
    !e.suppressed&&inTime(state,e)&&e.concentration===true&&(
      e.spell==='project-image'&&e.origin==='copy'||e.spell==='beast-sense'&&e.listening===true||
      e.spell==='mislead'&&e.origin==='double'));
  const obscured=u.position&&typeof u.place==='string'&&state.effects.some(e=>
    ['wall-of-sand','hunger-of-hadar'].includes(e.spell)&&e.surface?.place===u.place&&
    e.concentration&&!e.suppressed&&inTime(state,e))&&
    require('../spell-world/zones.cjs').perception(state,actor).blinded;
  return {remote,blinded:remote||!!t.blinded||!!t.hearingOnly||!!obscured||u.canSee===false,
    deafened:remote||!!t.deafened||u.canHear===false,hearingOnly:!!t.hearingOnly};
}
function localSubject(s,actor,k){
  if(k==null)return true;
  if(absent(s,k))return false;
  if(!has(s.units,k))return true; // A fixture, loose prop or place fact.
  const u=s.units[k];
  return present(s,k)&&u.place===s.units[actor].place&&!(u.kind==='object'&&absent(s,u.owner))&&
    [u.heldBy,u.carriedBy,u.wornBy].every(holder=>
      holder==null||present(s,holder)&&s.units[holder].place===u.place);
}
function text(value){
  check(typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=400&&!/[\u0000-\u001f\u007f]/u.test(value));
  return value;
}
function live(s,actor,id){
  // True Seeing extends a working local sense. It cannot restore that
  // sense or bring a remote eye's observations back to the body.
  if(id==='true-seeing'&&(!present(s,actor)||localSenses(s,actor).blinded))return false;
  return s.effects.some(e=>e.target===actor&&e.spell===id&&!e.suppressed&&inTime(s,e));
}
function understands(s,id,language,speaker){
  const u=s.units[id];
  check(u&&typeof language==='string'&&Array.isArray(u.languages));
  if(traits(s,id).canUnderstandSpeech===false||
    (has(s.units,speaker)&&traits(s,speaker).canReply===false))return false;
  return u.languages.includes(language)||live(s,id,'tongues')||
    (u.languages.length>0&&live(s,speaker,'tongues'));
}
// A sensor transfers a sense, not the source creature's languages. Legacy
// nonverbal observations carry neither a medium nor language metadata.
function comprehends(s,actor,f,channel){
  if(!present(s,actor)||[f.subject,f.speaker,f.owner,f.heldBy,f.carriedBy,f.wornBy].some(k=>absent(s,k)))return false;
  // Ordinary local speech also enters through senses.receive. Remote
  // sensor packets have their own channel and observation approval.
  if(f.kind==='spoken'&&(!localSubject(s,actor,f.speaker)||localSenses(s,actor).deafened))return false;
  if(!has(f,'medium'))return !has(f,'language')&&!has(f,'speaker');
  if(typeof f.language!=='string'||!f.language.trim()||!has(s.units,actor))return false;
  const u=s.units[actor];
  if(f.medium==='speech')return channel==='sound'&&f.silence!==true&&f.audible!==false&&
    has(s.units,f.speaker)&&Array.isArray(u.languages)&&understands(s,actor,f.language,f.speaker);
  if(f.medium==='writing')return channel==='sight'&&f.visible!==false&&
    traits(s,actor).canRead!==false&&Array.isArray(u.reads)&&u.reads.includes(f.language);
  return false;
}
function remember(s,actor,line){
  check(present(s,actor));
  const log=s.witnesses??={};
  const lines=log[actor]??=[];
  const words=text(line);
  if(!lines.includes(words))lines.push(words);
}
function view(s,actor){
  check(has(s.units,actor));
  return {memories:[...(s.witnesses?.[actor]??[])]};
}
// Only a trusted room can provide these reviewed observations. An approved
// sense of presence does not grant sight, a school or a name. The aura action
// is resolved elsewhere, and must be bound to this exact observer and scene.
function perceive(s,actor,scene,receipt){
  check(present(s,actor)&&scene.actor===actor&&scene.stamp===s.sceneStamp&&scene.revision===s.revision);
  const senses=localSenses(s,actor);
  const active=s.effects.some(e=>e.caster===actor&&e.spell==='detect-magic'&&!e.suppressed&&inTime(s,e));
  const auras=receipt?.kind==='aura';
  if(receipt)check(receipt.actor===actor&&receipt.revision===s.revision&&receipt.stamp===s.sceneStamp);
  if(auras)check(active);
  const lines=[],magic=[];
  for(const x of scene.facts){
    if(x.actor!==actor||x.permitted!==true||!Number.isFinite(x.feet)||x.feet<0)continue;
    if(x.omitFromMemory===true||x.place!==undefined&&x.place!==s.units[actor].place||
      ![x.id,x.subject,x.target,x.speaker,x.owner,x.source,x.heldBy,x.carriedBy,x.wornBy]
        .every(k=>localSubject(s,actor,k)))continue;
    const k=x.subject??x.target;
    const visible=x.visible===true&&!s.units[k]?.hidden&&
      (!k||!scene.known||scene.known(actor,k)===true)&&(!senses.blinded||
      !senses.remote&&!senses.hearingOnly&&typeof k==='string'&&scene.localSight?.(actor,k)===true);
    if(x.kind==='magic'&&active)magic.push({...x,id:magic.length,visible});
    if(x.kind==='appearance'&&visible){
      const truth=x.discerned===true||x.feet<=120&&x.truesightApplies===true&&live(s,actor,'true-seeing');
      lines.push(text(truth?x.actual:x.apparent));
    }
    if(x.kind==='identified'&&receipt?.kind==='identify'&&x.subject===receipt.subject&&
      x.contact===true&&x.completed===true)lines.push(text(x.publicFinding));
    if(x.kind==='heard'&&!senses.deafened&&x.audible===true&&comprehends(s,actor,{medium:'speech',...x},'sound'))
      lines.push(text(x.spoken));
    if(x.kind==='written'&&visible&&comprehends(s,actor,{medium:'writing',...x},'sight'))
      lines.push(text(x.words));
  }
  if(active){
    const sensed=detect(s,actor,magic);
    if(sensed.present)lines.push('You sense magic nearby.');
    if(auras)for(const a of sensed.auras){
      const label=text(magic[a.id].publicLabel);
      lines.push(a.school?label+' · '+text(a.school):label+' · magic');
    }
  }
  return [...new Set(lines)];
}
function observe(s,actor,scene,receipt){
  const lines=perceive(s,actor,scene,receipt),next=structuredClone(s);
  for(const line of lines)remember(next,actor,line);
  next.revision++;
  return next;
}
module.exports={has,text,live,absent,present,localSenses,understands,comprehends,remember,view,perceive,observe};
