// Feed only the reviewed derived JSON on stdin. Never print fields, identifiers,
// raw errors or hashes of the input. All trial actors and histories are ephemeral.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const {Area,Characters:C,DMRules:R,Square:S,createTactics}=require('../campaign/game-runtime.cjs');
const host=require('../campaign/production-rules.cjs').createRules(C);
const map=require('../campaign/square.json');
const load=name=>fs.readFileSync(path.join(__dirname,'..','game',name+'.js'),'utf8');
const shared=vm.runInNewContext(load('player-content')+'\n;'+load('party')+'\n;({PlayerContent,Party})',
  {Area,Characters:C,DMRules:R});
const {Party,PlayerContent}=shared;
const count={sheets:0,checks:0,party:0,combat:0,restores:0,refusals:0};
let stage='read';
function reject(fn){assert.throws(fn);count.refusals++}
const mod=n=>Math.floor((n-10)/2);
const copy=structuredClone;

function verify(actor){
  stage='sheet comparison';
  const snapshot=JSON.stringify(actor),p=C.profile(actor),a=host.sheet(actor);
  assert.equal(a.level,actor.level);
  assert.equal(a.pack.revision,actor.custom.revision);
  assert.equal(a.pack.id,actor.custom.id);
  assert.deepEqual(a.pack.choices,actor.custom.options.map(o=>o.id));
  assert.deepEqual(a.scores,actor.scores);
  assert.equal(p.proficiency,3);
  const trained=[...actor.skills,'Perception','Survival'];
  assert.deepEqual([...a.skills].sort(),trained.sort());
  assert.deepEqual([...a.saves].sort(),['con','str']);
  const dc=13;
  function compare(q,expected){
    const passive=q.kind==='passive',faces=passive?[]:[10];
    const before=R.preview(a,q);
    assert.equal(before.dice,passive?0:1);assert.equal(before.modifier,expected);
    const r=host.compare(actor,q,faces);
    assert.deepEqual(R.resolve(a,q,faces),r);
    assert.equal(r.modifier,expected);
    assert.equal(r.total,10+expected);
    assert.equal(r.success,10+expected>=dc);
    count.checks++;
  }
  for(const ability of C.abilities){
    const base=mod(actor.scores[ability]);
    compare({kind:'ability',ability,dc},base);
    const expected=base+(['con','str'].includes(ability)?3:0);
    compare({kind:'save',ability,dc},expected);
    assert.equal(p.saves[ability],expected);
  }
  for(const [skill,ability] of Object.entries(C.skillAbilities)){
    const expected=mod(actor.scores[ability])+(trained.includes(skill)?3:0);
    assert.equal(p.skills[skill],expected);
    for(const kind of ['skill','passive'])compare({kind,skill,ability,dc},expected);
  }
  stage='party controls';
  for(const skill of ['Insight','Survival'])for(const tired of [false,true]){
    const who=tired?{...actor,fatigue:1}:actor;
    const s={actors:{hero:who},seed:1},roll=Party.skillRoll(s,'hero',skill,12);
    const request={kind:'skill',ability:'wis',skill,dc:12,effects:tired?{exhaustion:1}:{}};
    const expected=R.resolve(host.sheet(who),request,tired?[5,8]:[5]);
    assert.equal(roll.total,expected.total);assert.equal(roll.die,expected.selected);
    assert.equal(roll.bonus,expected.modifier);
    if(tired)assert.deepEqual([...roll.disadvantage],[5,8]);
    count.party++;
  }
  stage='controller comparisons';
  const m=S.map(map);
  for(const tired of [false,true]){
    // A second initiative die changes who may act. Keep 10804 for the
    // rested run. Seed 551 gives the tired hero 9 and 6, followed by 2, 2.
    const initial=S.create(map,tired?551:10804,actor.cls,C.defaults(actor.cls,actor.custom));
    const who={...actor,potions:1,dead:false,fatigue:tired?1:0};
    const scene={...initial,actors:{...initial.actors,hero:who}};
    const T=createTactics(m.adapter(scene)),b=T.create(scene,scene.floor,{guardian:scene.foe.hp});
    const opening=b.rolls.filter(d=>d.kind==='initiative'&&d.actorId==='hero');
    assert.equal(opening.length,tired?2:1);
    assert.equal(b.units.hero.initiative,host.battle(who,{kind:'initiative',command:1},opening).total);
    assert.equal(T.owner(b),'hero');
    const action=(state,aim)=>T.step(state,'hero',{kind:'act',aim});
    const guarded=action(b,{action:'brace'});
    assert.equal(guarded.units.hero.moxie,who.moxie-1);
    assert.equal(guarded.units.hero.bonus,false);
    reject(()=>action(guarded,{action:'brace'}));
    const near=action(b,{action:'move',cell:{q:3,r:2}});
    const result=action(near,{action:'grapple',target:'guardian'});
    const rolls=result.rolls.slice(near.rolls.length);
    const faces=rolls.filter(r=>r.kind==='athletics').map(r=>r.value);
    const enemy=near.units.guardian.profile;
    const other=rolls.find(r=>r.kind==='resist').value+Math.max(enemy.strCheck??enemy.strSave,enemy.dexCheck??enemy.dexSave);
    const resolved=R.resolve(host.sheet(who),{kind:'skill',ability:'str',skill:'Athletics',dc:13,
      effects:tired?{exhaustion:1}:{}},faces);
    assert.equal(faces.length,tired?2:1);
    assert.equal(result.units.guardian.grabbedBy==='hero',resolved.total>other);
    assert(result.log.some(x=>x.includes('Athletics '+resolved.total+' vs '+other)));
    count.combat++;
  }
  stage='receipt recovery';
  const request={kind:'skill',ability:'wis',skill:'Survival',dc:12};
  const source={version:R.version,id:'trial',actors:[actor],grants:[],
    decisions:[{id:'choose',actor:'hero',request,grants:[]}]};
  const commands=['prepare','roll','confirm'].map((verb,revision)=>({actor:'hero',decision:'choose',
    request:'step'+revision,revision,verb,...(revision===1?{faces:[10]}:revision===2?{bonus:{}}:{})}));
  const s=host.session(source),end=commands.reduce(s.send,s.start());
  assert.deepEqual(end.entries.at(-1).result,R.resolve(a,request,[10]));
  const pending=s.checkpoint(commands.slice(0,2).reduce(s.send,s.start()));
  for(let prefix=0;prefix<=3;prefix++){
    const before=commands.slice(0,prefix).reduce(s.send,s.start()),cp=s.checkpoint(before);
    const fresh=host.session(copy(source)),again=fresh.restore(cp.text,cp.head);
    assert.deepEqual(commands.slice(prefix).reduce(fresh.send,again),end);
    if(prefix)assert.deepEqual(fresh.send(again,commands[prefix-1]),before);
    count.restores++;
  }
  stage='version and definition controls';
  for(const mutate of [p=>p.revision++,p=>p.options[0].name='Synthetic change']){
    const other=copy(actor);mutate(other.custom);
    reject(()=>PlayerContent.read(JSON.stringify(other.custom)));
    reject(()=>host.sheet(other));
    reject(()=>host.session({...source,actors:[other]}).restore(pending.text,pending.head));
  }
  reject(()=>host.session({...source,version:'unknown'}));
  assert.equal(JSON.stringify(actor),snapshot);
  count.sheets++;
  return pending;
}

try{
  const input=fs.readFileSync(0,'utf8');
  const pack=PlayerContent.read(input);
  assert(PlayerContent.independent(pack));
  const baseline=JSON.stringify(pack);
  const draft=C.defaults(pack.id,pack);
  const options=C.options(pack.id,draft.background,pack);
  const skills=options.skills;
  let variants=0;
  for(const scores of options.scores){
    const first=C.create({...draft,scores}),next=C.levelUp(first);
    assert.equal(first.level,5);assert.equal(next.level,6);
    assert.equal(next.moxie,C.profile(next).maxMoxie);
    assert.equal(next.moxie,first.moxie+1);
    verify(first);verify(next);
    stage='training combinations';
    for(let i=0;i<skills.length;i++)for(let j=i+1;j<skills.length;j++){
      const actor=C.create({...draft,scores,skills:[skills[i],skills[j]]});
      for(const candidate of [actor,C.levelUp(actor)]){
        const a=host.sheet(candidate),p=C.profile(candidate);
        for(const skill of Object.keys(C.skillAbilities)){
          const request={kind:'skill',ability:C.skillAbilities[skill],skill,dc:13};
          assert.equal(R.preview(a,request).modifier,p.skills[skill]);
        }
        variants++;
      }
    }
  }
  assert.equal(JSON.stringify(pack),baseline);
  assert(count.sheets>=2&&variants>0);
  console.log('PASS reviewed independent sheet at levels 5 and 6, both supported score arrays, all legal class skill pairs on the default background.');
  console.log('PASS',count.sheets,'primary sheets,',count.checks,'ability, save, skill and passive results,',variants,'training variants with all 18 modifiers.');
  console.log('PASS',count.party,'party rolls,',count.combat,'combat comparisons with normal and exhausted checks, separate feature costs and repeated spend refused.');
  console.log('PASS',count.restores,'in-memory prefix restores and',count.refusals,'refusals including changed revision, changed definition and invalid rules version.');
  console.log('LIMIT reviewed trial only. Synthetic actors, isolated combat states and in-memory receipts. No player files, PDF, native UI, provider or network.');
}catch{
  console.error('FAIL independent sheet verification during',stage);
  process.exitCode=1;
}
