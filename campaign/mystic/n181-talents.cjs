'use strict';
const {check,fields,key,integer}=require('../rules-expansion/record.cjs');
const E=require('./effects.cjs'),K=require('../spell-rulings/knowledge.cjs');
const {display}=require('./n149-perception.cjs'),space=require('./n181-space.cjs');
const {distance}=require('../spell-world/geometry.cjs');
const {talents}=require('../character-build/mystic/powers.cjs');
const ids=new Set(talents.map(t=>t.id));
const colors=['white','red','orange','yellow','green','blue','violet'];
const oneHand=new Set(['club','dagger','handaxe','javelin','light-hammer','mace','quarterstaff','sickle','spear']);
const ongoing=s=>s.talentEffects??[];
const affects=(s,id,k,t)=>ongoing(s).find(r=>r.id===id&&r.owner===k&&r.target===t);
const blocks=(s,k,t)=>affects(s,'blind-spot',t,k)||affects(s,'mystic-charm',t,k);
function guard(s,o){
  const k=o.actor;
  if(affects(s,'blade-meld',k,k)){
    check(o.kind!=='knife'&&o.kind!=='blade-loadout'&&!(o.kind==='blade-attack'&&o.style==='exp-thrown-weapon-fighting'));
  }
  const affected=[o.target,...(Array.isArray(o.targets)?o.targets:[])];
  if(['power','knife','nomad-hit','blade-attack','ascetic-strike','damage','telepathy'].includes(o.kind)){
    for(const t of affected)if(t&&blocks(s,k,t)){
      if(affects(s,'blind-spot',t,k))check(o.kind==='damage'||o.kind==='nomad-hit'&&o.unseenAdjudicated===true);
      if(affects(s,'mystic-charm',t,k))check(o.kind==='telepathy'||o.kind==='power'&&o.mode==='mend-wounds');
    }
  }
}
function expire(s,o){
  if(!s.talentEffects)return;
  s.talentEffects=s.talentEffects.filter(row=>{
    const ending=o.kind==='end'&&o.actor===row.owner;
    const expired=row.until<=s.clock||row.duration==='turn-end'&&ending||
      row.duration==='next-turn-end'&&ending&&s.serial>row.serial;
    if(expired&&row.id==='mystic-hand')space.fall(s,row);
    if(expired&&row.id==='light-step')s.units[row.owner].speed-=row.bonus;
    return !expired;
  });
}
function add(s,row){
  const rows=(s.talentEffects??=[]);
  const i=rows.findIndex(x=>x.id===row.id&&x.owner===row.owner&&x.target===row.target);
  if(i>=0)rows.splice(i,1);
  rows.push(row);
}
function remove(s,row){s.talentEffects=ongoing(s).filter(r=>r!==row)}
function view(s,k,layout,placement){
  check(Object.hasOwn(s.seats,k));
  const result={lights:[],illusions:[],active:[],mindLink:false};
  for(const row of ongoing(s)){
    if(row.owner===k)result.active.push(row.id);
    if(row.id==='blade-meld'&&row.owner===k)result.weaponLocked=true;
    if(row.id==='beacon'&&!K.localSenses(s,k).blinded&&!s.units[k].blinded)result.lights.push(...space.light(s,k,row,layout,placement));
    if(row.id==='mind-meld'&&[row.target,row.owner].includes(k))result.mindLink=true;
    if(row.id==='delusion'&&row.target===k){
      const u=s.units[k],senses=K.localSenses(s,k);
      if(!u.hp||u.incapacitated||u.dead||u.place!==row.place)continue;
      if(row.form==='image'?(u.blinded||senses.blinded):u.deafened||senses.deafened)continue;
      result.illusions.push({form:row.form,description:row.description,...(row.position?{position:row.position,cube:5,reflective:false,visualOnly:true}:{})});
    }
  }
  return result;
}
function witness(s,o){
  const k=o.actor,u=s.units[k];
  check(o.verified===true&&o.allowed===true&&o.event===true&&u.hp&&!u.dead&&!u.incapacitated&&!s.pending);
  const base=['verified','allowed','event','actor','kind','operation','revision'];
  if(o.operation==='stand'){
    fields(o,base);
    const row=affects(s,'light-step',k,k);
    check(row&&!row.stood&&s.active===k&&u.prone&&u.speed>0&&!u.immobilized);
    row.stood=true;u.prone=false;
    return {stood:true,feet:0};
  }
  if(o.operation==='touch'){
    fields(o,[...base,'caster','touchApproved']);
    const row=affects(s,'delusion',o.caster,k);
    check(row?.form==='image'&&row.place===u.place&&o.touchApproved===true&&distance(row.position,u.position)<=5);
    remove(s,row);return {ended:true};
  }
  if(o.operation==='link'){
    fields(o,[...base,'caster','target','reviewed','publicWords','memory'],['origin']);
    const row=affects(s,'mind-meld',o.caster,o.target);
    check(row&&[row.owner,row.target].includes(k)&&s.active===row.owner&&o.reviewed===true&&
      typeof o.memory==='boolean'&&display(s,{},o.publicWords));
    const other=k===row.owner?row.target:row.owner;
    check(K.present(s,other)&&s.units[other].hp&&!s.units[other].dead&&!s.units[other].incapacitated);
    if(o.memory){
      check(k===row.target&&!row.shared&&['seen','done'].includes(o.origin));row.shared=true;
    }else check(o.origin===undefined);
    K.remember(s,other,o.publicWords);return {received:true};
  }
  throw Error('Unavailable talent observation');
}
function prepare(s,o,sheet,p,layout,placement,checkFocus,learned){
  const k=o.actor,u=s.units[k],a=s.seats[k],id=p.id,{effect:e,target:spec,duration}=p.info;
  check(ids.has(id)&&p.cost===0&&!p.concentration&&p.kind==='talent'&&s.active===k&&sheet.actor===k&&
    !o.recovery&&o.replacing==null&&o.kind==='power'&&o.allowed===true&&o.verified===true);
  const base=['kind','actor','revision','verified','allowed','id'],optional=['mode','cost','event','dice','recovery','replacing'];
  const featureKeys={
    beacon:['color','dismiss'],'blade-meld':['oneHanded'],'delusion':['form','description','reviewed'],
    'mind-meld':['willing'],'mystic-hand':['operation','grounded','path','pathApproved','fallApproved'],
    'psychic-hammer':['path','pathApproved'],'energy-beam':['type']
  };
  if(spec.kind!=='self')base.push('target','targetApproved');
  if(!['self','held-one-handed-melee-weapon'].includes(spec.kind))base.push('clear','visible');
  fields(o,base,[...optional,...(featureKeys[id]??[]),...(e.save?['advantage','disadvantage']:[])]);
  for(const name of ['advantage','disadvantage','recovery'])if(o[name]!==undefined)check(typeof o[name]==='boolean');
  const target=['self','held-one-handed-melee-weapon'].includes(spec.kind)?k:o.target;
  const v=s.units[target];
  if(target!==k){
    check(key(target)&&Object.hasOwn(s.units,target)&&o.visible===true&&o.clear===true&&o.targetApproved===true&&
      !K.localSenses(s,k).blinded&&!u.blinded&&v.place===u.place&&!v.hidden&&!v.concealed&&distance(u.position,v.position)<=spec.range);
    const view=placement.footprint(s,k,spec.range);check(view);
    if(spec.kind!=='object'){
      check(view.creatures.includes(target)&&v.hp&&!v.dead&&!v.native&&!v.controller&&integer(v.hp,1,v.maxHp));
      if(spec.kind==='humanoid')check(v.type==='humanoid');
      if(e.save)check(Number.isSafeInteger(v.saves?.[e.save]));
    }
  }else check(spec.kind==='self'||id==='blade-meld');
  const row={id,owner:k,target,serial:s.serial,duration,...(Number.isInteger(duration)?{until:s.clock+duration}:{})};
  let choice={},run;
  if(id==='beacon'){
    if(o.dismiss===true){
      const lit=affects(s,id,k,k);check(lit&&o.color===undefined);
      choice={dismiss:true};run=()=>{remove(s,lit);return {ended:true}};
    }else{
      check((colors.includes(o.color)||typeof o.color==='string'&&/^#[0-9a-f]{6}$/i.test(o.color))&&o.dismiss===undefined);
      choice={color:o.color};run=()=>{add(s,{...row,color:o.color,bright:e.bright,dimBeyond:e.dimBeyond});return choice};
    }
  }else if(id==='blade-meld'){
    const held=sheet.profile.equipment.inventory.find(v=>v.id===o.target&&v.owner===k);
    check(held&&oneHand.has(held.type)&&o.oneHanded===true&&o.targetApproved===true&&
      (a.arsenal?a.arsenal.weapon===held.type&&a.arsenal.stock[held.type]>0:held.equipped)&&!a.knives&&
      !affects(s,id,k,k));
    choice={item:held.type};run=()=>{add(s,{...row,item:held.id});return {cannotRelease:true,cannotDisarm:true}};
  }else if(id==='light-step'){
    check(integer(u.speed,0,1000)&&!u.immobilized&&!affects(s,id,k,k));
    run=()=>{u.speed+=e.walkBonus;add(s,{...row,bonus:e.walkBonus});return {walkBonus:e.walkBonus}};
  }else if(id==='mind-meld'){
    check(o.willing===true&&!v.incapacitated);
    const intelligence=learned(s,target)?.profile.scores.int??v.scores?.int;
    check(integer(intelligence,0,30));
    run=()=>{const linked=intelligence>=e.failureBelowInt;if(linked)add(s,row);return {linked}};
  }else if(id==='delusion'){
    const senses=K.localSenses(s,target);
    check(['whisper','scream','image'].includes(o.form)&&o.reviewed===true&&display(s,{},o.description)&&
      (o.form==='image'?!v.blinded&&!senses.blinded:!v.deafened&&!senses.deafened));
    choice={form:o.form,description:o.description};
    run=()=>{add(s,{...row,...choice,place:v.place,...(o.form==='image'?{position:structuredClone(v.position)}:{})});return {created:true}};
  }else if(id==='mystic-hand'){
    const plan=space.hand(s,o,layout,placement.footprint(s,k,spec.range+e.moveIfLoose),spec,e.moveIfLoose);
    choice=plan.choice;
    run=()=>{
      const result=plan.apply();
      if(result.lifted)add(s,{...row,place:v.place,top:v.position,landing:choice.landing,duration:e.fallIfSuspended});
      return result;
    };
  }else{
    check(e.save);
    if(e.damage)check(!v.concentration&&!Object.values(s.seats).some(b=>b.concentration?.target===k));
    if(id==='energy-beam'){check(e.damage.type.includes(o.type));choice={type:o.type}}
    if(['psychic-hammer','mind-slam'].includes(id))check(['tiny','small','medium','large','huge','gargantuan'].includes(v.size));
    let path;
    if(id==='psychic-hammer'&&o.path){
      check(!['huge','gargantuan'].includes(v.size)&&!v.immovable&&!v.anchored);
      path=space.move(s,o,layout,placement.footprint(s,k,spec.range+10),e.move.straight,true);
      choice={path};
    }else check(o.pathApproved===undefined);
    run=draw=>{
      const out=E.direct(s,p,o,sheet,v,draw);
      if(out.damage?.damage){
        if(v.regrowth&&['acid','fire'].includes(o.type))v.regrowth.uncertain=true;
        const save=checkFocus(s,target,out.damage,draw);if(save)out.concentration=save;
      }
      // Some desktop subject profiles use the plural immunity field.
      if(out.condition&&(v.conditionImmunities?.includes(out.condition)||s.school&&require('./n184-effects.cjs').immune(s,target,out.condition)))delete out.condition;
      if(out.condition==='prone')v.prone=true;
      if(out.move&&path){v.position=path.at(-1);out.moved=path}
      if(id==='blind-spot'&&!out.save.passes)add(s,row);
      if(id==='mystic-charm'&&out.condition==='charmed')add(s,row);
      return out;
    };
  }
  const quote={actor:k,id,mode:null,timing:p.timing,paid:0,asPsi:0,before:a.psi,after:a.psi,
    replacing:null,recovery:false,talent:choice};
  return {quote,apply(draw){a.used.push(p.timing);return {quote,result:run(draw)}}};
}
module.exports={ids,prepare,guard,expire,view,witness,affects};
