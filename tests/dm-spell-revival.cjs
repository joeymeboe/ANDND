'use strict';
// Public disposable remains. No character, equipment or encounter from a save.
const {assert,site,point,cold,add,sha}=require('./dm-spell-ceremony.cjs');
const {body,percentile}=require('../campaign/dm-spell-revival.cjs');
const {resolve}=require('../campaign/spell-engine/rolls.cjs');
const Conditions=require('../campaign/spell-engine/conditions.cjs');
const Saves=require('../campaign/spell-engine/saves.cjs');
const C=require('../campaign/game-runtime.cjs').Characters.creator2;
const hour=3600,day=86400,target='guardian',nobody=()=>assert.fail('unexpected draw');
const bands=[[1,4,'Dragonborn'],[5,13,'Dwarf','Hill'],[14,21,'Dwarf','Mountain'],
  [22,25,'Elf','Drow'],[26,34,'Elf','High'],[35,42,'Elf','Wood'],[43,46,'Gnome','Forest'],
  [47,52,'Gnome','Rock'],[53,56,'Half-Elf'],[57,60,'Half-Orc'],[61,68,'Halfling','Lightfoot'],
  [69,76,'Halfling','Stout'],[77,96,'Human'],[97,100,'Tiefling']];
function roster(){
  const d=C.defaults('fighter');
  const initial=C.adjust({...d,background:'Charlatan',picks:{...d.picks,'class-skills':['Survival','History']}});
  const before=C.adjust({...initial,origin:'Tiefling'});
  const forms=bands.map(([, ,origin,subrace])=>{
    const draft=C.adjust({...before,origin,picks:{...before.picks,...(subrace?{'origin-subrace':[subrace]}:{})}});
    const form=[origin,...(subrace?[subrace]:[])].join('-').toLowerCase();
    const picks=Object.fromEntries(Object.entries(draft.picks).filter(([k])=>k.startsWith('origin-')));
    return {form,picks,approved:true};
  });
  return {before,forms};
}
function start(h,actor,rank,context){
  const f=site(h,actor,rank,context),{s,a,q}=f;
  f.raising=h.id==='raise-dead';q.targets=[target];
  const unit=f.u=s.units[target];
  Object.assign(unit,{hp:0,dead:true,diedAt:0,deathId:'sample',position:point(1),deathSaves:{failures:3},
    vitalParts:true,remains:f.raising?'body':'piece',missingParts:['finger'],wounds:['old'],
    memory:['shared'],history:['before'],conditions:[{id:'down',kind:'unconscious',cause:'zero-hp'}]});
  Object.assign(a,{target,at:0,end:hour,position:point(1),body:unit.remains,death:unit.deathId,type:unit.type,
    touch:true,oldAge:false,siteApproved:true,contactFree:true,repose:[],available:true,willing:true});
  if(f.raising){
    unit.conditions.push({id:'ill',kind:'disease',magical:false,atDeath:true},
      {id:'keep',kind:'disease',magical:true,atDeath:true},{id:'hex',kind:'curse',magical:true},
      {id:'tox',kind:'poisoned',magical:true,atDeath:true},{id:'venom',kind:'poison',magical:false,atDeath:true});
    Object.assign(a,{viable:true,afflictions:cold(unit.conditions)});
    add(f,'diamond',50000,2);
  }else{
    const {before,forms}=roster();
    Object.assign(unit,body(before));
    Object.assign(a,{npcApproved:true,traitsReviewed:true,loadoutVerified:true,adult:true,
      hpReviewed:true,hp:8,method:'d100',before,forms});
    add(f,'rare-oils-and-unguents',100000,2);
  }
  return f;
}
function begin(f){
  const {s,q,engine,actor}=f,before=cold(s);
  const quote=engine.quote(s,q);
  assert.equal(quote.seconds,hour);
  assert.equal(quote.material,s.casters[actor].components.items.at(-1).id);
  assert.doesNotMatch(JSON.stringify(quote),/willing|available|sample|viable|d100|missingParts|guardian-traits/);
  const pending=engine.commit(s,q,quote,null,nobody);
  assert.equal(pending.pending.remaining,hour);
  assert.deepEqual(pending.casters,s.casters);assert.deepEqual(s,before);
  return pending;
}
function finish(f,face){
  const {s,engine,actor,other,q}=f,pending=begin(f);
  const step=(t,n,stop=false)=>engine.progress(t,t.revision,n,stop,nobody);
  const mid=step(pending,hour-1);
  assert.deepEqual(mid.casters,s.casters);assert.deepEqual(mid.units[target],s.units[target]);
  const halt=step(cold(mid),0,true);
  assert.deepEqual(halt.casters,s.casters);assert(!halt.pending&&!halt.last?.local);
  const draw=(n,index)=>{assert.equal(n,100);assert.equal(index,0);assert(face);return face};
  const resume=t=>engine.progress(t,t.revision,1,false,draw);
  const out=resume(mid);
  assert.deepEqual(out,resume(cold(mid)));
  const single=engine.progress(cold(pending),pending.revision,hour,false,draw);
  assert.equal(single.revision+1,out.revision);
  for(const key of ['units','casters','clock'])assert.deepEqual(out[key],single[key]);
  assert.deepEqual(out.last.rolls,single.last.rolls);
  assert.throws(()=>resume(out));assert.throws(()=>engine.commit(out,q,{},null,nobody));
  assert(!out.pending&&!out.localChoice);
  assert.equal(out.clock,s.clock+hour);assert.equal(out.last.local.id,q.id);
  assert.deepEqual(out.last.rolls,face?[{sides:100,value:face}]:[]);
  const prior=cold(s.casters);
  prior[actor].pools['slot-'+q.rank].remaining--;
  prior[actor].components.items.at(-1).quantity--;
  assert.deepEqual(out.casters[other],s.casters[other]);
  assert.deepEqual(out.casters[actor].pools,prior[actor].pools);
  assert.deepEqual(out.casters[actor].components,prior[actor].components);
  return out;
}
function inspectRaised(h,out){
  const u=out.units[target];
  assert.equal(u.hp,1);assert.equal(u.dead,false);assert(!u.deathSaves&&u.diedAt===undefined);
  assert.deepEqual(u.wounds,[]);assert.deepEqual(u.missingParts,['finger']);
  assert.deepEqual(u.conditions.map(c=>c.id),['keep','hex']);
  const e={actor:target,target,kind:'long-rest',authorized:true,completed:true,
    stamp:out.sceneStamp,instance:out.last.local.instance};
  let s=cold(out);
  for(let i=0;i<=4;i++){
    for(const kind of ['attack','save','check','concentration']){
      const penalty=h.penalty(s,target,kind);
      assert.equal(penalty,4-i);
      const r=resolve({kind:kind==='concentration'?'save':kind,mod:2,dc:12,
        penalty:Conditions.penalty(s,target,kind)},()=>10);
      assert.equal(r.total,8+i);assert.equal(r.passes,i===4);
    }
    assert.equal(h.penalty(s,target,'damage'),0);assert.equal(h.penalty(s,'hero','attack'),0);
    const mixed=cold(s);
    mixed.effects.push({spell:'synaptic-static',target,start:s.clock,until:s.clock+60});
    const save=Saves.save(mixed,target,'con',10,0,n=>{assert.equal(n,20);return 10});
    assert.equal(save.total,6+i);
    const check=resolve({kind:'check',dc:10,mod:0,penalty:Conditions.penalty(mixed,target,'check')},
      n=>n===20?10:3);
    assert.equal(check.total,3+i);
    s.clock+=day;
    const rest={...e,serial:i+1,revision:s.revision};
    assert.throws(()=>h.recover(s,{...rest,kind:'short-rest'}));
    assert.throws(()=>h.recover(s,{...rest,completed:false}));
    assert.throws(()=>h.recover(s,{...rest,serial:i}));
    if(i===4){assert.throws(()=>h.recover(s,rest));break}
    const next=h.recover(s,rest);
    assert.deepEqual(next,h.recover(cold(s),cold(rest)));
    assert.deepEqual(s.casters,next.casters);assert.deepEqual(s.units,next.units);
    assert.throws(()=>h.recover(next,rest));
    s=next;
  }
}
function inspectExchanged(f,out,form){
  const u=out.units[target];
  assert.equal(u.hp,8);assert.equal(u.dead,false);assert(u.adult&&u.vitalParts&&!u.deathSaves);
  assert.deepEqual(u.missingParts,[]);assert.deepEqual(u.wounds,[]);
  assert.deepEqual(u.memory,f.u.memory);assert.deepEqual(u.history,f.u.history);
  assert.equal(out.reincarnations[target].form,form);
  assert.equal([u.origin,u.subrace].filter(Boolean).join('-').toLowerCase(),form);
  assert.deepEqual(u.originDraft.ability,f.u.originDraft.ability);
  assert.deepEqual(u.originDraft.picks['class-skills'],f.u.originDraft.picks['class-skills']);
  assert.equal(u.features.includes('hellish-resistance'),form==='tiefling');
  const p=C.review(u.originDraft).profile;
  assert.deepEqual(u.saves,p.saves);assert.deepEqual(u.resist,p.resistances);
  assert.deepEqual(u.features,p.features);assert.deepEqual(u.innate,p.innate);
  assert.deepEqual(u.maxHp,p.maxHp);assert.equal(u.speed,p.speed*5);
  assert(!out.casters[target]&&!u.inventory&&!u.resources);
}
function run(h){
  const raising=h.id==='raise-dead',outputs=[],forms=[],failures=[];
  let refusals=0;
  const fresh=(actor,rank,context)=>start(h,actor,rank,context);
  function deny(fn){assert.throws(fn);refusals++}
  for(const actor of ['hero','ally'])for(const rank of [5,6,7]){
    const f=fresh(actor,rank);
    const face=raising?undefined:actor==='ally'?100:1;
    const out=finish(f,face);
    if(raising)inspectRaised(h,out);else inspectExchanged(f,out,face===1?'dragonborn':'tiefling');
    outputs.push({actor,rank,context:'field',seconds:out.clock,digest:sha(out)});
  }
  if(!raising){
    const f=fresh();
    for(const [low,high,race,sub] of bands){
      const name=[race,sub].filter(Boolean).join('-').toLowerCase();
      for(let i=low;i<=high;i++)assert.equal(percentile(i),name);
      const out=finish(f,high);
      inspectExchanged(f,out,name);
      forms.push({low,high,form:name,digest:sha(out)});
    }
    for(const n of [0,101,0.5])deny(()=>percentile(n));
    const g=fresh('ally',7);g.a.method='choose';g.a.forms=[g.a.forms[1]];
    g.a.body=g.u.remains='body';g.a.oldAge=true;
    const selected=finish(g);
    inspectExchanged(g,selected,'dwarf-hill');assert.equal(selected.units[target].maxHp,14);
  }
  for(const reason of ['willing','available',...(raising?['viable']:[])]){
    const f=fresh();f.a[reason]=false;
    if(reason==='viable')f.u.vitalParts=false;
    const out=finish(f);
    assert.deepEqual(out.units,f.s.units);
    assert(!out.revivalPenalty&&!out.reincarnations);
    failures.push({reason,paid:true,digest:sha(out)});
  }
  function time(f,n){
    f.s.clock=n-hour;f.a.end=n;return f;
  }
  const a=time(fresh(),10*day);
  assert(!finish(a,raising?undefined:14).units[target].dead);
  const b=time(fresh(),10*day+1);deny(()=>b.engine.quote(b.s,b.q));
  b.a.repose=[{verified:true,spell:'gentle-repose',death:b.a.death,target,start:1,end:2}];
  assert(!finish(b,raising?undefined:53).units[target].dead);
  b.a.repose.push(cold(b.a.repose[0]));deny(()=>b.engine.quote(b.s,b.q));
  const bad=[
    f=>f.s.blocked=true,f=>f.u.hidden=true,f=>f.u.hp=1,f=>f.u.dead=false,
    f=>f.u.type=f.a.type='undead',f=>f.u.ash=true,f=>f.a.touch=false,f=>f.a.end++,
    f=>f.a.death='different',f=>f.a.at=1,f=>f.u.position=f.a.position=point(2),
    f=>f.s.units[f.other].deathId=f.u.deathId,
    f=>f.s.units[f.other].position=point(1),f=>delete f.a.available,
    f=>f.a.willing=null,f=>f.a.reviewed=false,f=>f.a.contactFree=false,
    f=>f.s.casters[f.actor].components.items.at(-1).copper--,
    f=>f.s.casters[f.actor].components.items.at(-1).owner=f.other,
    f=>f.s.casters[f.actor].pools['slot-5'].remaining=0,
    f=>f.q.rank=f.a.rank=4,f=>f.a.actor=f.other,
    f=>f.s.effects.push({spell:'soul-cage',target,start:0,until:hour+1,item:'cage'}),
    f=>f.s.effects.push({spell:'gentle-repose',target,start:0,until:hour+1}),
    f=>f.s.effects.push({spell:'contagion',target,condition:'poisoned',until:day}),
    ...(raising?[f=>f.u.remains=f.a.body='piece',f=>f.u.vitalParts=false,
      f=>f.u.conditions.pop(),f=>f.a.afflictions[1].magical=f.u.conditions[1].magical=null]:
     [f=>f.a.forms.pop(),f=>f.a.forms[0].approved=false,f=>f.a.forms[3]=f.a.forms[4],
      f=>f.a.forms[0].picks['class-skills']=['History'],f=>f.a.hp=200,f=>f.a.adult=false,
      f=>f.u.type=f.a.type='beast',f=>f.u.maxHp++,f=>f.u.originDraft.name='Changed',
      f=>f.s.casters[target]=f.s.casters[f.other],f=>f.u.conditions.push({kind:'curse'})])
  ];
  for(const change of bad){
    const f=fresh();change(f);
    deny(()=>f.engine.quote(f.s,f.q));
  }
  for(const context of ['room','board']){
    const f=fresh('hero',5,context);deny(()=>f.engine.quote(f.s,f.q));
  }
  const g=fresh(),quote=g.engine.quote(g.s,g.q),pending=begin(g);
  g.a.willing=false;
  deny(()=>g.engine.commit(g.s,g.q,quote,null,nobody));
  for(const flip of [s=>s.localChoice.available=false,s=>s.units[target].deathId='other',
    s=>s.blocked=true,s=>s.casters[g.actor].components.items.at(-1).quantity--]){
    const mid=cold(pending);flip(mid);const prior=cold(mid);
    deny(()=>g.engine.progress(mid,mid.revision,hour,false,()=>1));assert.deepEqual(mid,prior);
  }
  const report={id:h.id,outputs,forms,failures,refusals};
  console.log(JSON.stringify(report));
}
module.exports={run};
