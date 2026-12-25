'use strict';
// PHB 270–271. Only the host supplies the death, body and soul receipts.
// Touch selects a known remains token. Recheck its current site and the
// end-of-cast deadline without exporting any of the private facts.
const {isDeepStrictEqual:equal}=require('node:util');
const {ceremony,check,subject,Conditions}=require('./dm-spell-ceremony.cjs');
const {sync,stamp}=require('./spell-rulings/host.cjs');
const {key}=require('./spell-world/geometry.cjs');
const {captured}=require('./spell-levels/6/soul-cage.cjs');
const integer=Number.isSafeInteger,day=86400,hour=3600;
function inspect(s,q,o,scene,frame){
  // Intermediate initiative quotes remove pending to recheck the action.
  // Keep the original deadline, including for the last six seconds.
  const [id]=q.targets,u=subject(s,id),pin=s.encounter?.revival;
  if(pin)check(pin.id===q.id&&pin.actor===q.actor&&pin.target===id&&pin.token===q.decision&&
    integer(pin.startedAt)&&pin.startedAt<=s.clock&&(!s.pending||pin.startedAt===s.pending.local?.startedAt));
  const end=(s.pending?.local?.startedAt??pin?.startedAt??s.clock)+hour;
  check(id!==q.actor&&o.target===id&&o.at===u.diedAt&&o.touch===true&&
    (o.oldAge===false||q.id==='reincarnate'&&o.oldAge===true)&&
    stamp(o.death)&&o.death===u.deathId&&u.place===o.place&&u.dead===true&&u.hp===0&&
    u.kind!=='object'&&Conditions.knownType(u.type)&&u.type!=='undead'&&!u.ash&&
    integer(u.maxHp)&&u.maxHp>0&&integer(u.diedAt)&&u.diedAt>=0&&u.diedAt<=s.clock&&
    integer(end)&&end>=s.clock&&o.end===end&&typeof o.willing==='boolean'&&
    typeof o.available==='boolean'&&o.body===u.remains&&o.type===u.type&&
    o.siteApproved===true&&o.contactFree===true&&key(o.position)===key(u.position)&&
    key(frame.positions[1])===key(u.position)&&key(frame.positions[0])===key(s.units[q.actor].position)&&
    (u.width??1)===1&&!s.revivalPenalty?.[id]&&!s.banishmentTransit?.[id]);
  // Multiple tokens for one soul would otherwise let each fragment trigger a
  // separate revival. The host must consolidate them before offering a cast.
  check(!Object.entries(s.units).some(([k,v])=>k!==id&&(v.deathId===u.deathId||
    v.place===o.place&&v.occupies!==false&&key(v.position)===key(u.position))));
  // Only completed, disjoint Gentle Repose intervals on this death.
  const started=end-hour;
  check(Array.isArray(o.repose)&&!s.effects.some(r=>r.target===id&&r.spell==='gentle-repose'));
  let previous=u.diedAt,age=end-u.diedAt;
  for(const t of o.repose){
    check(t.verified===true&&t.spell==='gentle-repose'&&t.target===id&&t.death===o.death&&
      integer(t.start)&&integer(t.end)&&t.start>=previous&&t.end>t.start&&t.end<=started&&
      t.end-t.start<=10*day);
    previous=t.end;
    age-=t.end-t.start;
  }
  if(q.id==='resurrection'){
    // Use the host's calendar for both boundaries. Repose pauses the
    // eligibility window, not the actual time elapsed for caster strain.
    const a=o.anniversaries;
    check(a?.reviewed===true&&a.death===o.death&&integer(a.first)&&integer(a.hundredth)&&
      a.first>u.diedAt&&a.hundredth>a.first&&age<=a.hundredth-u.diedAt);
  }else check(age<=10*day);
  // A local approval alone cannot free a soul. In particular, a cage
  // expiring on the last clock tick is no longer active at completion.
  check(!s.effects.some(e=>e.target===id&&e.spell!=='soul-cage'&&
    (e.condition==='poisoned'||e.condition==='poison'||e.condition==='disease'||q.id==='reincarnate')));
  const trapped=captured({...s,clock:end},id);
  if(trapped)check(!o.available);
  return {target:id,returns:o.willing&&o.available&&!trapped};
}
function raise(s,q,o,scene,frame){
  const data=inspect(s,q,o,scene,frame),u=s.units[data.target];
  check(o.body==='body'&&typeof o.viable==='boolean'&&u.vitalParts===o.viable&&
    Array.isArray(u.wounds)&&Array.isArray(u.conditions)&&equal(o.afflictions,u.conditions));
  const neutralize=[];
  for(const c of u.conditions){
    if(!['poison','poisoned','disease'].includes(c.kind))continue;
    check(c.atDeath===true&&stamp(c.id)&&Conditions.unique(s,data.target,c.id)&&
      !c.spell&&c.until===undefined&&typeof c.magical==='boolean');
    if(c.kind!=='disease'||!c.magical)neutralize.push(c.id);
  }
  return {...data,returns:data.returns&&(o.viable||q.id==='resurrection'),neutralize};
}
function restore(u,hp){
  u.dead=false;u.hp=hp;u.occupies=true;
  delete u.deathSaves;delete u.diedAt;delete u.remains;delete u.deathId;
  u.conditions=u.conditions.filter(c=>c.cause!=='zero-hp');
  u.wounds=[];
}
function raiseResult(s,c,data){
  if(!data.returns)return;
  const k=data.target;
  for(const id of data.neutralize)Conditions.remove(s,k,id);
  restore(s.units[k],1);
  (s.revivalPenalty??={})[k]={instance:c.instance,at:s.clock,amount:4,lastRest:0};
}
// Positive deduction for roll resolvers. A concentration save calls this
// once as either a save or concentration. No bonus is rolled or consumed.
function penalty(s,k,kind){
  if(!['attack','check','save','concentration'].includes(kind))return 0;
  const row=s.revivalPenalty?.[k];
  if(!row)return 0;
  check(integer(row.amount)&&row.amount>0&&row.amount<=4&&integer(row.at)&&row.at<=s.clock);
  return row.amount;
}
function recover(s,e){
  sync(s,e);
  const k=e.actor,row=s.revivalPenalty?.[k];
  check(k===e.target&&e.authorized===true&&e.completed===true&&e.kind==='long-rest'&&
    row&&e.instance===row.instance&&integer(e.serial)&&e.serial>row.lastRest&&
    s.clock>row.at&&penalty(s,k,'save')>0&&!s.units[k].dead&&
    !s.pending&&!s.interrupt&&!s.focusSave&&!s.review&&integer(s.revision+1));
  const out=structuredClone(s),r=out.revivalPenalty[k];
  r.lastRest=e.serial;r.at=s.clock;
  if(!--r.amount)delete out.revivalPenalty[k];
  out.revision++;
  return out;
}
// Inclusive upper endpoints in the 2014 table. An optional reviewed choice
// uses one explicit form. Table mode requires every result before the debit.
const table=[
  [4,'Dragonborn'],[13,'Dwarf','Hill'],[21,'Dwarf','Mountain'],[25,'Elf','Drow'],
  [34,'Elf','High'],[42,'Elf','Wood'],[46,'Gnome','Forest'],[52,'Gnome','Rock'],
  [56,'Half-Elf'],[60,'Half-Orc'],[68,'Halfling','Lightfoot'],[76,'Halfling','Stout'],
  [96,'Human'],[100,'Tiefling']
];
function form(row){
  return row.slice(1).join('-').toLowerCase();
}
function percentile(n){
  check(integer(n)&&n>=1&&n<=100);
  return form(table.find(([max])=>n<=max));
}
// Narrow unit projection only. The creator validates every supplied origin
// choice. Its default seat is discarded. No fresh inventory, resources,
// proficiency choices, class levels or spell grants enter the session.
function body(draft){
  const C=require('./game-runtime.cjs').Characters.creator2;
  const {profile:p,origin,gear}=C.review(draft);
  check(!gear.overCapacity&&p.level===1&&p.cls==='fighter');
  return {originDraft:structuredClone(draft),origin:draft.origin,subrace:origin.subrace,
    scores:origin.scores,mods:p.mods,saves:p.saves,conSave:p.conSave,skills:p.skills,
    features:p.features,tools:p.tools,languages:p.languages,innate:p.innate,innateCasting:p.innateCasting,
    darkvision:p.darkvision,resist:p.resistances,breath:p.breath,size:p.size.toLowerCase(),
    speed:p.speed*5,ac:p.ac,maxHp:p.maxHp,initiative:p.initiative,attacks:p.attacks,
    armorProficiencies:origin.armorProficiencies,weaponProficiencies:origin.weaponProficiencies};
}
function exchange(s,q,o,scene,frame){
  const data=inspect(s,q,o,scene,frame),k=data.target,u=s.units[k];
  check(u.type==='humanoid'&&['body','piece'].includes(o.body)&&!s.casters[k]&&
    !['hero','ally'].includes(k)&&o.npcApproved===true&&o.adult===true&&o.hpReviewed===true&&
    o.loadoutVerified===true&&o.traitsReviewed===true&&integer(o.hp)&&o.hp>0&&
    Array.isArray(u.conditions)&&u.conditions.every(c=>c.cause==='zero-hp')&&
    equal(o.before,u.originDraft)&&!s.feastBenefits?.[k]&&!u.inventory&&!u.resources);
  const original=body(o.before);
  check(Object.entries(original).every(([key,value])=>equal(value,u[key])));
  const fields=['id','kind','place','position','team','willing','occupies','width','hp','type','conditions',
    'wounds','missingParts','deathSaves','dead','deathId','diedAt','remains','vitalParts','adult','memory','history'];
  check(Object.keys(u).every(f=>fields.includes(f)||Object.hasOwn(original,f)));
  const rolled=o.method==='d100',names=table.map(form);
  check(Array.isArray(o.forms)&&(rolled?o.forms.length===names.length:
    o.method==='choose'&&o.forms.length===1));
  const profiles={};
  for(const option of o.forms){
    const code=option.form;
    check(names.includes(code)&&!Object.hasOwn(profiles,code)&&option.approved===true&&
      option.picks&&Object.keys(option.picks).every(a=>a.startsWith('origin-')));
    const [,race,subrace]=table.find(t=>form(t)===code);
    const fixed=Object.entries(o.before.picks).filter(([a])=>!a.startsWith('origin-'));
    const b=body({...o.before,origin:race,picks:{...Object.fromEntries(fixed),...option.picks}});
    check(b.subrace===(subrace??null)&&o.hp<=b.maxHp);
    profiles[code]=b;
  }
  return {...data,profiles,rolled,hp:o.hp};
}
function exchangeResult(s,c,data,roll){
  if(!data.returns)return;
  const k=data.target,u=s.units[k];
  const code=data.rolled?percentile(roll(100)):Object.keys(data.profiles)[0];
  Object.assign(u,data.profiles[code],{adult:true,missingParts:[],vitalParts:true});
  restore(u,data.hp);
  (s.reincarnations??={})[k]={instance:c.instance,at:s.clock,form:code};
}
function handler(id){
  const raising=id==='raise-dead';
  check(raising||id==='reincarnate');
  return ceremony({id,level:5,casting:[1,'hour'],range:['point','touch',null],
    target:{kind:'creature',range:5,sight:false},material:raising?'diamond':'rare-oils-and-unguents',
    copper:raising?50000:100000,consume:true,inspect:raising?raise:exchange,apply:raising?raiseResult:exchangeResult});
}
module.exports={handler,penalty,recover,percentile,body,raise,raiseResult};
