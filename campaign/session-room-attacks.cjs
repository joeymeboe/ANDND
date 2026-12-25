'use strict';
// Narrow adapter for visible local opponents. Resolve through the House
// writer so initiative, the roll stream, defenses and defeat stay together.
const {isDeepStrictEqual:same}=require('node:util');
const {Characters:C,CreatorCasting43:casting,SpellPractice}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const bolt=require('./spell-levels/0/fire-bolt.cjs');
const rays=require('./spell-levels/2/scorching-ray.cjs');
const ids=Object.freeze(['acid-splash','inflict-wounds','chromatic-orb','scorching-ray']);
const woodIds=Object.freeze(['primal-savagery','thorn-whip','produce-flame']);
const classIds=Object.freeze(['toll-the-dead','primal-savagery','produce-flame','thorn-whip']);
const handles=id=>ids.includes(id)||woodIds.includes(id)||classIds.includes(id);
const elements=['acid','cold','fire','lightning','poison','thunder'].filter(casting.element);

// Printed opponent marks are useful only in their original encounter.
// A cardinal line of reciprocal, measured edges gives a conservative
// unobstructed range. No paths around corners or through another body.
function feet(s,i,zone){
  if(s.fight.field)return require('./encounter-turns.cjs').feet(s,s.actor,i);
  const f=s.fight,k=s.actor,m=s.members[k],a=m.position,b=f.origins?.[i];
  if(!a||!b||m.place!==f.place||a[0]!==b[0]||f.origins.length!==f.hp.length||
     s.npc?.['active.'+f.slot])return 0;
  const dx=b[1]-a[1],dy=b[2]-a[2],length=Math.abs(dx)+Math.abs(dy);
  if(dx&&dy||!length||length>24)return 0;
  const place=zone(m.place);
  if(place?.status!=='measured')return 0;
  const occupied=f.party.filter(id=>id!==k).map(id=>s.members[id].position)
    .concat(f.origins.filter((_,j)=>j!==i&&f.hp[j]>0));
  if(occupied.some(pos=>!pos||same(pos,a)))return 0;
  const cell=pos=>place.cells.find(c=>!c.solid&&same(c.at,pos));
  let last=cell(a);
  for(let step=1;step<=length;step++){
    const pos=[a[0],a[1]+step*Math.sign(dx),a[2]+step*Math.sign(dy)],next=cell(pos);
    if(!last||!next||!last.neighbors.some(v=>same(v,pos))||
       !next.neighbors.some(v=>same(v,last.at))||occupied.some(v=>same(v,pos)))return 0;
    last=next;
  }
  return length*5;
}
function packet(d,p,slot,element,wounded){
  if(d.id===rays.id){
    const {hit,target}=rays.spec({rank:slot});
    return {...hit,ranged:true,repeats:target.max};
  }
  const [base,sides,type,method]=casting.damageRow(d.id);
  const count=d.level?base+slot-d.level:bolt.spec({rank:0,characterLevel:p.level}).hit.count;
  const roll={count,type:type??element,sides:d.id==='toll-the-dead'&&wounded?12:sides};
  const dc=casting.innate({profile:p},d.id)?8+casting.attackMod({profile:p},d.id):p.dc;
  return method==='dex'||method==='wis'?{...roll,save:method,dc}:{...roll,ranged:method==='ranged'};
}
function plans(s,i,zone,foe){
  const k=s.actor,a=s.sheets[k],m=s.members[k],f=s.fight;
  if(!f||f.board||f.reaction||f.used||f.order?.[f.index]!==k||!f.party.includes(k)||
     !Number.isInteger(i)||!(f.hp[i]>0)||a.creator!==2||a.cards||!a.hp||m.status!=='alive'||
     f.effects[k].frozen||f.effects[k].surprised||!require('./encounter-turns.cjs').sees(s,k,i))return [];
  const p=C.profile(a),known=id=>a.cantrips.includes(id)||casting.innate({profile:p},id);
  const ready=ids.filter(id=>a.prepared.includes(id)||known(id));
  const wood=a.racialAward?.cantrip;
  if(woodIds.includes(wood)&&a.racialAward.provider==='feat-xge-wood-elf-magic'&&
     s.creationRules?.racialFeat===true&&a.id===k&&casting.innate({profile:p},wood)&&
     !s.pending&&!s.ending&&!s.withdrawn&&!s.pursuit&&!s.world.returning&&!s.world.rider&&
     !m.bound&&!m.fallen&&!m.emerged&&!m.exhaustion&&!m.injured&&!m.light&&!a.loadout?.secondWeapon&&!a.loadout?.shieldWorn&&
     !f.effects[k].grab&&!p.shield&&!p.primary.twoHanded&&a.picks['gear-grip']?.[0]!=='two'&&
     !a.inventory.some(t=>t.equipped&&['shield','wood-shield'].includes(t.type))&&
     (wood!=='thorn-whip'||a.inventory.some(t=>t.id!==m.spentGrant&&t.type==='components'&&t.quantity>0))){
    const g=zone(m.place);
    if(f.field?.unified||g?.status==='measured'&&!g.hold&&g.barriers?.length===0)ready.push(wood);
  }
  // Grant only from an actual class pick. Keep the Wood Elf version
  // on its separate activation route and require an unobstructed hand.
  const learned=a.picks?.['class-cantrips'],druidRange=new Set();
  if(learned?.length&&!s.pending&&!s.ending&&!s.withdrawn&&!s.pursuit&&!s.world.returning&&!s.world.rider&&
      !m.bound&&!m.fallen&&!m.emerged&&!f.effects[k].grab&&!m.light&&!a.loadout?.secondWeapon&&
      !a.loadout?.shieldWorn&&!p.shield&&!p.primary.twoHanded&&a.picks['gear-grip']?.[0]!=='two'&&
      !a.inventory.some(t=>t.equipped&&['shield','wood-shield'].includes(t.type))){
    const g=zone(m.place);
    if(f.field?.unified||g?.status==='measured'&&!g.hold&&g.barriers?.length===0){
      for(const id of classIds){
        if(!learned.includes(id)||!a.cantrips.includes(id)||ready.includes(id))continue;
        if(id==='thorn-whip'||id==='produce-flame'){
          if(a.cls!=='druid'||wood===id)continue;
          if(id==='thorn-whip'&&!a.inventory.some(t=>t.quantity>0&&t.id!==m.spentGrant&&
              ['components','mistletoe','totem','wooden-staff','yew-wand'].includes(t.type)))continue;
          druidRange.add(id);
        }
        if(id==='toll-the-dead'&&(!Number.isInteger(foe?.wisSave)||!Number.isInteger(foe.hp)||
          foe.hp<f.hp[i]||!Number.isInteger(f.hp[i])))continue;
        ready.push(id);
      }
    }
  }
  if(!ready.length)return [];
  const distance=feet(s,i,zone);
  if(!distance)return [];
  const out=[];
  for(const id of ready){
    // Feat attacks remain adjacent. The two class casts use printed range. Thorn Whip never moves a
    // printed position. A newly produced flame is thrown immediately.
    if(woodIds.includes(id)&&!druidRange.has(id)&&distance!==5)continue;
    const d=SpellPractice.get(id,p);
    if(!d||!(d.level?a.prepared.includes(id):known(id)))continue;
    const limit=d.range==='Touch'?5:Number(/^(\d+) ft$/.exec(d.range)?.[1]);
    if(!(distance<=limit)||id==='chromatic-orb'&&!p.orbDiamond)continue;
    const ranks=d.level?a.slots.flatMap((n,j)=>n>0&&j+1>=d.level?[j+1]:[]):[0];
    for(const slot of ranks)for(const element of id==='chromatic-orb'?elements:[null]){
      const cmd={action:d.id,key:i,slot,...(element?{element}:{})};
      out.push({cmd,name:d.name,spell:packet(d,p,slot,element,f.hp[i]<foe?.hp)});
    }
  }
  return out;
}
function options(s,i,target,zone,offer,foe){
  for(const {cmd,name,spell} of plans(s,i,zone,foe)){
    const {action,key,...payment}=cmd;
    const range=spell.count+'–'+spell.count*spell.sides+' '+spell.type;
    const text=action==='toll-the-dead'?spell.count+'d8 or '+spell.count+'d12 if wounded · Necrotic · WIS save DC '+spell.dc+' negates':
      spell.save?range+' base · DEX save DC '+spell.dc+' negates':
      (spell.repeats?spell.repeats+' rays · '+range+' each':range)+' on hit (base)';
    const cost=cmd.slot?' · Slot '+cmd.slot:' · Cantrip';
    const mode=action==='thorn-whip'?' · No pull':action==='produce-flame'?' · Hurl now':'';
    offer(action,key,name+mode+' · '+target+cost+' · Action · '+text+
      (spell.save?' · Save chance unknown':' · Hit chance unknown'),payment);
  }
}
function cast(s,cmd,zone,resolve,foe){
  const plan=plans(s,cmd.key,zone,foe).find(x=>same(x.cmd,cmd));
  check(!!plan);
  if(cmd.slot)s.sheets[s.actor].slots[cmd.slot-1]--;
  // The choice commits every ray to one foe. Never retarget on a defeat.
  for(let i=0;i<(plan.spell.repeats??1)&&s.fight.hp[cmd.key]>0;i++)resolve(plan.spell);
}
module.exports={ids,woodIds,handles,options,cast,feet};
