'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {fixture,advance,cold,p,seats,one,noRoll}=require('./plant-growth.cjs');
const {key,distance}=require('../../../campaign/spell-world/geometry.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const Focus=require('../../../campaign/spell-focus.cjs');
const Summons=require('../../../campaign/spell-rulings/summons.cjs');
const rule=require('../../../campaign/spell-levels/3/conjure-animals.cjs');
const modes=['board','room','field'];
function mm(species,page,type,cr,ac,hp,speed,initiative,width=1){
  return {reviewed:true,species,source:'mm',page,pin:'mm.'+page+'.'+species,
    allowed:[],type,cr,ac,hp,speed,initiative,width};
}
function board(rule,k,rank,context='field'){
  const f=fixture(rule,k,rank,context),{geometry:g,site,state:s}=f;
  if(context!=='board'){
    const cells=Array.from({length:36},(_,i)=>p(i%6,Math.floor(i/6)));
    g.cells=cells;g.observers.hero.cells=cells;g.observers.ally.cells=cells;
    g.rays=cells.flatMap(from=>cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
    site.cells=cold(cells);site.links=cells.flatMap(from=>cells.filter(to=>distance(from,to)===5)
      .map(to=>({from,to,feet:5,spread:true,walk:true})));
  }
  s.walls={};
  const scene=f.scene(s,k),origin=s.units[k].position;
  const busy=[...Object.values(s.units),...g.objects].map(x=>key(x.position));
  f.open=site.cells.filter(cell=>!busy.includes(key(cell))&&scene.knownPoint(k,cell)&&scene.ray(origin,cell).visible);
  s.summonSheets={
    pony:{...mm('pony',335,'beast',1/8,10,11,40,0),allowed:['conjure-animals','conjure-fey']},
    sprite:{...mm('sprite',283,'fey',1/4,15,2,10,4),allowed:['conjure-fey']},
    manes:{...mm('manes',60,'fiend',1/8,9,9,20,-1),demon:true,allowed:['summon-lesser-demons']},
    steed:{...mm('riding-horse',336,'beast',1/4,10,13,60,0,2),allowed:['phantom-steed']}};
  return f;
}
function paid(f,seconds=0,values=[]){
  const {q,scene,state:s,local,engine}=f,k=q.actor,pool='slot-'+q.rank;
  const before=cold(s),log=segment(library,scene,s,[local]),quote=engine.quote(s,q);
  eq(quote.seconds,seconds);
  const cmd={kind:'confirm',choice:q,quote,replace:quote.replace};
  let i=0;
  function roll(sides){const [n,value]=values[i++];eq(sides,n);return value}
  let receipt=log.append(log.begin(),cmd,roll);
  if(seconds){
    eq(receipt.state.casters,s.casters);
    const elapse=(x,t,interrupt=false)=>log.append(x,{kind:'elapsed',revision:x.state.revision,
      seconds:t,interrupt},roll);
    const almost=elapse(receipt,seconds-1);eq(almost.state.casters,s.casters);
    const stopped=elapse(almost,0,true);
    eq(stopped.state.casters,s.casters);assert(!stopped.state.summons);
    const bad=cold(almost.state);bad.places.garden.authorized=false;
    assert.throws(()=>engine.progress(bad,bad.revision,1,false,noRoll));
    receipt=elapse(cold(almost),1);
  }
  eq(i,values.length);
  const out=log.restore(cold(receipt));
  eq(out,receipt.state);eq(s,before);eq(out.last.local.id,q.id);
  eq(out.casters[k].pools[pool].remaining,s.casters[k].pools[pool].remaining-Number(q.mode!=='ritual'));
  eq(out.casters[k].components,s.casters[k].components);
  assert.throws(()=>log.append(receipt,cmd,noRoll));
  return out;
}
function veto(f,values){
  const {state:s,q,scene,other,local}=f;
  const before=cold(s);
  const {earned}=require('../../dm-spell-earned.cjs');
  before.casters[other]=cold(earned(other,'counterspell').caster);
  before.casters[other].components={...s.casters[q.actor].components,items:[]};
  before.counterOffers={[other]:[q.actor]};
  const e=create(library,scene,[local,counter]);
  const held=e.commit(before,q,e.quote(before,q),null,noRoll),offers=e.offers(held);
  const stopped=e.respond(cold(held),offers.find(x=>x.approval?.rank===3),noRoll);
  eq(stopped.units,s.units);assert(!stopped.summons&&stopped.last.countered);
  let i=0;
  const passed=e.respond(cold(held),offers.at(-1),n=>{const [s,v]=values[i++];eq(n,s);return v});
  eq(i,values.length);assert(passed.summons);
}
function ev(s,extra={}){
  const {group,instance}=s.last.local;
  return {actor:s.summons[group].caster,stamp:s.sceneStamp,revision:s.revision,group,instance,reviewed:true,...extra};
}
function release(s,reason){
  const {actor,instance,revision,group}=ev(s);
  const stage=Focus.resolve(s,{actor,instance,revision,reason:'release'},noRoll);
  return Summons.reconcile(stage,reason?{[group]:reason}:{});
}
function setup(k,rank,m,base=1){
  const f=board(rule,k,rank,m),count=base*(rank>=7?3:rank>=5?2:1);
  Object.assign(f.proof,{profile:'pony',base,positions:f.open.slice(0,count)});
  return f;
}
function run(){
  const records=[];
  for(const k of seats)for(const rank of one(rule.id).castRanks)for(const mode of modes){
    const f=setup(k,rank,mode),draws=[[20,12]],out=paid(f,0,draws);
    const g=out.summons[ev(out).group],target=g.members[0];
    eq(g.initiative,12);eq(g.members.length,f.proof.positions.length);eq(out.units[target].hp,11);
    assert(out.units[target].alsoFey);eq(out.units[target].type,'beast');
    const evt=ev(out,{order:'guard',targets:[target],heard:[target],verbal:true});
    const ordered=Summons.command(cold(out),evt);eq(ordered.turn,out.turn);
    assert.throws(()=>Summons.command(ordered,evt));
    const turn=ev(ordered,{target,round:1,initiative:12,open:true});
    const spent=Summons.turn(ordered,turn);eq(spent.lastSummonTurn.order,'guard');eq(spent.turn,out.turn);
    assert.throws(()=>Summons.turn(spent,ev(spent,{target,round:1,initiative:12})));
    eq(Summons.turn(out,ev(out,{target,round:1,initiative:12})).lastSummonTurn.order,'defend');
    eq(release(out).units,f.state.units);
    if(rank===3&&mode==='field'){
      veto(f,draws);
      const moved=Summons.turn(ordered,{...turn,path:[p(1,0)]});eq(moved.units[target].remaining,35);
      assert.throws(()=>Summons.turn(ordered,{...turn,path:[p(3,1)]}));
    }
    records.push([k,rank,mode,'group']);
  }
  for(const k of seats){
    for(const base of [2,4,8]){
      const f=setup(k,7,'field',base),out=paid(f,0,[[20,18]]);
      const g=out.summons[ev(out).group];eq(g.members.length,base*3);
      out.units[g.members[0]].hp=0;const less=Summons.reconcile(out);
      eq(Object.keys(less.units).length,3+base*3-1);
      advance(less,3600);eq(Summons.reconcile(less).units,f.state.units);
    }
    const {state:s,engine,q,proof}=setup(k,3,'field',8);
    for(const edit of [x=>x.summonSheets.pony.cr=1/2,x=>x.summonSheets.pony.reviewed=false,
      x=>x.units.guardian.position=p(0,0),x=>x.casters[k].grants=[]]){
      const bad=cold(s);edit(bad);assert.throws(()=>engine.quote(bad,q));
    }
    proof.positions[1]=proof.positions[0];assert.throws(()=>engine.quote(s,q));
  }
  return {id:rule.id,records,extraTiers:6,maxGroup:24};
}
module.exports={run,board,ev,paid,veto,release,advance,cold,seats,one,p,modes,Summons};
if(require.main===module)console.log(JSON.stringify(run()));
