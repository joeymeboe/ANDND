'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {earned}=require('../../dm-spell-earned.cjs');
const {setup}=require('../../spell-world/cast.cjs');
const {library}=require('../../spell-engine/pilot.cjs');
const {segment}=require('../../../campaign/spell-replay.cjs');
const {create}=require('../../../campaign/spell-decision.cjs');
const {options}=require('../../../campaign/spell-options.cjs');
const {current}=require('../../../campaign/spell-focus.cjs');
const Conditions=require('../../../campaign/spell-engine/conditions.cjs');
const Attacks=require('../../../campaign/spell-engine/attacks.cjs');
const Links=require('../../../campaign/spell-engine/links.cjs');
const Timing=require('../../../game/spell-timing.js');
const cold=x=>JSON.parse(JSON.stringify(x));
const no=()=>assert.fail('unexpected die');
const k='guardian';
function turn(s,actor,n){
  return {...cold(s),turn:Timing.next(s.turn,actor),revision:s.revision+1,turnNo:n};
}
function suite(h,type,cls,acquired,durations){
  for(const actor of ['hero','ally']){
    const {caster,record}=earned(actor,h.id);
    assert.equal(record.cls,cls);
    assert.equal(record.acquired,acquired);
    assert.deepEqual(record.ranks,Object.keys(durations).map(Number));
    const name=actor+' '+h.id;
    function fixture(rank=h.level,context='room'){
      const {state:s,choice,other,geometry,scene}=setup(context,actor);
      const place=geometry.id;
      s.turnNo=1;s.turn=Timing.start(actor,[actor,k,other]);
      s.places={[place]:{authorized:true,plane:'material'}};
      for(const u of Object.values(s.units))u.place=place;
      Object.assign(s.units[k],{type,saves:{wis:2},conditionImmunities:[],hp:100,maxHp:100,temp:0});
      s.casters[actor]={...cold(caster),components:{items:[],focusTypes:[],freeHands:1,
        armorProficient:true,canSpeak:true}};
      s.localChoice={token:'private-target',actor,rank,spell:h.id,target:k,fighting:true,
        stamp:s.sceneStamp,reviewed:true,revision:s.revision};
      const q={...choice,id:h.id,rank,targets:[k],decision:s.localChoice.token};
      const view=world=>scene(world,actor),engine=create(library,view,[h]);
      function cast(...dice){
        const before=cold(s),quote=engine.quote(s,q);
        const plan=engine.plan(s,q);
        assert.equal(plan.parameters.seconds,durations[rank]);
        const label=options({library,plans:()=>[]}).present(s,plan,'Guardian');
        assert.match(label,/Concentration up to/);
        assert(!label.includes(q.decision));
        assert(!/fighting|immune|advantage|aura|charmed|type|positions/.test(label+JSON.stringify(quote)));
        const journal=segment(library,view,s,[h]);
        const saved=journal.append(journal.begin(),{kind:'confirm',choice:q,quote,replace:null},
          (sides,i)=>{assert.equal(sides,20);return dice[i]});
        assert.deepEqual(saved.events[0].rolls,dice.map(value=>({sides:20,value})));
        const out=journal.restore(cold(saved)),paid=cold(s.casters);
        paid[actor].pools['slot-'+rank].remaining--;
        assert.equal(out.turn.actions,0);
        assert.deepEqual(saved.state,out);
        assert.deepEqual(out.casters,paid);
        assert.deepEqual(out.units,s.units);
        assert(!out.controlled);
        assert.deepEqual(s,before);
        return out;
      }
      return {s,q,other,engine,view,cast};
    }
    for(const context of ['board','room','field'])for(const rank of record.ranks)
      test(name+' '+context+' '+rank+' · funded save and exact expiry',()=>{
        const {cast}=fixture(rank,context);
        const out=cast(1,14);
        assert.equal(out.last.events[0].save.total,16);
        assert.equal(out.last.events[0].save.dc,17);
        assert.equal(current(out,actor).spell,h.id);
        assert.equal(out.effects[0].until,durations[rank]);
        assert.equal(Conditions.list(out,k)[0].kind,'charmed');
        assert.throws(()=>Attacks.validate(out,{actor:k},{ids:[actor]}));
        const last=Links.advance(cold(out),durations[rank]-1);
        assert.deepEqual(h.authority(last,k),{caster:actor,instance:2,order:null,precise:false});
        const done=Links.advance(cold(last),1);
        assert.equal(current(done,actor),null);
        assert.equal(h.authority(done,k),null);
        assert.deepEqual(done.units,out.units);
        assert.deepEqual(done.casters,out.casters);
      });
    test(name+' · fighting advantage, cancelled advantage, calm target, immunity and saved payment',()=>{
      const f=fixture(),success=f.cast(1,15);
      assert.deepEqual(success.effects,[]);
      assert.equal(h.authority(success,k),null);
      f.s.units[k].saveModifiers={wis:{disadvantage:1}};
      assert.equal(f.cast(14).effects.length,1);
      delete f.s.units[k].saveModifiers;
      f.s.localChoice.fighting=false;
      assert.equal(f.cast(14).effects.length,1);
      f.s.units[k].conditionImmunities=['charmed'];
      const immune=f.cast(1);
      assert(immune.last.events[0].immune&&!immune.effects.length);
      assert.deepEqual(immune.casters,success.casters);
      assert.equal(current(immune,actor),null);
    });
    function issue(s,kind,fields={}){
      const e={actor,caster:actor,target:k,stamp:s.sceneStamp,revision:s.revision,
        instance:2,reviewed:true,option:'one'};
      const a={actor,target:k,instance:2,approved:true,spell:h.id,turn:s.turnNo,kind,
        revision:s.revision,stamp:s.sceneStamp,...fields};
      const state={...s,dominateOrders:{[actor]:{one:a}}};
      const prior=cold(state),out=h.command(state,e);
      assert.deepEqual(state,prior);
      assert.deepEqual(h.command(cold(state),cold(e)),out);
      assert.throws(()=>h.command(out,e));
      assert.deepEqual(out.units,s.units);
      assert.deepEqual(out.casters,s.casters);
      assert(!out.controlled);
      return out;
    }
    test(name+' · same-plane simple orders, action for precise control, two reaction costs and finite handback',()=>{
      const {cast}=fixture(),out=cast(1,14);
      const order=issue(out,'order',{simple:true,task:'stand-guard'});
      assert.equal(h.authority(order,k).order,'stand-guard');
      assert.deepEqual(order.turn,out.turn);
      const completed=issue(order,'complete',{task:'stand-guard'});
      assert.equal(h.authority(completed,k).order,null);
      assert.throws(()=>issue(completed,'precise',{nextCasterTurn:4}));
      const again=turn(completed,actor,4);
      const precise=issue(again,'precise',{nextCasterTurn:7});
      assert.equal(precise.turn.actions,0);
      const subject=turn(precise,k,5);
      assert(h.authority(subject,k).precise);
      const reaction=issue(subject,'reaction',{legal:true});
      assert(!reaction.turn.reactions[actor]&&!reaction.turn.reactions[k]);
      assert.equal(reaction.turn.actions,1);
      assert.throws(()=>issue(reaction,'reaction',{legal:true}));
      const through=turn(reaction,actor,7);
      assert(h.authority(through,k).precise);
      assert(!h.authority(turn(through,k,8),k).precise);
      const distant=cold(precise);
      distant.units[k].place='far';
      distant.places.far={authorized:true,plane:'material'};
      assert(h.authority(distant,k).precise);
      distant.places.far.plane='other';
      assert.equal(h.authority(distant,k),null);
      assert.throws(()=>issue(distant,'order',{simple:true,task:'wait'}));
      const released=Links.event(precise,{kind:'dismiss',source:precise.effects[0],actor,
        revision:precise.revision,reviewed:true},no);
      assert.equal(h.authority(released,k),null);
      assert.throws(()=>issue(released,'reaction',{legal:true}));
    });
    test(name+' · no implicit control or unverified instructions',()=>{
      const {cast}=fixture(),out=cast(1,14);
      for(const patch of [{target:actor},{actor:k},{instance:4},{turn:8},{stamp:'old'},
        {approved:false},{spell:'other'},{revision:0},{simple:false},{task:'unreviewed text'}])
        assert.throws(()=>issue(out,'order',{task:'walk',simple:true,...patch}));
      assert.throws(()=>issue(out,'reaction',{legal:true}));
      const e={reviewed:true,actor,caster:actor,target:k,instance:2,stamp:out.sceneStamp,revision:out.revision,option:'one'};
      assert.throws(()=>h.command(out,e));
      const state=issue(out,'order',{simple:true,task:'wait'});
      const off=Links.event(state,{kind:'suppress',actor,reviewed:true,revision:state.revision,
        source:state.effects[0],by:'mask',until:3},no);
      assert.equal(h.authority(off,k),null);
      assert.throws(()=>issue(off,'order',{simple:true,task:'move'}));
      assert.equal(h.authority(Links.advance(off,3),k).order,'wait');
    });
    test(name+' · positive damage, including absorbed damage, prompts one fresh save per hit',()=>{
      const {cast,view}=fixture(),out=cast(1,14);
      out.units[k].temp=5;
      const hit=(state,sum,die)=>{
        const world=cold(state),event={id:k};let calls=0;
        Attacks.damage(world,event,{type:'force',sum},{auraScene:view(world)},sides=>{
          assert.equal(sides,20);calls++;return die;
        });
        assert.equal(calls,die===undefined?0:1);
        return {world,event};
      };
      const first=hit(out,5,14);
      assert.equal(first.world.units[k].hp,100);
      assert.equal(first.world.units[k].temp,0);
      assert.deepEqual(first.event.domination.save.die,[14]);
      assert(!first.event.domination.ended);
      assert.equal(h.authority(first.world,k).caster,actor);
      const last=hit(first.world,1,15);
      assert.deepEqual(hit(cold(first.world),1,15),last);
      assert.equal(last.world.units[k].hp,99);
      assert(last.event.domination.ended);
      assert.equal(h.authority(last.world,k),null);
      assert.equal(current(last.world,actor),null);
      assert(!hit(last.world,1).event.domination);
      out.units[k].immune=['force'];
      const prevented=hit(out,5);
      assert(!prevented.event.domination);
      assert(h.authority(prevented.world,k));
    });
    test(name+' · simultaneous damage retains Circle advantage when its caster falls first',()=>{
      const {cast,view,other}=fixture(),out=cast(1,14);
      out.units[k].team='ally';out.units[other].hp=1;
      out.effects.push({spell:'circle-of-power',caster:other,target:other,instance:9,rank:5,
        start:0,until:600,concentration:true});
      const events=[other,k].map(id=>({id,save:{passes:false}}));
      const dice=[1,15];
      Attacks.simultaneous(out,events,{type:'force',sum:3},view(out),()=>dice.shift());
      assert.deepEqual(dice,[]);
      assert.equal(current(out,other),null);
      assert.deepEqual(events[1].domination.save.die,[1,15]);
      assert(events[1].domination.ended);
      assert.equal(current(out,actor),null);
    });
    test(name+' · wrong type, hidden targets and stale host decisions do not charge or draw',()=>{
      const {s,q,engine}=fixture(),quote=engine.quote(s,q);
      let rolls=0;
      for(const change of [x=>x.units[k].type=type==='beast'?'humanoid':'beast',x=>x.units[k].hidden=true,
        x=>x.units[k].dead=true,x=>x.units[k].conditionImmunities=['charmed'],x=>x.localChoice.fighting=false,
        x=>delete x.localChoice.fighting,x=>x.localChoice.reviewed=false,x=>x.localChoice.target=actor,
        x=>x.localChoice.revision++,x=>x.sceneStamp='old',x=>x.casters[actor].components.freeHands=0,
        x=>x.casters[actor].grants=[]]){
        const bad=cold(s);change(bad);const before=cold(bad);
        assert.throws(()=>engine.commit(bad,q,quote,null,()=>{rolls++;return 1}));
        assert.deepEqual(bad,before);
      }
      for(const patch of [{decision:'missing'},{targets:[actor]},{targets:[k,k]},{fighting:false}])
        assert.throws(()=>engine.quote(s,{...q,...patch}));
      assert.equal(rolls,0);
    });
  }
}
module.exports={suite};
if(require.main===module)suite(require('../../../campaign/spell-levels/4/dominate-beast.cjs'),
  'beast','druid',7,{4:60,5:600,6:3600,7:28800});
