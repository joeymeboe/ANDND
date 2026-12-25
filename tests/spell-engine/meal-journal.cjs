'use strict';
// Disposable host-only clock and attendance. The journal never accepts an
// attendance list, a receipt of payment or a dice result from a player.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {library}=require('./pilot.cjs');
const {setup}=require('../spell-world/cast.cjs');
const {derive}=require('../../campaign/spell-access.cjs');
const {create}=require('../../campaign/spell-decision.cjs');
const {open}=require('../../campaign/session-journal40.cjs');
const {bind}=require('../../campaign/spell-journal.cjs');
const {longEffect}=require('../../campaign/spell-engine/long-effects.cjs');
const rule=require('../../campaign/spell-levels/6/heroes-feast.cjs');
const Support=require('../../campaign/spell-support.cjs');
const Conditions=require('../../campaign/spell-engine/conditions.cjs');
const hash=createHash('sha256').update(library.edition);
for(const f of [__filename,'../../campaign/spell-decision.cjs','../../campaign/spell-engine/long-effects.cjs',
  '../../campaign/spell-levels/6/heroes-feast.cjs','../../campaign/spell-support.cjs',
  '../../campaign/spell-engine/conditions.cjs','../../campaign/spell-journal.cjs',
  '../../campaign/spell-replay.cjs','../../campaign/session-journal40.cjs'])hash.update(fs.readFileSync(require.resolve(f)));
const rules=hash.digest('hex'),play='6'.repeat(32),place='hall.2';
const tape=[{sides:10,value:4},{sides:10,value:9}];
const never=()=>assert.fail('unexpected fresh draw');
for(const actor of ['hero','ally'])for(const rank of [6,7]){
  test(actor+' · rank '+rank+' feast payment, shared meal and precise expiry after reopen',()=>{
    const {state:initial,scene,geometry,choice,other}=setup('field',actor);
    assert.equal(initial.sceneStamp,'fixture.1');
    const diners=[actor,other],spells=[rule.id];
    geometry.permitted[actor]=spells;
    initial.casters[actor]={...derive(library,{actor,cls:'cleric',level:13,mods:{wis:4},learned:spells,prepared:spells}),
      components:{canSpeak:true,freeHands:1,armorProficient:true,focusTypes:[],
        items:[{id:'bowl',type:'gem-bowl',owner:actor,quantity:1,copper:100000}]}};
    for(const id of diners){
      Object.assign(initial.units[id],{place,temp:2,conditions:[{id:'ill',kind:'disease'},{id:'fear',kind:'frightened'}]});
      initial.effects.push({target:id,conditionId:'toxin-'+id,condition:'poisoned',start:0,until:91000});
      initial.effects.push({target:id,conditionId:'later-'+id,condition:'poisoned',start:90602,until:null});
    }
    const before=structuredClone(initial),paid=structuredClone(initial.casters);
    paid[actor].pools['slot-'+rank].remaining--;
    paid[actor].components.items[0].quantity--;
    const q={...choice,id:rule.id,rank,targets:[],point:{q:4,r:5,z:0}};
    const build=()=>create(library,scene,[longEffect(rule)]);
    const engine=build(),quote=engine.quote(initial,q),plan=engine.plan(initial,q);
    assert.deepEqual(plan.approval,quote);
    assert.deepEqual([quote.seconds,plan.debit.when,plan.debit.pool,plan.debit.items.map(i=>[i.id,i.quantity])],
      [600,'completion','slot-'+rank,[['bowl',1]]]);
    assert.deepEqual(initial,before);

    // Both seats remain in the same measured hall throughout the fixture.
    // Read the start time from the paid feast, even on a cold replay.
    function router(engine){
      return {execute(s,c,draw){
        if(c.kind==='confirm')return engine.commit(s,c.choice,c.quote,c.replace,draw);
        assert.equal(c.revision,s.revision);
        if(c.kind==='elapsed')return engine.progress(s,c.revision,c.seconds,false,draw);
        if(c.kind==='eat'){
          const attendance={confirmed:true,stamp:s.sceneStamp,place,instance:c.instance,
            start:s.feasts[c.instance]?.ready,fullHour:diners};
          return engine.eat(s,c,attendance,draw);
        }
        assert.equal(c.kind,'clock');
        assert(!s.pending);
        const next=structuredClone(s);
        const events=Support.advance(next,c.seconds);
        const ends=next.clock===90600?diners.map(target=>({
          when:90600,kind:'expire',spell:rule.id,id:s.lastMeal.instance+'-'+target,target
        })):[];
        assert.deepEqual(events,ends);
        next.revision++;
        return next;
      }};
    }
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spell-meal-'));
    let db,writer,now,draws=0;
    function reopen(){
      db?.close();db=open(dir);
      writer=bind({store:db,play,library,rules,initial,session:router(build())});
    }
    const operation=()=>String(now.revision+1).padStart(32,'0');
    function submit(command,draw=never){
      const n=now.revision,op=operation();
      now=writer.submit(n,op,command,draw);
      assert.equal(now.revision,n+1);
      assert.equal(now.state.revision,initial.revision+n+1);
      assert.deepEqual(now.state.casters,now.state.clock<600?initial.casters:paid);
      assert.deepEqual(now.state.units.guardian,initial.units.guardian);
      reopen();
      assert.deepEqual(writer.resume(),now);
      assert.deepEqual(writer.submit(n,op,structuredClone(command),never),now);
      return now.state;
    }
    const wait=(kind,seconds)=>submit({kind,seconds,revision:now.state.revision});
    function refuse(command){
      const prior=db.read(play);
      let count=0;
      assert.throws(()=>writer.submit(now.revision,operation(),command,()=>{count++;return 1}),/Unavailable spell ruling/);
      assert.equal(count,0);
      assert.deepEqual(db.read(play),prior);
      assert.deepEqual(writer.resume(),now);
    }
    function check(s,clock,phase){
      assert.equal(s.clock,clock);
      const active=phase==='active',early=phase==='early';
      for(const id of diners){
        const u=s.units[id];
        assert.deepEqual([u.hp,u.maxHp,u.temp],[early?15:active?28:18,active?31:18,2]);
        assert.equal(rule.traits(s,id)?.gain??0,active?13:0);
        assert.equal(Conditions.saveAdvantage(s,id,'wis'),Number(active));
        assert.equal(Conditions.damageImmunities(s,id).includes('poison'),active);
        const status=Conditions.traits(s,id);
        assert.deepEqual([status.poisoned,status.frightened],[early,!active]);
        assert.equal(u.conditions.some(c=>c.kind==='disease'),early);
        assert.equal(s.effects.some(e=>e.conditionId==='toxin-'+id),early);
        assert(s.effects.some(e=>e.conditionId==='later-'+id));
      }
      assert.equal(Object.keys(s.feastBenefits??{}).length,active?2:0);
    }
    try{
      reopen();now=writer.start();
      const start=submit({kind:'confirm',choice:q,quote,replace:null});
      assert.equal(start.turn.actions,0);
      assert.equal(start.pending.remaining,600);
      const near=wait('elapsed',599);
      assert.equal(near.pending.remaining,1);
      assert(!near.feasts);
      check(near,599,'early');
      const ready=wait('elapsed',1),instance='cast-'+ready.revision;
      assert.equal(ready.pending,null);
      assert.deepEqual(ready.feasts[instance],{actor,stamp:'fixture.1',place,position:q.point,ready:600});
      check(ready,600,'early');
      const eat=()=>({kind:'eat',actor,instance,stamp:now.state.sceneStamp,revision:now.state.revision});
      check(wait('clock',3599),4199,'early');
      refuse(eat());
      check(wait('clock',1),4200,'early');
      const meal=submit(eat(),(sides,i)=>{
        assert.equal(i,draws++);assert.equal(sides,tape[i].sides);return tape[i].value;
      });
      assert.deepEqual(meal.lastMeal,{instance,rolls:tape});
      assert.deepEqual(meal.feasts,{});
      for(const id of diners)assert.deepEqual(rule.strongest(meal,id),{target:id,gain:13,start:4200,until:90600});
      check(meal,4200,'active');
      refuse(eat());
      check(wait('clock',86399),90599,'active');
      check(wait('clock',1),90600,'expired');
      check(wait('clock',1),90601,'expired');
      assert.equal(draws,2);
      const {revision,snapshot}=db.read(play);
      assert.equal(revision,9);
      assert.equal(new Set(snapshot.operations).size,9);
      assert.deepEqual(snapshot.record.events.map(e=>e.rolls),[[],[],[],[],[],tape,[],[],[]]);
      assert.deepEqual(initial,before);
    }finally{db?.close();fs.rmSync(dir,{recursive:true,force:true})}
  });
}
