'use strict';
// Target selectors refer only to opaque host-approved handles. In particular,
// no caller supplies coordinates, visibility, grouping, payment or outcomes.
const {check,key,fields,plain,wire,parse,integer,fingerprint}=require('../rules-expansion/record.cjs');
const kinds=new Map();
for(const [shape,names] of Object.entries({
  actor:'self',
  entity:'creature interlocutor ally specified-creature enemy willing-creature another-nearby-creature beast fallen-creature another-creature construct-or-metal-armored-creature friendly-creature-or-self friendly-creature humanoid',
  group:'self-and-allies enemies-seeing-caster self-and-all-creatures creatures-seeing-caster creatures nearby-creatures self-and-nearby-allies nearby-enemies allies enemies',
  geometry:'wall point space cube ground square area landing-point sphere',
  possession:'held-weapon-or-unarmed simple-or-martial-weapon held-ranged-weapon ranged-weapon item object creature-or-object own-melee-weapons equipped-melee-weapons held-one-handed-melee-weapon',
  trigger:'visible-attacker melee-hit missed-ranged-weapon-target grappled-by-this-grasp hostile-attacker',
  placement:'summon'
}))for(const id of names.split(' ')){check(!kinds.has(id));kinds.set(id,shape)}
// A descriptor only records a choice. Effect execution still needs a host
// plan and fresh legality checks, including target count and precise space.
function describe(kind,refs){
  check(kinds.has(kind)&&Array.isArray(refs)&&integer(refs.length,1,64)&&
    refs.every(key)&&new Set(refs).size===refs.length);
  const shape=kinds.get(kind);
  if(['actor','trigger','placement'].includes(shape))check(refs.length===1);
  return {kind,shape,refs:[...refs]};
}
function read(text,expected){
  const x=parse(text);
  plain(x);fields(x,['kind','shape','refs']);
  check(text===wire(describe(expected.kind,expected.refs)));
  return x;
}
// For an encounter owner preparing the next measured offer. The returned
// selection is a routing receipt, never a command or a charge. The host must
// regenerate this binding after a change of observer, roster or scene.
function bind(context,witness){
  const M=require('../character-build/mystic/index.cjs');
  const sheet=M.rebuild(context),{actor,revision,scene,offer,refs}=witness;
  check(sheet?.actor===actor&&witness.verified===true&&key(scene)&&key(offer)&&integer(revision,0,511));
  let target,id,mode,timing,cost,funding;
  if(witness.surge!==undefined){
    // A surge is an observed event. Do not choose a roll or infer a cost.
    check(sheet.order==='unbound'&&integer(witness.surge,1,50)&&witness.triggered===true);
    const rows=M.powers.orderById.get('unbound').features.filter(f=>f.level<=sheet.level).flatMap(f=>f.surges??[]);
    const row=rows.find(r=>r.roll===witness.surge);
    check(row?.target&&row.id===witness.id);
    id=row.id;mode=null;timing='trigger';cost=null;funding='event';target=row.target;
  }else{
    const power=M.powers.preview(sheet,witness);
    ({id,mode,timing,cost}=power);
    funding=power.requiresMode?'conditional':cost?'psi':'free';
    target=power.info.target;
  }
  const subject=describe(target.kind,refs);
  if(subject.shape==='actor')check(refs[0]===actor);
  const packet={reader:'mystic-target.1',pin:M.revision,actor,revision,offer,id,mode:mode??null,
    timing,cost,funding,subject,executable:false};
  const text=wire({...packet,token:fingerprint([sheet.history,context.approved,scene,packet])});
  return Object.freeze({text,receive(input){
    check(input===text);
    const x=parse(input);
    read(wire(x.subject),subject);
    return x;
  }});
}
module.exports={describe,read,bind};
