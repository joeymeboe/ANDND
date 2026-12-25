'use strict';
// SCC 38. Damage choices and the recipient's voluntary Hit Dice are
// independent. Apply the caster's ability modifier once to the whole roll.
const {isDeepStrictEqual:equal}=require('node:util');
const {instant,named,World,creature,check,dice}=require('../../dm-spell-instant.cjs');
const {subject,valid}=require('../../spell-rulings/host.cjs');
const {hit}=require('../../spell-rulings/bursts.cjs');
const {measured}=require('../4/aura-of-life.cjs');
const {key}=require('../../spell-world/geometry.cjs');
const Support=require('../../spell-support.cjs');
const Beacon=require('../3/beacon-of-hope.cjs');
const id='wither-and-bloom',level=2,integer=Number.isSafeInteger;
const target={kind:'point',range:60,sight:false,area:{shape:'sphere',size:10}};
function measure(s,q,scene){
  const a=named(s,q),{harm,healing,place}=a,site=s.places[place];
  check(place===scene.id&&subject(s,q.actor).place===place&&measured(s,scene,q.actor).kind==='creature'&&
    site?.authorized===true&&site.vegetationComplete===true&&Array.isArray(harm)&&
    new Set(harm).size===harm.length&&equal(q.targets,[...new Set(healing===null?harm:[...harm,healing.target])]));
  const {result,point}=World.bind(scene,q.actor,target,[],a.center);
  for(const k of q.targets){
    check(result.ids.includes(k)&&scene.known(q.actor,k)===true&&measured(s,scene,k).kind==='creature');
    const u=creature(s,k,harm.includes(k)?'con':null);
    check(u.place===place&&(u.width??1)===1);
  }
  const cells=new Set(result.cells.map(key)),patches=[];
  for(const [k,v] of Object.entries(site.vegetation??{})){
    check(valid(k)&&typeof v.normal==='boolean'&&site.cells.some(p=>key(p)===key(v.at)));
    if(v.normal&&cells.has(key(v.at)))patches.push({k,at:v.at});
  }
  let bloom=null;
  if(healing!==null){
    const {target:k,count,approved}=healing,pool=s.units[k].hitDice,p=s.casters[q.actor];
    const grant=p.grants.find(g=>g.id===id&&g.provider===q.provider&&g.rank===q.rank&&g.mode===q.mode);
    check(approved===true&&integer(count)&&count>=1&&count<=q.rank-1&&
      [4,6,8,10,12,20].includes(pool?.sides)&&integer(pool.remaining)&&integer(pool.total)&&
      pool.total>=pool.remaining&&pool.remaining>=count&&grant.provider==='class'&&integer(grant.attack-p.proficiency));
    bloom={target:k,count,pool,modifier:grant.attack-p.proficiency};
  }
  return {place,point,patches,harm,bloom,positions:q.targets.map(k=>s.units[k].position)};
}
function apply(s,c,m,dc,draw,scene){
  const events=hit(s,c,m.harm.map(id=>({id,cover:0})),'con','necrotic',c.rank,6,dc,draw,scene);
  for(const {k} of m.patches)s.places[m.place].vegetation[k].withered=true;
  if(m.bloom){
    const {target:k,count,pool,modifier}=m.bloom,u=s.units[k];
    if(u.dead)events.push({id:k,skipped:'dead'});
    else{
      check(equal(pool,u.hitDice));
      u.hitDice.remaining-=count;
      const roll=dice(draw,pool.sides,count,modifier);
      const amount=Beacon.amount(s,k,roll.sum,pool.sides*count+modifier);
      events.push({id:k,spent:count,roll,healed:Support.restore(s,k,amount)});
    }
  }
  return events;
}
module.exports=Object.freeze(instant({id,level,target:{kind:'local',range:60},components:'VSM',material:'withered-vine',type:'necrotic',
  subjects:m=>m.harm,measure,apply}));
