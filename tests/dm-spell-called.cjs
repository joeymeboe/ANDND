'use strict';
// Disposable identities, approvals and intentionally synthetic stat records.
const {run,site,commit,add,die,assert,point,cold,view}=require('./dm-spell-ceremony.cjs');
const {library}=require('./spell-engine/pilot.cjs'),{create}=require('../campaign/spell-decision.cjs');
const {pin}=require('../campaign/dm-spell-called.cjs');
const no=()=>assert.fail('unexpected die');
function scene(s){
  const frame=view(s);
  for(const v of frame.entities)v.kind=s.units[v.id].kind??'creature';
  return frame;
}
function prepare(f){
  const {s,a,q,h}=f;
  f.engine=create(library,scene,[h]);
  Object.assign(a,{templatesApproved:true,contactFree:true,clearance:true,roster:[],subjects:q.targets});
  s.summonSheets={};
  for(let r=1;r<=5;r++)for(let i=0;i<=15;i++)s.places.room.cells.push({q:i,r,z:0});
  return f;
}
function admit(f,id,ref){
  const profile='test-'+id;
  const full=f.s.summonSheets[profile]={hp:22,ac:12,initiative:1,width:1,speed:30,
    source:'mm',page:1,reviewed:true,pin:'synthetic',cr:1,allowed:[f.q.id],...ref};
  f.a.roster.push({id,profile,digest:pin(full)});
}
function event(s,g,opts={}){
  return {actor:g.caster,turn:s.turnSerial,instance:g.instance,stamp:s.sceneStamp,
    revision:s.revision,spell:g.spell,reviewed:true,...opts};
}
function invalid(f,...changes){
  for(const change of changes){
    const s=cold(f.s),q=cold(f.q);change(s,s.localChoice,q);
    const old=cold(s);assert.throws(()=>f.engine.quote(s,q));assert.deepEqual(s,old);
  }
}
function checked(h,build,verify,edges,instant=false){
  const make=(f,...args)=>build(prepare({...f,h}),...args);
  const one=(...args)=>make(site(h),...args);
  run(h,make,(f,out)=>{
    if(instant)assert.deepEqual(out,commit({...f,s:cold(f.s),q:cold(f.q)}));
    verify(f,out);
  },()=>edges(one),7,instant?['field','room','board']:['field']);
}
function bodies(h){
  const bugs=h.id==='giant-insect';
  function assemble(f,species='centipede',count){
    const {s,q,a}=f;
    a.restorationApproved=true;if(bugs)a.species=species;
    count??=bugs?10:5+2*(q.rank-5);
    for(let i=0;i<count;i++){
      const id='body-'+i;q.targets.push(id);
      const form=bugs?'giant-'+species:i%2?'skeleton':'zombie';
      admit(f,id,{species:form,type:bugs?'beast':'undead',
        width:['giant-spider','giant-scorpion'].includes(form)?2:1});
      s.units[id]={place:'room',authorized:true,position:{q:1+i%5,r:1+Math.floor(i/5),z:0},
        origin:'source-'+i,...(bugs?{type:'beast',species,size:'tiny',hp:1,maxHp:1,kind:'creature'}:
          {kind:'object',remains:'corpse',size:i%2?'small':'medium'})};
    }
    return f;
  }
  function verify(f,out){
    const g=out.calls[0],{q,s}=f,ids=q.targets;
    assert.deepEqual(g.members,ids);
    assert.equal(g.until,bugs?600:3600);
    assert.equal(out.effects[0].concentration,true);
    for(const k of ids){
      const u=out.units[k];
      assert.equal(u.kind,'creature');assert.equal(u.owner,q.actor);
      if(bugs)assert.equal(u.turnWith,q.actor);
      else assert.deepEqual([u.attackBonus,u.damageBonus],[4,4]);
    }
    const order=event(out,g,{targets:ids,order:'stand',orderApproved:true,heard:true});
    const next=h.command(out,order);
    assert.equal(next.turn.bonus,bugs);
    assert(ids.every(k=>next.units[k].order==='stand'));
    assert.throws(()=>h.command(next,order));
    if(!bugs)assert.throws(()=>h.command(next,event(next,g,{...order,revision:next.revision})));
    const expired=cold(out);expired.clock=g.until;
    assert.throws(()=>h.command(expired,order));
    const finish=event(expired,g,{cause:'expiry',restorationVerified:true,gearClear:true});
    const done=h.finishGroup(expired,finish);
    assert.deepEqual(done.units,s.units);assert.deepEqual(done.effects,[]);assert.deepEqual(done.calls,[]);
  }
  checked(h,assemble,verify,one=>{
    const f=one();
    invalid(f,(s,a)=>a.roster.pop(),s=>s.summonSheets['test-body-0'].hp++,
      s=>s.units['body-0'].authorized=false,s=>s.units['body-0'].origin=s.units['body-1'].origin,
      s=>s.units['body-0'].position=point(18),s=>s.units['body-0'].hidden=true,
      s=>s.units['body-0'].size='huge',s=>s.units['body-0'].called=91,
      s=>s.units['body-0'].position=s.units['body-1'].position);
    const tooMany=one('centipede',bugs?11:6);
    assert.throws(()=>tooMany.engine.quote(tooMany.s,tooMany.q));
    const first=commit(f),g=first.calls[0];
    const end=event(first,g,{cause:'focus',breakVerified:true,restorationVerified:true,gearClear:true});
    assert.throws(()=>h.finishGroup(first,end));
    const broken=cold(first);broken.effects=[];
    assert.deepEqual(h.finishGroup(broken,end).units,f.s.units);
    if(bugs){
      for(const kind of ['spider','wasp','scorpion']){
        const unit=commit(one(kind,1)).units['body-0'];assert.equal(unit.species,'giant-'+kind);
      }
      const zero=cold(first);zero.units['body-0'].hp=0;
      const e={...end,cause:'zero',target:'body-0'};
      assert.throws(()=>h.finishGroup(zero,e));
      e.restoredHp={'body-0':0};
      assert.equal(h.finishGroup(zero,e).units['body-0'].hp,0);
      const dismiss={...end,cause:'dismiss',target:'body-0'};
      assert.throws(()=>h.finishGroup(first,dismiss));
      first.turn.actions=1;
      broken.turn.actions=1;assert.throws(()=>h.finishGroup(broken,dismiss));
      const next=h.finishGroup(first,dismiss);
      assert.equal(next.turn.actions,0);assert.equal(next.calls[0].members.length,9);
    }else{
      const far=cold(first);far.units['body-0'].position=point(13);
      assert.throws(()=>h.command(far,event(far,g,{targets:['body-0'],order:'stand',orderApproved:true})));
      const next=h.command(first,event(first,g,{targets:['body-0'],order:'stand',orderApproved:true}));
      const done=h.complete(next,event(next,g,{target:'body-0',order:'stand',taskComplete:true}));
      assert.equal(done.units['body-0'].order,'defend');
    }
  },true);
}
function fiends(h){
  const demon=h.id==='summon-greater-demon';
  function build(f,bound=false,cr=f.q.rank+1+Number(bound)){
    const {s,a,q,actor}=f;
    q.point=point(4);s.units[actor].skills={persuasion:2};
    Object.assign(a,{position:q.point,initiativeReviewed:true,defensesReviewed:true});
    admit(f,'visitor',{type:'fiend',species:'test-fiend',subtype:demon?'demon':'devil',
      chaSave:1,magicResistance:false,individual:'chosen',insight:2,cr});
    if(demon){
      s.casters[actor].components.items=[];
      add(f,'humanoid-blood',0);
      a.blood='bag-humanoid-blood';a.circle=false;
      s.bloodSources={[a.blood]:{owner:actor,verified:true,humanoid:true,death:0}};
    }else{
      add(f,'ruby',99900);a.talisman=null;
      if(bound){
        a.talisman='sign';
        s.devilTalismans={sign:{owner:actor,verified:true,present:true,individual:'chosen',pin:'synthetic'}};
      }
    }
    return f;
  }
  const order=s=>event(s,s.calls[0],{order:'guard',targets:['visitor'],orderApproved:true,
    heard:true,intentReviewed:true,aligned:false,skill:'persuasion',plainChecks:true});
  function demonTurn(s){
    const out=cold(s);
    out.turn=require('../game/spell-timing.js').start('visitor',['hero','ally','visitor']);
    out.turnSerial++;return out;
  }
  const end=s=>event(s,s.calls[0],{ending:true,defensesReviewed:true,heard:true});
  const seq=(...values)=>(n,i)=>values[i];
  function verify(f,s){
    const g=s.calls[0],e=order(s);
    assert.equal(g.initiative,13);assert.equal(g.until,s.clock+3600);
    assert.equal(s.casters[f.actor].components.items.at(-1).quantity,1);
    const good=h.command(s,e,demon?no:seq(1,19));
    assert.equal(good.units.visitor.order,'guard');
    assert.deepEqual(good,h.command(cold(s),cold(e),demon?no:seq(1,19)));
    assert.throws(()=>h.command(good,order(good),no));
    let rebel;
    if(demon){
      const next=demonTurn(good);
      const retained=h.endTurn(next,end(next),seq(1));
      assert(!retained.calls[0].immune);
      assert.throws(()=>h.endTurn(retained,end(retained),no));
      rebel=h.endTurn(next,end(next),seq(20));
      assert.equal(rebel.units.visitor.order,'nearest-nondemon');
    }else rebel=h.command(s,e,seq(19,1));
    assert(rebel.calls[0].immune);
    rebel.effects=[];
    const loss=event(rebel,g,{cause:'focus',breakVerified:true});
    const roaming=h.finishGroup(rebel,loss,()=>2);
    assert.deepEqual(roaming,h.finishGroup(cold(rebel),loss,()=>2));
    assert.equal(roaming.calls[0].until,roaming.clock+(demon?12:360));
    assert.throws(()=>h.finishGroup(roaming,{...loss,revision:roaming.revision},no));
    const expire=event(roaming,g,{cause:'expiry',gearClear:true});
    assert.throws(()=>h.finishGroup(roaming,expire,no));
    roaming.clock=roaming.calls[0].until;
    const gone=h.finishGroup(roaming,expire,no);
    assert(!gone.units.visitor&&!gone.calls.length);
  }
  checked(h,build,verify,one=>{
    const f=one();
    invalid(f,(s,a)=>a.contactFree=false,s=>s.units.guardian.position=point(4),
      s=>s.summonSheets['test-visitor'].hp++,s=>s.blocked=true);
    const high=one(false,h.level+2);
    assert.throws(()=>high.engine.quote(high.s,high.q));
    const out=commit(f),g=out.calls[0];
    const controlled=cold(out);controlled.effects=[];
    const loss=event(controlled,g,{cause:'focus',breakVerified:true,gearClear:true});
    assert(!h.finishGroup(controlled,loss,no).units.visitor);
    assert.throws(()=>h.command(out,{...order(out),heard:false},no));
    if(demon){
      invalid(f,(s,a)=>a.circle=true,s=>s.clock=86400,(s,a)=>s.bloodSources[a.blood].verified=false,
        s=>s.casters[f.actor].components.items=[]);
      const next=demonTurn(out),named={...end(next),named:true};
      assert.throws(()=>h.endTurn(next,named,no));
      next.nameKnowledge={[f.actor]:{visitor:{pin:'synthetic',instance:g.instance+1,verified:true}}};
      assert.throws(()=>h.endTurn(next,named,no));
      next.nameKnowledge[f.actor].visitor.instance=g.instance;
      const advantage=h.endTurn(next,named,seq(20,1));
      assert.equal(advantage.calls[0].lastSave.save.kept,1);
      const magic=one(),ref=magic.s.summonSheets['test-visitor'];
      ref.magicResistance=true;magic.a.roster[0].digest=pin(ref);
      const resisted=demonTurn(commit(magic));
      assert.equal(h.endTurn(resisted,end(resisted),seq(1,20)).calls[0].lastSave.save.kept,20);
    }else{
      invalid(f,s=>s.casters[f.actor].components.items.at(-1).copper--,
        (s,a)=>a.talisman='unverified');
      const bound=one(true);
      invalid(bound,s=>s.devilTalismans.sign.individual='wrong',s=>s.devilTalismans.sign.present=false);
      const sworn=commit(bound);assert.equal(h.command(sworn,order(sworn),no).units.visitor.order,'guard');
      const e=order(out);
      assert.equal(h.command(out,{...e,aligned:true},no).units.visitor.order,'guard');
      const tie=h.command(out,e,seq(8,8));assert.deepEqual(tie.calls[0].contest,{order:'guard'});
      assert(!tie.units.visitor.order);
      assert.throws(()=>h.command(out,{...e,named:true},no));
      out.nameKnowledge={[f.actor]:{visitor:{pin:'synthetic',instance:g.instance,verified:true}}};
      assert.equal(h.command(out,{...e,named:true},seq(12,1,20)).calls[0].lastCheck.attempt.kept,20);
    }
  },demon);
}
module.exports={checked,admit,invalid,event,no,bodies,fiends,assert,cold,point,commit,add,die,pin};
