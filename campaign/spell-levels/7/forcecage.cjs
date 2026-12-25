'use strict';
// PHB 243. A measured, axis-aligned cube. Derive each wall from the
// current effect so neither suppression nor expiry leaves a map edit.
const {action}=require('../5/destructive-wave.cjs');
const {named}=require('../../dm-spell-instant.cjs');
const {frame,unit,coords,World,Conditions,check,integer,key,step,shift,save}=require('../../dm-spell-containment.cjs');
const {sync}=require('../../spell-rulings/host.cjs');
const {ledger}=require('../shared/bonus.cjs');
const Space=require('../../spell-world/space.cjs');
const Links=require('../../spell-engine/links.cjs');
const id='forcecage';
const axes=['q','r','z'];
// Width and height are in grid cells. No unreviewed squeeze or rounding
// of a partially enclosed creature into a wholly enclosed one.
function relation(c,p,width=1,height=width){
  const from=coords(p);
  check([width,height].every(n=>integer(n)&&n>0&&n<=4)&&axes.every(k=>integer(from[k])));
  let inside=true;
  for(const axis of axes){
    const lo=from[axis],hi=lo+(axis==='z'?height:width),edge=c.origin[axis],end=edge+c.feet/5;
    if(hi<=edge||lo>=end)return 'out';
    if(lo<edge||hi>end)inside=false;
  }
  return inside?'in':'cut';
}
const occupied=(c,u,p=u.position)=>relation(c,p,u.width,u.heightCells);
function live(s,place){
  return s.effects.filter(r=>r.spell===id&&!r.suppressed&&Conditions.inTime(s,r)&&
    (r.place===place||r.ethereal===place));
}
function edges(s,c,place){
  const cuts=new Map();
  for(const {from,to} of s.places[place].links){
    if(relation(c,from)===relation(c,to))continue;
    cuts.set([key(from),key(to)].sort().join('>'),[from,to]);
  }
  return [...cuts.values()];
}
// Transient world for Space.restricted(). The host still adjudicates a
// cage's half-inch gaps for noncreature projectiles and line of effect.
function project(s,place){
  let out=s;
  for(const c of live(s,place)){
    const boundary=edges(s,c,place),solid=c.shape==='box';
    if(!boundary.length)continue;
    out=Space.wall(out,s.revision,'forcecage-'+c.instance,{place,edges:boundary,walk:true,spread:solid,ray:solid});
    out.revision=s.revision;
  }
  return out;
}
function measure(s,q,scene){
  const a=named(s,q),{place,shape,feet,pushes}=a;
  check(!q.targets.length&&a.surveyed===true&&a.contactFree===true&&Array.isArray(pushes)&&
    ['box','cage'].includes(shape)&&integer(feet)&&feet>=5&&feet%5===0&&feet<=(shape==='box'?10:20)&&
    !s.pendingContacts&&!s.pendingFall&&!s.spellPath);
  const map=frame(s,scene,place);
  unit(s,scene,place,q.actor);
  const {point:origin,positions}=World.bind(scene,q.actor,{kind:'point',range:100,sight:false},[],a.origin);
  const cage={place,origin,shape,feet,ethereal:s.places[place].ethereal??null};
  for(let i=0;i<feet/5;i++)for(let j=0;j<feet/5;j++)
    map.position({...origin,q:origin.q+i,r:origin.r+j});
  check(!live(s,place).length&&edges(s,cage,place).length);
  const trapped=[],arrivals=[];
  for(const [k,u] of Object.entries(s.units)){
    if(u.place!==place||u.kind==='object'||u.occupies===false||u.dead)continue;
    const side=occupied(cage,u);
    if(side==='out')continue;
    unit(s,scene,place,k);
    if(side==='in'){trapped.push(k);continue}
    const path=pushes.find(p=>p.id===k)?.path;
    check(Array.isArray(path)&&path.length>=1&&path.length<=4);
    let p=u.position;
    const dq=path[0].q-p.q,dr=path[0].r-p.r;
    check(Math.abs(dq)+Math.abs(dr)===1);
    for(const cell of path){
      const to=map.position(cell);
      check(occupied(cage,u,p)==='cut'&&to.q===p.q+dq&&to.r===p.r+dr&&
        step(s,map,place,p,to,u.width)&&Space.land(s,s.revision,place,[{id:k,position:to}]).arrived);
      p=to;
    }
    check(occupied(cage,u,p)==='out');
    arrivals.push({id:k,position:coords(p)});
  }
  check(arrivals.length===pushes.length&&(!arrivals.length||Space.land(s,s.revision,place,arrivals).arrived));
  return {cage,positions,trapped,arrivals};
}
function apply(s,c,result,draw,link){
  const {cage,trapped,arrivals}=result.detail;
  shift(s,cage.place,arrivals);
  Object.assign(link,cage,{dc:result.dc,escapeSerial:0});
  return [{trapped,arrivals}];
}
// Only after the travel owner has charged a distinct attempt. Success
// permits that owner to continue its checks, never authorizes a landing.
function escape(s,e,scene,draw){
  sync(s,e);
  const {actor,place,instance}=e;
  const c=live(s,place).find(t=>t.instance===instance);
  check(c&&e.reviewed===true&&e.paid===true&&integer(e.serial)&&e.serial>c.escapeSerial&&
    ['teleport','planar'].includes(e.kind)&&!s.turn.prompt&&!s.focusSave&&!s.interrupt&&
    !s.review&&!s.pending&&!s.pendingFall&&!s.pendingContacts);
  frame(s,scene,place);
  const u=unit(s,scene,place,actor);
  check(u.kind!=='object'&&occupied(c,u)==='in');
  const next=structuredClone(s),{die,rolls}=ledger(draw);
  live(next,place).find(t=>t.instance===instance).escapeSerial=e.serial;
  const roll=save(next,scene,actor,'cha',c.dc,0,die);
  next.lastEscape={actor,instance,serial:e.serial,kind:e.kind,save:roll,allowed:roll.passes,rolls};
  next.revision++;
  return Links.reconcile(s,next);
}
module.exports=Object.freeze({...action({id,level:7,components:'VSM',range:['point','feet',100],
  duration:['timed','hour',1],seconds:3600,target:{kind:'local'},material:{id:'ruby-dust',minCopper:150000},
  measure,apply}),project,escape});
