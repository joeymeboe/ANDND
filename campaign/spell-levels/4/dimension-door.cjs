'use strict';
// PHB p. 233. Host-only, same approved space. Resolve AFTER the shared
// transaction has authorized and paid. Never reveal occupancy on a preview.
const {land}=require('../../spell-world/space.cjs');
const {distance,graph}=require('../../spell-world/geometry.cjs');
const {dice}=require('../../spell-engine/rolls.cjs');
const {damage}=require('../../spell-engine/attacks.cjs');
const id='dimension-door',level=4;
const check=ok=>{if(!ok)throw Error('Invalid Dimension Door placement.')};
function select(s,q){
  check(q&&s.revision===q.revision&&['hero','ally'].includes(q.actor)&&q.id===id&&
    Number.isInteger(q.rank)&&q.rank>=4&&q.rank<=7&&Array.isArray(q.arrivals));
  const [caster,passenger]=q.arrivals;
  check([1,2].includes(q.arrivals.length)&&caster.id===q.actor);
  const a=s.units[q.actor],place=a.place;
  check(place===q.place&&s.places[place]?.authorized===true&&a.canCarry===true&&
    a.hp>0&&!a.dead&&['visible','described','direction'].includes(q.method));
  const map=graph(s.places[place]);
  for(const x of q.arrivals){
    check(x.id==='hero'||x.id==='ally');
    const pos=x.position;
    check(pos&&[pos.q,pos.r,pos.z??0].every(Number.isSafeInteger));
    map.position(pos);
    check(distance(a.position,pos)<=500);
  }
  if(passenger){
    const b=s.units[passenger.id];
    check(b&&passenger.id!==q.actor&&b.place===place&&b.willing===true&&b.canCarry===true&&b.hp>0&&!b.dead);
    check(Number.isInteger(a.size)&&Number.isInteger(b.size)&&a.size>=b.size);
    check(distance(a.position,b.position)<=5&&distance(caster.position,passenger.position)===5);
  }
  return {place,arrivals:structuredClone(q.arrivals)};
}
function resolve(s,q,draw){
  const {place,arrivals}=select(s,q);
  const {state,arrived,affected}=land(s,q.revision,place,arrivals);
  const events=[];
  if(!arrived){
    const part={type:'force',...dice(draw,6,4)};
    for(const target of affected){
      const event={id:target};
      damage(state,event,part,{},draw);
      events.push(event);
    }
  }
  return {state,arrived,events};
}
module.exports=Object.freeze({id,level,select,resolve});
