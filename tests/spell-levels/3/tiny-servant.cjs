'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {board,cold,p,seats,one,paid,advance}=require('./conjure-animals.cjs');
const {select,ev}=require('./animate-dead.cjs');
const {command,turn,reconcile,revert}=require('../../../campaign/spell-rulings/raised.cjs');
const {damage}=require('../../../campaign/spell-engine/attacks.cjs');
const {traits}=require('../../../campaign/spell-engine/conditions.cjs');
const rule=require('../../../campaign/spell-levels/3/tiny-servant.cjs');
function make(k,rank,n){
  const f=board(rule,k,rank),{geometry:g,state:s,site,proof}=f;
  const origin=s.units[k].position;
  const keys=Array.from({length:n},(_,i)=>{
    const key='object-'+i,position=p(origin.q-1+i%3,origin.r-1+Math.floor(i/3),1);
    s.units[key]={kind:'object',origin:'origin-'+i,place:'garden',position,occupies:false,hp:8,
      size:'tiny',magical:false,attached:false,authorized:true};
    g.observers[k].ids.push(key);g.cells.push(position);site.cells.push(position);
    g.rays.push({from:origin,to:position,clear:true,visible:true,cover:0});
    return key;
  });
  const from=s.units[keys[0]].position;
  site.links.push({from,to:p(from.q,3),feet:5,spread:true,walk:true});
  f.keys=keys;proof.touch=keys.slice();
  return select(f,keys);
}
function checkProfile(u){
  eq([u.form,u.pin,u.type,u.size,u.alignment],['tiny-servant','xge.169','construct','tiny','unaligned']);
  eq([u.hp,u.maxHp,u.ac,u.speed,u.climb,u.initiative],[10,10,15,30,30,3]);
  eq(u.scores,{str:4,dex:16,con:10,int:2,wis:10,cha:1});
  eq(u.senses,{blindsight:60,blindBeyond:true,passive:10});
  eq(u.immune,['poison','psychic']);
  eq(u.conditionImmunities,['blinded','charmed','deafened','exhaustion','frightened','paralyzed','petrified','poisoned']);
  eq(u.slam,{attack:5,reach:5,sides:4,count:1,flat:3,type:'bludgeoning'});
}
function service(f,out){
  const target=f.keys[0],instance=out.raised[target].instance,k=f.q.actor;
  for(const t of f.keys)checkProfile(out.units[t]);
  eq(out.effects.length,f.keys.length);
  const start=command(out,{...ev(out,f),order:'slam'});eq(start.turn.bonus,false);
  assert(f.keys.every(x=>start.raised[x].order==='slam'));
  const a=start.units[target],path=[p(a.position.q,3),p(2,2)];
  const e={...ev(start,f),target,instance,turn:1,complete:true,open:true,path,
    victim:'guardian',cover:0,perceived:true,closed:true};
  const resolve=values=>rule.slam(cold(start),e,(n,i)=>{eq(n,i?4:20);return values[i]});
  const crit=resolve([20,1,4]);eq(crit,resolve([20,1,4]));
  eq(crit.units.guardian.hp,57);eq(crit.lastRaisedTurn.strike.attack.mod,5);
  eq(crit.units[target].remaining,20);eq(crit.turn,start.turn);
  eq(resolve([1]).units.guardian.hp,65);eq(resolve([18,3]).units.guardian.hp,59);
  assert.throws(()=>rule.slam(crit,{...e,revision:crit.revision},assert.fail));
  for(const change of [{closed:false},{perceived:false},{path:[]},{cover:8}])
    assert.throws(()=>rule.slam(start,{...e,...change},assert.fail));
  eq(turn(crit,{...e,revision:crit.revision,turn:2,path:[]}).lastRaisedTurn.order,'defend');
  const near=cold(out),u=near.units[k];
  near.units[target].position=p(u.position.q+24,u.position.r);
  near.places.garden.cells.push({...near.units[target].position},p(u.position.q+25,u.position.r));
  eq(command(near,ev(near,f,[target])).turn.bonus,false);
  near.units[target].position.q++;assert.throws(()=>command(near,ev(near,f,[target])));
  const hurt=cold(crit);
  for(const type of ['poison','psychic'])damage(hurt,{id:target},{type,sum:25},{},assert.fail);
  eq(hurt.units[target].hp,10);
  hurt.units[target].conditions.push({kind:'paralyzed',id:'test'});assert(traits(hurt,target).canAct);
  const hit={id:target};damage(hurt,hit,{type:'bludgeoning',sum:13},{},assert.fail);
  eq(hurt.units[target].hp,0);assert.throws(()=>reconcile(hurt));
  const restored=reconcile(hurt,{[target]:{instance,reviewed:true,overflow:hit.delta.damage-10}});
  eq(restored.units[target].hp,5);eq(restored.units[target].position,p(2,2));
  eq(restored.effects.length,f.keys.length-1);
  advance(crit,28799);assert(reconcile(crit).raised[target]);
  advance(crit,1);const expired=reconcile(crit);
  assert(!expired.raised);eq(expired.effects,[]);
  eq(expired.units[target],{...f.state.units[target],position:p(2,2)});
  assert.throws(()=>command(expired,ev(expired,f)));
}
function run(){
  const records=[];
  for(const k of seats)for(const rank of one(rule.id).castRanks){
    const n=1+2*(rank-3);eq(rule.capacity(rank,'animate'),n);
    assert.throws(()=>rule.capacity(rank,'reassert'));
    const f=make(k,rank,n),{state:s,q,engine,keys}=f;
    const before=cold(s);
    const out=paid(f,60);service(f,out);
    const override=cold(s);override.servantSheet={hp:500,ac:90};
    eq(engine.quote(override,q),engine.quote(s,q));
    const o=x=>x.units[keys[0]],refuse=x=>assert.throws(()=>engine.quote(x,q));
    for(const edit of [x=>o(x).size='small',x=>o(x).magical=true,x=>o(x).attached=true,x=>o(x).carriedBy=f.other,
      x=>o(x).destroyed=true,x=>x.casters[k].grants=[]]){
      const bad=cold(s);edit(bad);refuse(bad);
    }
    f.proof.touch.shift();refuse(s);f.proof.touch.unshift(keys[0]);
    select(f,[...keys,keys[0]]);refuse(s);
    const location={position:p(1,1),place:'garden'},original=o(s);
    for(const overflow of [0,3,8,11]){
      const out=revert(original,location,overflow);
      eq(out.origin,original.origin);eq(out.position,location.position);
      eq(out.hp,Math.max(8-overflow,0));eq(!!out.destroyed,overflow>=8);
      eq(revert(cold(original),location,overflow),out);
    }
    assert.throws(()=>revert(original,location,-1));eq(s,before);
    records.push([k,rank,'field','animate',n]);
  }
  return {id:rule.id,records,profile:'xge.169',overflow:[0,3,8,11],hit:[0,6,8],service:28800};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
