'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {setup}=require('../../spell-world/cast.cjs');
const {setup:travel,p,cold}=require('../../spell-world/travel.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {earned}=require('../../dm-spell-earned.cjs');
const {create}=require('../../../campaign/spell-session.cjs');
const {options}=require('../../../campaign/spell-options.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {climb,pull,allows,end}=require('../../../campaign/spell-world/pocket.cjs');
const {settle}=require('../../../campaign/spell-world/falling.cjs');
const spell=require('../../../campaign/spell-levels/2/rope-trick.cjs');
const counter=require('../../../campaign/spell-levels/3/counterspell.cjs');
const no=()=>assert.fail('unexpected roll');
const decision='approved-column';
for(const actor of ['hero','ally']){
  const {caster,record}=earned(actor,spell.id);
  assert.equal(record.cls,'wizard');
  assert.equal(record.acquired,3);
  assert.deepEqual(record.ranks,[2,3,4,5,6,7]);
  function fixture(mode='room',reaction=false,kind='focus',feet=20){
    const {state:s,geometry:g,scene,other}=setup(mode,actor);
    g.permitted[actor]=[spell.id];
    let foot=g.objects[0].position;
    g.objects=[];
    // Reuse pocket-r21's exact room, participants, rope and two approved
    // return columns. Other geometry fixtures only exercise the cast.
    if(mode==='room'){
      const room=travel(actor,spell.id,2).s;
      s.clock=room.clock;s.places=room.places;
      s.units[actor].position=p(3,0);s.units[other].position=p(1,0);
      s.units.guardian.position=room.units.watcher.position;
      foot=p(2,0);
      g.cells=s.places.room.cells.slice(0,6);
      g.rays=g.cells.flatMap(from=>g.cells.map(to=>({from,to,visible:true,clear:true,cover:0})));
      for(const id of [actor,other])Object.assign(s.units[id],{largerThanMedium:false,hp:15,maxHp:15,items:['pack']});
    }else s.places={[mode]:{authorized:true,cells:[foot,...Object.values(s.units).map(u=>u.position)],links:[]}};
    s.places[mode].revision=31;
    for(const u of Object.values(s.units))u.place=mode;
    s.units.rope={kind:'object',instance:'cord-a',type:'rope',feet,position:foot,carriedBy:null,occupies:false,place:mode};
    for(const id of [actor,other]){
      g.observers[id].ids=Object.keys(s.units);
      if(mode==='room')g.observers[id].cells=g.cells;
    }
    const focus=kind==='focus';
    s.casters[actor]={...cold(caster),components:{freeHands:1,armorProficient:true,canSpeak:true,
      focusTypes:['arcane'],items:[{id:'supply',type:focus?'arcane':kind,owner:actor,quantity:1,held:focus}]}};
    s.ropeOffers={[actor]:{[decision]:{actor,revision:s.revision,stamp:s.sceneStamp,reviewed:true,
      scene:g.id,place:mode,rope:'rope',foot:cold(foot),top:p(foot.q,foot.r,feet/5),
      mapRevision:31,clear:true,touch:true}}};
    const handlers=[spell];
    if(reaction){
      handlers.push(counter);
      s.casters[other]={...cold(earned(other,counter.id).caster),components:s.casters[other].components};
      s.counterOffers={[other]:[actor]};
    }
    const plans=()=>[{id:spell.id,target:'Loose rope',targets:['rope'],decision}];
    const session=create({library,geometryFor:()=>g,handlers,...options({library,plans})});
    const menu=state=>session.menu({state,revision:state.revision},'example');
    const command=(state,verb,rank)=>{
      const view=menu(state);
      assert(!/approved-column|mapRevision|cast-|cord-a|interior-|return|fixture/.test(JSON.stringify(view.actions)));
      const a=view.actions.find(x=>x.verb===verb&&(!rank||x.label.includes('Slot '+rank+' ')));
      assert(a,verb);
      return view.resolve(view.stamp,a.id);
    };
    function reader(){
      const journal=segment(library,scene,s,handlers,session);
      let log=journal.begin();
      return (verb,rank)=>{
        const saved=journal.append(log,command(log.state,verb,rank),no);
        assert.deepEqual(saved.events.at(-1).rolls,[]);
        log=cold(saved);
        assert.deepEqual(journal.restore(log),saved.state);
        return cold(log.state);
      };
    }
    return {s,g,other,session,menu,command,reader};
  }
  for(const mode of ['room','board','field'])test(actor+' '+mode+' · all ranks open once at the paid revision',()=>{
    for(const rank of record.ranks){
      const {s,reader}=fixture(mode,false,rank%2?'components':'focus',rank===7?60:20);
      const before=cold(s),tap=reader(),review=tap('ability',rank);
      assert.match(review.review.label,/Loose rope.*Up to 1 h/);
      assert.deepEqual(review.casters,s.casters);
      assert(!review.pockets&&!review.units.rope.bound);
      const out=tap('confirm'),paid=cold(s.casters);
      paid[actor].pools['slot-'+rank].remaining--;
      assert.deepEqual(s,before);
      assert.deepEqual(out.casters,paid);
      assert.equal(out.revision,s.revision+1);
      assert.equal(out.turn.actions,0);
      assert.equal(out.clock,s.clock);
      assert.deepEqual(out.resolvedWorld,{'cast-2':spell.id});
      assert.equal(out.units.rope.bound,'cast-2');
      assert.equal(out.last.local.pocket,'cast-2');
      assert.equal(out.pockets['cast-2'].until,s.clock+3600);
      assert.deepEqual(out.pockets['cast-2'].guests,[]);
      assert.equal(out.units[actor].place,mode);
      assert.deepEqual(out.effects,s.effects);
    }
  });
  test(actor+' · component and rope are independent, cancellation and stale approvals cannot pay',()=>{
    const {s,menu,g,session,command,reader}=fixture();
    const tap=reader();tap('ability',2);
    assert.deepEqual(tap('cancel'),s);
    const review=tap('ability',2),confirm=command(review,'confirm');
    const invalid=state=>{
      const before=cold(state);
      assert.throws(()=>session.execute(state,confirm,no));
      assert.deepEqual(state,before);
    };
    for(const change of [x=>delete x.units.rope,x=>x.units.rope.kind='creature',x=>x.units.rope.type='cord',
      x=>x.units.rope.destroyed=true,x=>x.units.rope.carriedBy=actor,x=>x.units.rope.bound='old',
      x=>x.units.rope.place='hall',x=>x.units.rope.feet=65,x=>x.units.rope.position=p(0,0),
      x=>x.units.rope.hidden=true,x=>x.units[actor].position=p(5,0),x=>x.places.room.authorized=false,
      x=>x.casters[actor].components.items=[],x=>x.casters[actor].components.canSpeak=false,
      x=>delete x.ropeOffers,x=>x.sceneStamp='elsewhere',x=>x.places.room.revision++,
      x=>x.ropeOffers[actor][decision].revision++,x=>x.ropeOffers[actor][decision].actor='guardian',
      x=>x.ropeOffers[actor][decision].reviewed=false,x=>x.ropeOffers[actor][decision].touch=false,
      x=>x.ropeOffers[actor][decision].clear=false,x=>x.ropeOffers[actor][decision].rope='guardian']){
      const bad=cold(s);change(bad);
      assert(!menu(bad).actions.some(a=>a.verb==='ability'));
    }
    for(const change of [x=>x.units.rope.instance='other',x=>x.clock++,
      x=>{x.units.rope.feet=25;x.ropeOffers[actor][decision].top.z=5},
      x=>{x.places.room.revision++;x.ropeOffers[actor][decision].mapRevision++},
      x=>x.units[actor].position=p(1,0)]){
      const bad=cold(review);change(bad);invalid(bad);
    }
    const forged=cold(confirm);
    forged.ticket.approval.decision='other';
    assert.throws(()=>session.execute(review,forged,no));
    const line=g.rays.find(x=>x.from.q===3&&x.to.q===2);
    Object.assign(line,{clear:false,visible:false,cover:null});
    invalid(review);
    const loose=fixture('room',false,'rope');
    assert(!loose.menu(loose.s).actions.length);
    const material=fixture('room',false,'corn-extract-and-parchment-loop').reader();
    material('ability',2);assert(material('confirm').pockets['cast-2']);
  });
  test(actor+' · a veto pays without opening, a passed response rechecks the same column',()=>{
    const {reader,s,command,session}=fixture('room',true);
    const start=()=>{
      const tap=reader();tap('ability',2);
      const wait=tap('confirm');
      assert(wait.interrupt&&!wait.pockets&&!wait.units.rope.bound);
      assert.equal(wait.casters[actor].pools['slot-2'].remaining,s.casters[actor].pools['slot-2'].remaining-1);
      return {tap,wait};
    };
    const first=start();first.tap('reaction',3);
    const blocked=first.tap('confirm');
    assert(blocked.last.countered&&!blocked.units.rope.bound&&!blocked.pockets&&!blocked.resolvedWorld);
    const {tap,wait}=start();
    const stale=cold(wait);
    stale.places.room.revision++;stale.ropeOffers[actor][decision].mapRevision++;
    assert.throws(()=>session.execute(stale,command(wait,'pass'),no));
    const opened=tap('pass');
    assert.equal(opened.revision,wait.revision+1);
    assert.deepEqual(opened.resolvedWorld,{'cast-3':spell.id});
    assert.deepEqual(opened.casters,wait.casters);
    assert.throws(()=>session.execute(opened,command(wait,'pass'),no));
  });
  test(actor+' · authorized two-person return after a cold, retracted stay with no rest or extra payment',()=>{
    const {reader,other}=fixture(),tap=reader();
    tap('ability',2);const cast=tap('confirm'),instance=cast.last.local.pocket;
    const command=(s,k=actor)=>({actor:k,instance,stamp:s.sceneStamp,revision:s.revision});
    const up=(s,k,landing)=>climb(s,{...command(s,k),option:'enter'},
      {...command(s,k),climbed:true,approvedReturn:true,landing});
    const one=up(cast,actor,p(2,0)),both=up(cold(one),other,p(1,0));
    const hidden=cold(pull(both,{...command(both),retract:true}));
    const inside=hidden.pockets[instance].inside;
    assert(allows(hidden,instance,inside,'room','look-out'));
    for(const kind of ['attack','spell','look-in'])for(const pair of [[inside,'room'],['room',inside]])
      assert(!allows(hidden,instance,...pair,kind));
    const finish=s=>end(s,{...command(s),reason:'expiry'});
    hidden.clock+=3599;
    assert.throws(()=>finish(hidden));
    hidden.clock++;
    for(const alter of [x=>x.places.room.revision++,x=>x.units.guardian.position=p(1,0),
      x=>x.interrupt={}]){
      const bad=cold(hidden);alter(bad);assert.throws(()=>finish(bad));
    }
    const down=finish(cold(hidden));
    assert.deepEqual(down.pendingFall.map(e=>e.actor),[actor,other]);
    const fall=s=>settle(s,s.revision,(_,from)=>({...from,z:0}),()=>true,()=>2);
    const landed=fall(cold(fall(down)));
    for(const k of [actor,other]){
      assert.equal(landed.units[k].place,'room');
      assert.equal(landed.units[k].hp,11);
      assert.deepEqual(landed.units[k].items,['pack']);
    }
    assert.deepEqual(landed.casters,cast.casters);
    assert.equal(landed.clock,3700);
    assert(!landed.pendingFall&&!landed.units.rope.bound&&!landed.pockets[instance]);
    assert.throws(()=>finish(landed));
  });
}
