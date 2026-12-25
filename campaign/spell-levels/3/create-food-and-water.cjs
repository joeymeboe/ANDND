// PHB 2014 p. 229. Integer pounds and gallons in this host fixture.
// Creation never creates a container or moves one to another inventory.
'use strict';
const {check,begin,choice,subject,sync}=require('../../spell-rulings/host.cjs');
const {key,distance}=require('../../spell-world/geometry.cjs');
const id='create-food-and-water',level=3;
function apply(s,e,plan){
  const next=begin(s,e,id,level,0,0),a=subject(next,e.actor);
  check(plan.stamp===e.stamp&&plan.actor===e.actor&&plan.revision===e.revision&&Array.isArray(plan.portions));
  let food=0,water=0;
  const portions=plan.portions.map(({site,kind,amount})=>{
    const where=choice(next.stores,site);
    check(where.place===a.place&&where.access?.includes(e.actor)&&where.clear===true&&
      distance(a.position,where.position)<=30&&Number.isSafeInteger(amount)&&amount>0&&
      ['food','water'].includes(kind)&&['ground','container'].includes(where.kind));
    if(where.kind==='container'){
      check(where.accepts===kind&&Number.isSafeInteger(where.free)&&where.free>=amount);
      where.free-=amount;
    }
    if(kind==='food')food+=amount;else water+=amount;
    return {site,kind,amount,...(kind==='food'?{spoils:s.clock+86400}:{})};
  });
  check(food===45&&water===30);
  (next.provisions??={})[e.instance]=portions;
  return next;
}
function remove(s,e){
  sync(s,e);
  const next=structuredClone(s),portions=choice(next.provisions,e.instance);
  check(Number.isInteger(e.index)&&e.index>=0&&e.index<portions.length&&Number.isSafeInteger(e.amount)&&e.amount>0);
  const row=portions[e.index],site=choice(next.stores,row.site),u=subject(next,e.actor);
  check(site.place===u.place&&site.access.includes(e.actor)&&distance(u.position,site.position)<=5&&
    (site.kind!=='container'||site.carriedBy===null||site.carriedBy===e.actor)&&e.amount<=row.amount);
  if(e.kind==='consume'){
    check(row.kind==='water'||s.clock<row.spoils);
  }else if(e.kind==='transfer'){
    const dest=choice(next.stores,e.destination);
    check(dest!==site&&dest.kind==='container'&&dest.place===u.place&&dest.access.includes(e.actor)&&
      distance(dest.position,u.position)<=5&&dest.accepts===row.kind&&dest.free>=e.amount&&
      (dest.carriedBy===null||dest.carriedBy===e.actor));
    dest.free-=e.amount;
    portions.push({...row,site:e.destination,amount:e.amount});
  }else check(e.kind==='discard');
  if(site.kind==='container')site.free+=e.amount;
  row.amount-=e.amount;
  next.revision++;return next;
}
function contents(s,actor){
  const unit=subject(s,actor);
  return Object.values(s.provisions??{}).flat().flatMap(row=>{
    const site=choice(s.stores,row.site);
    if(!row.amount||unit.place!==site.place||!site.access.includes(actor)||
      !site.viewers?.includes(actor)||key(site.position)!==key(unit.position)&&distance(unit.position,site.position)>5)return [];
    return [{kind:row.kind,amount:row.amount,spoiled:row.kind==='food'&&s.clock>=row.spoils}];
  });
}
module.exports={id,level,apply,remove,contents};
