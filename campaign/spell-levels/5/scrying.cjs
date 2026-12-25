'use strict';
// PHB 273. An observer receives only freshly witnessed facts from the
// designated location. A sensor is neither an actor nor a movement offer.
const {ceremony,check,valid,subject,Conditions}=require('../../dm-spell-ceremony.cjs');
const {sync,choice}=require('../../spell-rulings/host.cjs');
const {measured}=require('../../spell-world/relocation.cjs');
const {distance,key}=require('../../spell-world/geometry.cjs');
const {remember,comprehends}=require('../../spell-rulings/knowledge.cjs');
const {blocks}=require('../4/mordenkainens-private-sanctum.cjs');
const Temple=require('../7/temple-of-the-gods.cjs');
const {permits}=require('../3/nondetection.cjs');
const id='scrying',familiarity={secondhand:5,met:0,familiar:-5},
  connections={none:0,likeness:-2,possession:-4,body:-10};
function grant(s,q){
  const p=s.casters[q.actor].grants.find(g=>g.provider===q.provider&&g.id===id&&g.rank===q.rank&&g.mode===q.mode);
  check(Number.isSafeInteger(p.dc)&&p.dc>0);return p;
}
function visible(s,method,kind,place,region,subject){
  return permits(s,{revision:s.revision,stamp:s.sceneStamp,reviewed:true,method,kind,
    permitted:true,place,region,subject});
}
function locate(s,from,e){
  const here=choice(s.places,from),dest=choice(s.places,e.atPlace);
  check(here.authorized===true&&dest.authorized===true&&valid(here.plane)&&
    here.plane===dest.plane&&valid(e.region)&&e.approvedSite===true);
  return measured(s,e.atPlace,e.at);
}
function inspect(s,q,o){
  const at=locate(s,o.place,o),where=o.atPlace;
  const data={kind:o.kind,at,where,region:o.region};
  check(!q.targets.length&&o.accessReviewed===true&&Number.isSafeInteger(s.clock+87000));
  if(o.kind==='location'){
    check(o.seenBy===q.actor&&!o.subject&&!o.consent&&!o.connection);
    return data;
  }
  const u=subject(s,o.subject);
  check(o.kind==='creature'&&o.subject!==q.actor&&u.kind!=='object'&&!u.dead&&u.place===where&&
    distance(at,measured(s,where,u.position))<=10&&Number.isSafeInteger(u.saves?.wis)&&
    Object.hasOwn(familiarity,o.familiarity)&&Object.hasOwn(connections,o.connection)&&
    (o.connection==='none'||o.custody===q.actor&&valid(o.item))&&typeof o.consent==='boolean'&&
    (!o.consent||o.informed===true&&o.willing===true)&&
    !s.scryingLocks?.some(t=>t.actor===q.actor&&t.subject===o.subject&&s.clock<t.until));
  return {...data,subject:o.subject,position:u.position,wis:u.saves.wis,dc:grant(s,q).dc,
    mod:familiarity[o.familiarity]+connections[o.connection],consent:o.consent};
}
function apply(s,c,data,draw,scene){
  const {where,region,at,subject:k}=data;
  if(blocks(s,where,'sensors',at)||Temple.blocks(s,where,'sensor',at)||
    !visible(s,'scrying-sensor','place',where,region))return;
  if(k){
    if(blocks(s,where,'divination',data.position)||
      Temple.blocks(s,where,'divination',data.position)||
      !visible(s,'divination-target','creature',where,region,k))return;
    if(!data.consent){
      const snapshot=structuredClone(s);
      snapshot.units[k].saves.wis+=data.mod;
      const {save}=require('./circle-of-power.cjs').save(snapshot,scene,k,
        {key:'wis',dc:data.dc,cover:0,magical:true,half:false,causes:[]},draw);
      s.last.scryingSave=save;
      if(save.passes){
        (s.scryingLocks??=[]).push({actor:c.actor,subject:k,until:s.clock+86400});
        return;
      }
    }
  }
  s.effects.push({spell:id,caster:c.actor,target:c.actor,rank:c.rank,instance:c.instance,
    concentration:true,start:s.clock,until:s.clock+600,where,region,at,...k?{watched:k}:{}});
}
function observe(s,e){
  sync(s,e);
  const row=s.effects.find(t=>t.spell===id&&t.caster===e.actor&&t.instance===e.instance&&
    Conditions.inTime(s,t)&&!t.suppressed);
  check(row&&e.reviewed===true&&e.atPlace===row.where&&e.region===row.region&&
    Array.isArray(e.facts)&&!s.pending&&!s.interrupt);
  const at=locate(s,subject(s,e.actor).place,e),place=row.where;
  if(row.watched){
    const u=subject(s,row.watched);
    check(u.place===place&&!u.dead&&distance(u.position,at)<=10&&
      (key(row.at)===key(at)||e.pathReviewed===true));
  }else check(key(row.at)===key(at));
  const out=structuredClone(s);out.revision++;
  if(blocks(s,place,'sensors',at,row.at)||Temple.blocks(s,place,'sensor',at)||
    !visible(s,'scrying-sensor','place',place,e.region))return out;
  out.effects[s.effects.indexOf(row)].at=structuredClone(at);
  for(const f of e.facts){
    if(f.actor!==e.actor||f.permitted!==true||f.observed!==true||f.instance!==row.instance||
      f.stamp!==e.stamp||f.revision!==s.revision||!['sight','sound'].includes(f.channel)||
      f.region!==e.region||f.supported!==true||!comprehends(s,e.actor,f,f.channel))continue;
    if(f.medium==='speech'&&(f.kind!=='creature'||f.subject!==f.speaker))continue;
    if(f.kind==='place'){if(f.subject||f.medium)continue}
    else if(!['creature','object'].includes(f.kind)||s.units[f.subject]?.place!==place||
      !visible(s,'scrying-sensor',f.kind,place,e.region,f.subject)||
      blocks(s,place,f.channel,s.units[f.subject].position,at))continue;
    remember(out,e.actor,f.words);
  }
  return out;
}
const base=ceremony({id,level:5,casting:[10,'minute'],range:['point','self',null],
  target:{kind:'self',range:0},duration:['timed','minute',10],seconds:600,focus:true,
  material:'scrying-focus',copper:100000,inspect,apply});
module.exports=Object.freeze({...base,observe});
