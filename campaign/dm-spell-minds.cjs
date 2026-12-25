'use strict';
// Host-only follow-ups. A token identifies an approved entry on this exact
// revision. Client strings, private witnesses and continuations never mix.
const {isDeepStrictEqual:equal}=require('node:util');
const {ceremony,check,valid,subject,Conditions:C}=require('./dm-spell-ceremony.cjs');
const {stamp,choice}=require('./spell-rulings/host.cjs');
const H=require('./spell-rulings/influence.cjs');
const K=require('./spell-rulings/knowledge.cjs');
const {key}=require('./spell-world/geometry.cjs');
const {save}=require('./spell-levels/5/circle-of-power.cjs');
const {damage}=require('./spell-engine/attacks.cjs');
const {dice}=require('./spell-engine/rolls.cjs');
const {series}=require('./dm-spell-instant.cjs');
const integer=Number.isSafeInteger;
function living(s,k){
  const u=subject(s,k);
  check(u.kind!=='object'&&!u.dead&&integer(u.hp)&&u.hp>0);
  return u;
}
function plane(s,k){
  const place=choice(s.places,living(s,k).place);
  check(place.authorized===true&&stamp(place.plane));
  return place.plane;
}
function mental({id,target,range=['point','feet',target.range],components,material,minutes=false,
  duration,seconds,focus=false,inspect,apply}){
  const saved=id!=='rarys-telepathic-bond';
  return ceremony({id,level:5,casting:minutes?[1,'minute']:[1,'action'],target,range,
    components,material,duration,seconds,focus,apply,
    inspect(s,q,a,scene,frame){
      check(equal(a.subjects,q.targets)&&!q.point&&scene.revision===s.revision);
      for(const [i,k] of [q.actor,...q.targets].entries()){
        const u=living(s,k);
        check(u.place===a.place&&key(u.position)===key(frame.positions[i]));
        if(i)check(!s.effects.some(x=>x.spell===id&&x.target===k&&C.inTime(s,x)));
      }
      const facts=inspect(s,q,a);
      if(saved){
        const rows=s.casters[q.actor].grants.filter(x=>x.id===id&&x.provider===q.provider&&
          x.rank===q.rank&&x.mode===q.mode);
        check(rows.length===1&&integer(rows[0].dc)&&rows[0].dc>0);
        facts.dc=rows[0].dc;
      }
      return facts;
    }
  });
}
function link(s,c,target,seconds,concentration=false){
  check(integer(s.clock+seconds)&&seconds>0);
  const row={spell:c.id,caster:c.actor,instance:c.instance,rank:c.rank,target,
    concentration,start:s.clock,until:s.clock+seconds};
  s.effects.push(row);
  return row;
}
function wisdom(s,scene,k,dc,roll,{advantage=false,disadvantage=false,charm=false}={}){
  const unit=living(s,k),prior=unit.saveModifiers;
  check(integer(unit.saves?.wis));
  if(advantage)unit.saveModifiers={...prior,wis:{...prior?.wis,advantage:(prior?.wis?.advantage??0)+1}};
  try{
    // The source frame belongs to the transaction just before this debit.
    // Use that revision for aura geometry, preserving shared penalty spending.
    const view={...s,revision:scene.revision};
    return save(view,scene,k,{key:'wis',dc,cover:0,magical:true,half:false,disadvantage,
      causes:charm?['charmed']:[]},roll).save;
  }finally{
    if(advantage){
      if(prior)unit.saveModifiers=prior;
      else delete unit.saveModifiers;
    }
  }
}
function charm(s,c,seconds,dc,roll,scene,advantage=false){
  const k=c.targets[0];
  if(C.immunities(s,k).has('charmed'))return null;
  const test=wisdom(s,scene,k,dc,roll,{advantage,charm:true});
  if(test.passes)return null;
  const r=link(s,c,k,seconds,c.id==='modify-memory');
  r.condition='charmed';r.conditionId=c.id+'-'+c.instance;r.dc=dc;
  return r;
}
function stage(s,e){
  H.reviewed(s,e);
  check(!s.focusSave&&integer(s.revision+1)&&integer(e.instance)&&e.instance>0);
  const out=structuredClone(s);out.revision++;return out;
}
function approved(s,e,lookup,id){
  check(typeof lookup==='function'&&valid(e.key)&&!Object.hasOwn(e,'words')&&
    !Object.hasOwn(e,'text')&&!Object.hasOwn(e,'answer'));
  const t=choice(lookup(s,e.actor),e.key);
  check(t?.permitted===true&&t.spell===id&&t.actor===e.actor&&t.target===e.target&&
    t.instance===e.instance&&t.kind===e.kind&&t.revision===s.revision&&t.stamp===s.sceneStamp);
  return t;
}
function pain(out,k,instance,scene,draw,sides,n){
  const event={id:k,instance,rolls:[]};
  check(scene.revision+1===out.revision&&key(scene.entities.find(u=>u.id===k).position)===key(living(out,k).position));
  const roll=series(event.rolls,draw);
  out.revision--;
  damage(out,event,{type:'psychic',...dice(roll,sides,n)}, {magical:true,auraScene:scene},roll);
  out.revision++;
  out.lastMind=event;
}
module.exports={mental,link,charm,wisdom,stage,approved,pain,living,plane,integer,check,valid,
  subject,C,H,K,stamp,series};
