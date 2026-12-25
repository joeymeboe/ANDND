'use strict';
const assert=require('node:assert/strict'),eq=assert.deepStrictEqual;
const {createHash}=require('node:crypto');
const {fixture,advance,cold,p,seats,one,noRoll}=require('../3/plant-growth.cjs');
const {grant}=require('../../spell-world/authority.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const Counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const Conditions=require('../../../campaign/spell-engine/conditions.cjs');
const Timing=require('../../../game/spell-timing.js');
const Path=require('../../../campaign/spell-world/path.cjs');
const rule=require('../../../campaign/spell-levels/5/transmute-rock.cjs');
const soften='rock-to-mud',harden='mud-to-rock';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const die=value=>sides=>{eq(sides,20);return value};
function setup(k,rank,context,mode,ceiling=false){
  const f=fixture(rule,k,rank,context),{state:s,q,proof:o,site,other,geometry:g}=f;
  const place=g.id;
  g.objects=[];
  s.places={[place]:site};s.walls={};
  for(const u of Object.values(s.units))Object.assign(u,{place,saves:{dex:0,str:0},checks:{str:3},remaining:60});
  const layer=ceiling?'ceiling':'ground';
  Object.assign(o,{place,mode,layer,complete:true,stable:true,tiles:['west','east'],contacts:{[other]:true,guardian:true}});
  if(mode===harden)o.surfaces={
    [other]:{reviewed:true,safe:true,unoccupied:true,at:p(2,4)},
    guardian:{reviewed:true,safe:true,unoccupied:true,at:p(3,2)}};
  site.terrainMeasured=true;site.rockSurvey={};
  for(const [name,who] of [['west',other],['east','guardian']]){
    const at=s.units[who].position;
    const tile=site.rockSurvey[name]={at:{...at},layer,depth:name==='west'?5:10,reviewed:true,
      nonmagical:true,material:mode===soften?'rock':name==='west'?'mud':'quicksand'};
    if(ceiling){
      const top={...at,z:1};
      Object.assign(tile,{at:top,safeFall:true,fallsTo:{...at}});
      g.cells.push(top);site.cells.push({...top});
      g.rays.push({from:s.units[k].position,to:top,clear:true,visible:true,cover:0},
        {from:top,to:at,clear:true,visible:true,cover:0});
    }
  }
  return f;
}
function event(s,k,extra={}){
  const src=s.effects.find(x=>x.rock);
  return {revision:s.revision,stamp:s.sceneStamp,turn:s.turnNo,actor:k,caster:src.caster,
    instance:src.instance,reviewed:true,grounded:true,open:true,...extra};
}
function paid(f,ceiling=false){
  const {state:s,q,engine,local,scene}=f,k=q.actor,before=cold(s),slot='slot-'+q.rank;
  const quote=engine.quote(s,q);eq(quote,engine.quote(cold(s),q));eq(s,before);
  assert(!JSON.stringify(quote).includes('guardian'));
  const stale=cold(s);stale.places[f.proof.place].rockSurvey.west.depth--;
  assert.throws(()=>engine.commit(stale,q,quote,null,noRoll));
  const log=segment(library,scene,s,[local]),cmd={kind:'confirm',choice:q,quote,replace:null};
  let saves=0;
  const draw=sides=>{if(sides===8){assert(ceiling);return 3}eq(sides,20);return saves++?20:1};
  const journal=log.append(log.begin(),cmd,draw),out=log.restore(cold(journal));eq(out,journal.state);
  eq(out.last.rolls.length,ceiling?6:2);eq(saves,2);eq(out.last.local.id,rule.id);
  eq(out.casters[k].pools[slot].remaining,s.casters[k].pools[slot].remaining-1);
  eq(out.casters[k].components,s.casters[k].components);eq(out.turn.actions,0);
  eq(s,before);assert.throws(()=>log.append(journal,cmd,noRoll));
  return {out,hash:digest(journal)};
}
function counters(f){
  const {q,other,local,scene}=f,s=cold(f.state);
  s.counterOffers={[other]:[q.actor]};s.casters[other]=grant(other,'counterspell');
  const engine=create(library,scene,[local,Counter]);
  const held=engine.commit(s,q,engine.quote(s,q),null,noRoll);
  const choices=engine.offers(held);
  const veto=choices.find(x=>x.approval?.rank===5);
  const stopped=engine.respond(cold(held),veto,noRoll);eq(stopped.effects,[]);eq(stopped.areas,{});
  eq(stopped.units,s.units);assert(stopped.last.countered);
  eq(stopped.casters[other].pools['slot-5'].remaining,s.casters[other].pools['slot-5'].remaining-1);
  const passed=engine.respond(cold(held),choices.at(-1),die(1));
  eq(passed.last.local.id,rule.id);eq(passed.last.rolls.length,2);
}
function turn(s,k){
  const x=cold(s);x.turn=Timing.next(x.turn,k);x.turnNo++;x.revision++;x.units[k].remaining=60;return x;
}
const restrained=(s,k)=>Conditions.list(s,k).some(x=>x.kind==='restrained');
function verifyMud(f,out){
  const k=f.other,home=out.units[k].position;
  const step=(x,to,draw=noRoll)=>rule.step(x,event(x,k,{to}),f.scene(x,k),draw);
  const pull=x=>rule.pullFree(x,event(x,k));
  const a=turn(out,k);
  assert(restrained(a,k)&&!restrained(a,'guardian'));
  assert.throws(()=>step(a,p(2,4)));
  const cleared=pull(a);eq(cleared.turn.actions,0);assert(!restrained(cleared,k));
  assert.throws(()=>pull(cleared));
  const outside=step(cleared,p(2,4));eq(outside.units[k].remaining,55);
  const pushed=turn(outside,f.q.actor);
  const queued=Path.run(pushed,pushed.places[f.proof.place],{subject:k,kind:'forced',path:[home],feet:5,
    revision:pushed.revision}).world;
  const contact=event(queued,k);
  const settled=rule.contact(cold(queued),contact,f.scene(queued,k),die(1));
  assert(restrained(settled,k));eq(settled.units[k].remaining,55);assert(!settled.pendingContacts);
  assert.throws(()=>rule.contact(settled,contact,f.scene(settled,k),noRoll));
  const short=cold(outside);short.units[k].remaining=19;assert.throws(()=>step(short,home));
  const sunk=step(outside,home,die(1));eq(sunk.units[k].remaining,35);assert(restrained(sunk,k));
  eq(step(cold(outside),home,die(1)),sunk);
  const freed=pull(turn(sunk,k)),pass=step(step(freed,p(2,4)),home,die(20));
  const again=step(step(pass,p(2,4)),home);
  eq(again.units[k].remaining,10);assert(!restrained(again,k));
  const finish=x=>rule.endTurn(x,event(x,k),f.scene(x,k),die(1));
  const stuck=finish(again);assert(restrained(stuck,k));assert.throws(()=>finish(stuck));
  const until=turn(stuck,k);const other={kind:'restrained',id:'other-source'};
  until.units[k].conditions.push(other);eq(Conditions.list(pull(until),k),[other]);
}
function verifyStone(f,out){
  const k=f.other,helper=f.q.actor,cell=f.proof.surfaces.guardian.at;
  eq(out.units.guardian.position,cell);assert(restrained(out,k)&&!restrained(out,'guardian'));
  const force=(s,who,roll)=>rule.breakRock(s,event(s,who,{method:'force',target:k,accessible:true,safe:true}),die(roll));
  const try1=force(turn(out,k),k,16);eq(try1.lastRock.check.total,19);assert(restrained(try1,k));
  assert.throws(()=>force(try1,k,17));
  const try2=force(turn(try1,helper),helper,17);eq(try2.lastRock.check.total,20);assert(!restrained(try2,k));
  const far=turn(out,helper);far.units[helper].position=p(3,1);assert.throws(()=>force(far,helper,20));
  const shell=x=>x.effects.find(r=>r.target===k&&r.shell);
  const impact=(x,type,amount,total=15)=>{
    const s=turn(x,helper);
    const hit={reviewed:true,closed:true,actor:helper,stamp:s.sceneStamp,revision:s.revision,
      conditionId:shell(s).conditionId,total,amount,miss:false,type};
    const e=event(s,helper,{method:'impact',impact:hit,accessible:true,safe:true,target:k});
    const next=rule.breakRock(cold(s),e,noRoll);
    assert.throws(()=>rule.breakRock(next,e,noRoll));return next;
  };
  const immune=impact(impact(out,'poison',30),'psychic',30);eq(shell(immune).shell.hp,25);
  eq(shell(impact(immune,'force',25,14)).shell.hp,25);
  const chipped=impact(immune,'bludgeoning',24);eq(shell(chipped).shell.hp,1);
  assert(!restrained(impact(chipped,'force',1),k));eq(chipped.units[k].hp,65);
}
function run(){
  const records=[];
  for(const k of seats)for(const rank of one(rule.id).castRanks)for(const context of ['board','room','field']){
    for(const mode of [soften,harden]){
      const f=setup(k,rank,context,mode),{out,hash}=paid(f),place=f.proof.place;
      if(mode===soften)verifyMud(f,out);else verifyStone(f,out);
      eq(rule.terrain(out,place,'west').material,mode===soften?'mud':'soft-stone');
      advance(out,86400);assert(restrained(out,f.other));
      const remove=event(out,k,{safe:true,dispelled:true});
      assert.throws(()=>rule.remove(out,{...remove,safe:false}));
      const back=rule.remove(cold(out),remove);eq(back.effects,[]);eq(back.areas,{});
      eq(rule.terrain(back,place,'east').material,mode===soften?'rock':'quicksand');
      assert.throws(()=>rule.remove(back,remove));
      if(context==='field'&&rank===5)counters(f);
      records.push([k,rank,context,mode,hash]);
    }
    if(context==='board')continue;
    const f=setup(k,rank,context,soften,true),{out,hash}=paid(f,true);
    eq(out.units[f.other].hp,53);eq(out.units.guardian.hp,59);eq(out.areas,{});
    const terrain=rule.terrain(out,f.proof.place,'west');eq(terrain.at,f.state.units[f.other].position);
    eq(terrain.depth,5);eq(terrain.material,'mud');
    records.push([k,rank,context,'ceiling',hash]);
  }
  for(const k of seats)for(const mode of [soften,harden]){
    const {engine,state:s,q,proof,other,geometry}=setup(k,5,'field',mode);
    const soil=x=>x.places.field.rockSurvey.west;
    for(const edit of [x=>soil(x).nonmagical=false,x=>soil(x).depth=mode===harden?11:41,
      x=>soil(x).material='wood',x=>x.casters[k].components.items=[],x=>x.casters[k].grants=[],
      x=>x.places.field.authorized=false,x=>x.units[other].width=2]){
      const bad=cold(s);edit(bad);assert.throws(()=>engine.quote(bad,q));
    }
    if(mode===harden){
      const blocked=cold(s);blocked.units[k].position=p(2,4);assert.throws(()=>engine.quote(blocked,q));
    }
    assert.throws(()=>engine.quote(s,{...q,targets:[other]}));
    assert.throws(()=>engine.quote(s,{...q,point:p(2,4)}));
    proof.complete=false;assert.throws(()=>engine.quote(s,q));proof.complete=true;
    const hidden=geometry.rays.find(x=>x.from.q===s.units[k].position.q&&x.from.r===5&&
      x.to.q===s.units[other].position.q&&x.to.r===5);
    hidden.visible=false;assert.throws(()=>engine.quote(s,q));hidden.visible=true;
    proof.tiles.push('west');assert.throws(()=>engine.quote(s,q));
  }
  for(const k of seats){
    const {engine,state:s,q,proof,geometry:g,site}=setup(k,5,'field',soften);
    const anchor=s.units[k].position;
    proof.contacts={};
    function span(x,y){
      for(const [name,offset] of [['west',x],['east',y]]){
        const at=p(anchor.q+offset,anchor.r);
        if(!g.cells.some(v=>v.q===at.q&&v.r===at.r)){
          site.cells.push(at);g.cells.push(at);
          g.rays.push({from:anchor,to:at,visible:true,clear:true,cover:0});
        }
        site.rockSurvey[name].at=at;
      }
    }
    span(17,24);assert(engine.quote(s,q));
    span(16,24);assert.throws(()=>engine.quote(s,q));
    span(18,25);assert.throws(()=>engine.quote(s,q));
  }
  return {id:rule.id,records,ground:36,ceiling:12,entryFeet:20,escapeDc:20,shell:[15,25],ceilingDamage:[12,6]};
}
module.exports={run};
if(require.main===module)console.log(JSON.stringify(run()));
