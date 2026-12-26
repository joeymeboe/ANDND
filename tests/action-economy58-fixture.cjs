'use strict';
// Build a disposable fight using the measured occurrence and actual class builds.
// No imported play, grants, player turn records or unreviewed board cells.
const assert=require('node:assert/strict');
const api=id=>require(require('node:path').resolve('campaign',id+'.cjs'));
const {Characters:C}=api('game-runtime'),K=C.house43.creator;
const P=api('encounter-placement'),B=api('dm-house-battle43'),E=api('dm-house-events43');
const {x,world}=api('combat-space').read();
const risk=api('dm-house-incidents43').bind(x,world,undefined,true);
function grow(actor){
 for(let level=2;level<=5;level++){
  actor=C.growth.apply(actor,{level,picks:C.house43.level(actor,level).picks},
    {level:level-1,queue:[{level,cause:'fixture',actor:actor.id}]});
 }
 return actor;
}
function list(s){
 const result=[];
 risk.options(s,(op,key,label,verb)=>result.push({op,key,label,verb}));
 return result;
}
function step(s,choice,modern=false){
 assert(choice&&list(s).some(c=>require('node:util').isDeepStrictEqual(c,choice)),'unoffered command');
 const rows=[];
 risk.perform(s,choice,rows,modern);
 return rows;
}
function fixture(recipient='pugilist',seed=17){
 const partyBuild=K.party(K.adjust({...K.defaults('mystic'),picks:{'mystic-order':['exorcist'],
  'mystic-disciplines':['exp-mastery-of-time']}}),{...K.defaults(recipient),name:'Ember'});
 const base=E.start(x,{play:'6'.repeat(32),seed,partyBuild});
 base.grouped=true;base.following=true;
 for(const k of ['hero','ally'])base.sheets[k]=grow(base.sheets[k]);
 const spec=P.inventory().find(r=>!r.reason&&/shrine/i.test(x.rules.rooms[r.place]?.name)&&r.count>1);
 assert(spec,'Need a measured Shrine occurrence');
 const {place,id,slot}=spec,p=x.profiles.profiles[id];
 const cells=spec.cells;
 assert(cells?.length);
 // Select a legal adjacent pair with melee in reach. Both turns are in
 // the same measured fight. Initiative order is a controlled test input.
 for(const target of cells)for(const caster of cells){
  if(caster===target||Math.max(...caster.map((n,i)=>Math.abs(n-target[i])))!==1)continue;
  const s=structuredClone(base);
  for(const [k,position] of [['hero',caster],['ally',target]])
    Object.assign(s.members[k],{place,position,light:{kind:'test',until:600},cells:[position],seen:[place],visited:[place]});
  const f=s.fight={id,slot,place,party:['hero','ally'],lead:'hero',hp:Array(p.count).fill(p.hp),returnable:true};
  if(!P.begin(s,f,p))continue;
  B.create(s,f,p);f.order=['hero','ally','enemies'];f.index=0;
  const T=api('encounter-turns');
  if(!T.sees(s,'hero','ally')||!f.hp.some((v,i)=>T.feet(s,'ally',i)===5&&T.visible(s,'ally',i)))continue;
  return s;
 }
 throw Error('No suitable protected positions');
}
module.exports={api,fixture,list,step,risk};
