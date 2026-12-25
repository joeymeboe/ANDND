'use strict';
// Pipe --produce into --verify to validate recovery in a second process.
// Only synthetic fixtures are used. No storage, service or release inputs.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {createHash}=require('node:crypto');
const {Area:A,AreaPlay:P,Square:S,Characters:C}=require('../campaign/game-runtime.cjs');
const R=require('../game/dm-rules.js');
const {createRules}=require('../campaign/production-rules.cjs');
const host=createRules(C);
const root=path.resolve(__dirname,'..'), read=file=>fs.readFileSync(path.join(root,file),'utf8');
const sha=text=>createHash('sha256').update(text).digest('hex');
const browser=vm.runInNewContext(['area','spell-data','dm-rules','player-content','characters','party']
  .map(name=>read('game/'+name+'.js')).join('\n;')+'\n;({PlayerContent,Characters,DMRules,Party})',{TextEncoder});
const wizard=C.intro('wizard'),fighter=C.intro('fighter','ally');
const perception={kind:'skill',ability:'wis',skill:'Perception',dc:14};
const save={kind:'save',ability:'dex',dc:13};
const watch={...perception,kind:'passive'};
const ability={kind:'ability',ability:'dex',dc:13};
const tools=['flute'];
const tool={...ability,tool:'flute',effects:{help:true,lucky:true},combat:true,
  helper:{actor:'ally',action:'aid-1',canAttempt:true,cooperative:true}};
const config=()=>({
  version:R.version,id:'public-decision',actors:[wizard,fighter],traits:{hero:{lucky:true,tools},ally:{tools}},
  grants:[{actor:'hero',id:'g',type:'guidance'},{actor:'hero',id:'i',type:'inspiration',sides:6},
    {actor:'hero',id:'r',type:'resistance'}],
  decisions:[
    ['look',watch,[]],['perform',tool,['g','i']],['repeat',tool,[]],
    ['listen',perception,['g','i']],['save',{...save,effects:{bane:true,bless:true}},['i','r']],
    ['last',save,['r','i']]
  ].map(([id,request,grants])=>({id,actor:'hero',request,grants}))
});
const cmd=(revision,verb,decision,more={})=>({revision,request:'op'+revision,actor:'hero',decision,verb,...more});
const tape=[];
for(const [id,roll,bonus] of [
  ['look',{faces:[]},{}],['perform'],['perform',{faces:[1,3],reroll:{index:0,face:5}},{guidance:2}],
  ['listen',{faces:[10]},{}],['save',{faces:[7],bane:4},{bless:2,resistance:3,inspiration:3}],
  ['last',{faces:[12]},{}]
]){
  tape.push(cmd(tape.length,'prepare',id));
  if(roll){
    tape.push(cmd(tape.length,'roll',id,roll));
    tape.push(cmd(tape.length,'confirm',id,{bonus}));
  }else tape.push(cmd(tape.length,'cancel',id));
}
function checkpoints(){
  const s=host.session(config());
  let state=s.start();
  const records=[s.checkpoint(state)];
  for(const command of tape){
    state=s.send(state,command);
    records.push(s.checkpoint(state));
  }
  return records;
}
let denied=0;
function refuse(fn){assert.throws(fn);denied++}
function recovery(records){
  const s=host.session(config());
  assert.equal(records.length,tape.length+1);
  const restored=records.map(({text,head})=>s.restore(text,head));
  const end=restored.at(-1);
  assert.deepEqual(end.spent,['g','r','i']);
  assert.deepEqual(end.entries.filter(x=>x.result).map(x=>[x.result.total,x.result.success]),
    [[14,true],[11,false],[14,true],[13,true],[14,true]]);
  assert.deepEqual(end.entries[7].result.costs,[{actor:'ally',resource:'action',id:'aid-1',amount:1}]);
  assert.deepEqual(restored[5].spent,[]);
  for(const [i,state] of restored.entries()){
    assert.deepEqual(tape.slice(i).reduce(s.send,state),end);
    if(i)assert.deepEqual(s.send(state,tape[i-1]),state);
    refuse(()=>s.restore(records[i].text,records[(i+1)%records.length].head));
  }
  const issued=restored[7];
  refuse(()=>s.send(issued,cmd(7,'cancel','perform')));
  refuse(()=>s.send(issued,cmd(7,'roll','perform',{faces:[20,20]})));
  refuse(()=>s.send(issued,{...tape[7],actor:'ally'}));
  refuse(()=>s.send(issued,{...tape[7],bonus:{guidance:4,inspiration:7}}));
  refuse(()=>s.send(restored[8],cmd(8,'prepare','repeat')));
  refuse(()=>s.send(restored[10],cmd(10,'confirm','listen',{bonus:{guidance:1}})));
  refuse(()=>s.send(restored[16],cmd(16,'confirm','last',{bonus:{resistance:1}})));
  refuse(()=>s.send(restored[16],cmd(16,'confirm','last',{bonus:{inspiration:1}})));
  refuse(()=>s.send(end,{...tape[7],bonus:{guidance:4}}));
  assert.deepEqual(s.checkpoint(issued),records[7]);
  const changed=structuredClone(end);
  changed.entries[6].command.reroll.face=18;
  const bytes=JSON.stringify(changed);
  refuse(()=>s.restore(bytes,sha(bytes)));
  for(const mutate of [o=>o.version='future',o=>o.traits.ally.tools=[],o=>o.traits.hero.tools=[],
    o=>o.decisions[1].request.helper.canAttempt=false,o=>o.decisions[1].request.helper.cooperative=false,
    o=>o.decisions[1].request.helper.actor='hero',o=>delete o.decisions[1].request.helper.action,
    o=>o.decisions[1].request.effects.guidance=true,o=>o.grants[0].actor='ally']){
    const x=structuredClone(config());mutate(x);refuse(()=>host.session(x));
  }
  console.log('PASS',records.length,'prefix restores and',tape.length,'exact retries. No second grant or helper action.');
}
function math(){
  const B=browser.DMRules;
  assert.equal(B.version,'5e-2014.1');
  const scores=[-5,-4,-4,-3,-3,-2,-2,-1,-1,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10];
  scores.forEach((n,i)=>assert.equal(B.mod(i+1),n));
  const helper=host.sheet(fighter,{tools});
  for(const [i,pb] of [2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,6,6,6,6].entries()){
    assert.equal(B.proficiency(i+1),pb);
    const a={...host.sheet(wizard,{tools,expertise:['Perception'],jack:true,lucky:true}),level:i+1};
    for(const [q,mod] of [[perception,2+pb],[ability,2],[{...ability,tool:'flute'},2+pb],
      [save,2],[{...save,ability:'int'},3+pb],[{...perception,effects:{expertise:true}},2+2*pb],
      [{...ability,effects:{jack:true}},2+(pb>>1)],
      [{...perception,ability:'str',effects:{alternate:true}},-1+pb]]){
      const target={...q,dc:mod+10};
      for(const face of [1,9,10,20]){
        const result=B.resolve(a,target,[face]);
        assert.deepEqual([result.modifier,result.selected,result.total,result.success],[mod,face,mod+face,face>=10]);
        assert.deepEqual(structuredClone(result),R.resolve(a,target,[face]));
      }
    }
    const req={...tool,helper:{...tool.helper,actor:helper}};
    const r=B.resolve(a,req,{faces:[5,1],reroll:{index:1,face:13}});
    assert.equal(r.total,15+pb);
    assert.equal(r.costs[0].actor,'ally');
  }
  const w=host.sheet(wizard), f=host.sheet(fighter);
  for(const [a,q,e,mode,faces,total] of [
    [w,watch,{poisoned:true},'disadvantage',[],9],
    [w,{...watch,advantage:2},{frightened:true},'normal',[],14],
    [w,watch,{blinded:true,sense:'sight'},'normal',[],null],
    [w,save,{stunned:true},'normal',[],null],
    [w,save,{exhaustion:3,dodge:true},'normal',[10],12],
    [w,save,{restrained:true},'disadvantage',[20,9],11],
    [f,{...perception,skill:'Stealth',ability:'dex'},{},'disadvantage',[15,3],5]
  ]){
    const r=R.resolve(a,{...q,effects:e},faces);
    assert.deepEqual([r.mode,r.total,r.autoFail],[mode,total,total===null]);
  }
  for(const invalid of [{...save,skill:'Stealth'}, {...ability,dc:31},{...ability,hp:1},
    {...perception,ability:'str'},{...perception,version:'other'}, {...ability,effects:{unknown:true}},
    {...watch,effects:{guidance:true}},{...ability,effects:{jack:true}},
    {...perception,effects:{expertise:true}},{...ability,effects:{lucky:true}},
    {...ability,tool:'flute'}, {...ability,effects:{help:true}}])refuse(()=>R.preview(w,invalid));
  for(const bad of [{hp:0},{level:21},{skills:['Insight','Insight']},{saves:['unknown']},
    {scores:{...w.scores,wis:0}},{saveBonus:2}])refuse(()=>R.preview({...w,...bad},perception));
  for(const bad of [[0],[21],[9,9],[true],[],{faces:[3],bonus:99}])refuse(()=>R.resolve(w,ability,bad));
  refuse(()=>R.resolve(w,{...save,effects:{bane:true}},[10]));
  console.log('PASS 30 scores, 20 levels, 640 independent comparison cases in both browser script and CommonJS, plus conditional controls.');
}
function eligibility(){
  const a=host.sheet(wizard,{lucky:true,jack:true,expertise:['Perception']});
  const conditional=[
    [perception,{deafened:true,sense:'hearing'},[],null],
    [save,{paralyzed:true},[],null],
    [save,{exhaustion:2},[7],9],
    [save,{exhaustion:3},[7,5],7],
    [save,{dodge:true},[7,11],13],
    [watch,{frightened:true},[],9],
    [{...watch,advantage:20},{},[],19],
    [watch,{expertise:true,jack:true},[],16],
    [ability,{guidance:true},{faces:[10],guidance:4},16],
    [save,{resistance:true,bless:true,bane:true},{faces:[9],resistance:2,bless:3,bane:1},15],
    [save,{bless:true},[10],12],
    [{...ability,disadvantage:1},{lucky:true},{faces:[1,1],reroll:{index:0,face:20}},3],
    [{...ability,advantage:1},{lucky:true},{faces:[2,1],reroll:{index:1,face:20}},22]
  ];
  for(const [q,effects,roll,total] of conditional){
    const r=R.resolve(a,{...q,effects},roll);
    assert.equal(r.total,total);
    if(total===null)assert.equal(r.success,false);
  }
  for(const n of [6,8,10,12]){
    const q={...ability,effects:{inspiration:n}};
    assert.equal(R.resolve(a,q,{faces:[3],inspiration:n}).total,5+n);
    refuse(()=>R.resolve(a,q,{faces:[3],inspiration:n+1}));
  }
  for(const [q,effects] of [
    [save,{exhaustion:6}],[save,{guidance:true}],[save,{help:true}],[save,{expertise:true}],
    [save,{jack:true}],[save,{sense:'sight'}],[save,{dodge:true,restrained:true}],
    [save,{dodge:true,exhaustion:5}],[ability,{resistance:true}],[ability,{bless:true}],
    [ability,{bane:true}],[ability,{inspiration:20}],[ability,{alternate:true}],
    [watch,{inspiration:8}],[watch,{lucky:true}]
  ])refuse(()=>R.preview(a,{...q,effects}));
  for(const [q,roll] of [
    [{...ability,effects:{lucky:true}},{faces:[2],reroll:{index:0,face:12}}],
    [{...ability,effects:{lucky:true}},{faces:[1],reroll:{index:1,face:12}}],
    [{...ability,effects:{guidance:true}},{faces:[1],guidance:0}],
    [{...save,effects:{stunned:true}},{faces:[],bless:1}],
    [{...save,effects:{paralyzed:true}},[1]],[watch,[2]],[ability,{faces:[1],guidance:3}]
  ])refuse(()=>R.resolve(a,q,roll));
  console.log('PASS',conditional.length,'independent effect cases and all four inspiration sizes.');
}
function currentConsumers(){
  const {Party,Characters:Ch}=browser;
  let count=0;
  for(const cls of ['wizard','fighter'])for(const skill of ['Insight','Survival']){
    const actor=Ch.create(Ch.defaults(cls));
    const state={actors:{hero:actor},seed:1};
    const roll=Party.skillRoll(state,'hero',skill,12);
    const r=host.compare(actor,{...perception,skill,dc:12},[5]);
    assert.deepEqual([roll.die,roll.bonus,roll.total],[5,r.modifier,r.total]);
    assert.equal(state.seed,1015568748);
    count++;
  }
  const sheet=C.profile(wizard);
  for(const changed of [{proficiency:5},{skills:{...sheet.skills,Stealth:10}},{saves:{...sheet.saves,dex:1}}])
    refuse(()=>R.fromCharacter({profile:()=>({...sheet,...changed})},wizard));
  for(const option of [{...wizard,custom:{format:'andnd-class-2',id:'unknown',revision:1,options:[]}},
    {...fighter,inventory:[]}])refuse(()=>host.sheet(option));
  const story=require('../campaign/production-world.cjs').sample();
  const world=require('../game/dm-world.js').compile(story);
  const outcomes=new Set();
  for(const seed of [1,2]){
    let s=world.create('trial',seed);
    for(const id of 'ask promise confirm out up negotiate'.split(' '))s=world.step(s,world.request(s,id));
    assert.equal(s.rolls.length,0);
    const cp=world.save(s),cmd=world.request(s,'confirm');
    const n=world.step(world.restore(cp.text,cp.head),cmd);
    assert.equal(world.step(n,cmd),n);
    assert.equal(n.rolls.length,1);
    const [r]=n.rolls;
    assert.equal(r.total,r.face+3);assert.equal(r.passed,r.total>=12);
    outcomes.add(r.passed);
  }
  assert.equal(outcomes.size,2);
  console.log('PASS',count,'Party skill controls. DMWorld both outcomes after confirmation restore and exact retry.');
}
function shared(){
  const w=host.sheet(wizard),f=host.sheet(fighter);
  const one=(actor,face)=>({actor,request:ability,faces:[face]});
  for(const [n,winner] of [[9,'right'],[10,'tie'],[11,'left']])
    assert.equal(R.contest(one(w,n),one(f,10)).winner,winner);
  for(const [size,half] of [[3,2],[4,2]])for(let count=0;count<=size;count++){
    const members=Array.from({length:size},(_,i)=>one({...w,id:'m'+i},i<count?11:10));
    const result=R.group(members);
    assert.deepEqual([result.passed,result.success],[count,count>=half]);
    assert.equal(R.group(members.reverse()).success,result.success);
  }
  refuse(()=>R.group([one(w,10),one(w,11)]));
  refuse(()=>R.group([one(w,10),{...one(f,11),request:perception}]));
  const help={...ability,combat:true,effects:{help:true},
    helper:{actor:{...f,id:'third'},canAttempt:true,cooperative:true,action:'act-1'}};
  refuse(()=>R.group([w,f].map(actor=>({actor,request:help,faces:[8,9]}))));
  console.log('PASS three contest outcomes and nine group thresholds in both orders. Repeated helpers refused.');
}
function consumers(){
  let count=0;
  const builds=[wizard,fighter,C.legacy()];
  for(const cls of ['wizard','fighter'])for(const kit of Object.keys(C.options(cls).kits)){
    const a=C.equip(C.create(C.defaults(cls)),kit);
    builds.push(a,C.levelUp(a,cls==='fighter'?'con':undefined));
  }
  for(const a of builds){
    for(const [skill,ability] of Object.entries(C.skillAbilities)){
      for(const kind of ['skill','passive']){
        const q={kind,skill,ability,dc:13};
        const faces=kind==='passive'?[]:skill==='Stealth'&&a.cls==='fighter'?[10,4]:[10];
        assert.equal(host.compare(a,q,faces).modifier,C.skill(a,skill));
        count++;
      }
    }
    for(const ability of C.abilities){
      assert.equal(host.tactical(a,{...save,ability},[9]).modifier,C.profile(a).saves[ability]);
      count++;
    }
  }
  const area=A.read(A.pack({format:1,revision:1,campaign:'public',area:'dock',title:'Survey',
    startLevel:1,rules:'5e-2014',entry:'dock',places:[{id:'dock',name:'Dock',text:'A rope lies on the dock.'}],
    people:[],items:[],routes:[],clock:null,facts:[{id:'wet',knows:[],text:'The rope is wet.'}],
    events:[{id:'look',on:'check',at:'dock',label:'Observe',skill:'Stealth',dc:13,fact:'wet'}]}));
  for(const actor of [wizard,fighter]){
    let state=P.create(area,{play:'f'.repeat(24),seed:2,rng:2});
    const send=action=>state=P.step(area,state,P.request(area,state,action));
    if(actor.id==='ally')send({verb:'switch'});
    send({verb:'check',id:'look'});assert.equal(state.rolls.length,0);
    send({verb:'confirm'});
    const r=host.reader(actor,area.events[0],state.rolls[0]);
    assert.equal(r.success,state.known[actor.id].includes('wet'));
    refuse(()=>host.reader(actor,area.events[0],{...state.rolls[0],add:99}));
    refuse(()=>host.reader(actor,area.events[0],{...state.rolls[0],actor:'absent'}));
  }
  // Observe a real game save against knockdown after declining a reaction.
  const map=require('../campaign/square.json');
  let state=S.create(map,3,'wizard');
  const step=cmd=>state=S.step(map,state,cmd);
  step({kind:'engage'});
  step({kind:'tactic',actorId:'guardian',intent:{kind:'auto'}});
  step({kind:'tactic',actorId:'hero',intent:{kind:'react',accept:false}});
  const roll=state.battle.rolls.find(r=>r.kind==='knockdown');
  assert(roll);
  const result=host.tactical(state.actors[roll.actorId],{...save,ability:'str'},[roll.value]);
  assert.equal(!result.success,state.battle.units[roll.actorId].prone);
  refuse(()=>host.tactical(state.actors[roll.actorId],ability,[roll.value]));
  console.log('PASS',count,'sheet comparisons with the prior 2014 modules, two live reader controls on synthetic state and one tactical save.');
}
function packed(){
  const {Characters:Ch,PlayerContent:U}=browser;
  const pack=U.read(read('examples/lantern-player.json'));
  const choices=Object.fromEntries(pack.options.map(o=>[o.kind,o.id]));
  const actor=Ch.create({...Ch.defaults(),custom:U.select(pack,'wizard',{...choices,class:'keeper'}),
    skills:['Investigation','History']});
  const api=createRules(Ch);
  const a=api.sheet(actor);
  assert.equal(a.pack.revision,1);
  assert.equal(a.pack.choices.length,8);
  assert.equal(api.compare(actor,{...perception,ability:'dex',skill:'Stealth'},[10]).modifier,5);
  assert.equal(api.compare(Ch.levelUp(actor),perception,[10]).modifier,2);
  const source={id:'lantern',version:R.version,actors:[actor],decisions:[
    {actor:'hero',id:'read',request:watch,grants:[]}],grants:[]};
  const s=api.session(source);
  const cp=s.checkpoint(s.send(s.start(),cmd(0,'prepare','read')));
  for(const change of [p=>p.revision++,p=>p.options[0].name='Changed']){
    const changed=structuredClone(source);change(changed.actors[0].custom);
    refuse(()=>api.session(changed).restore(cp.text,cp.head));
  }
  console.log('PASS item 32 public sample with eight selections, level-up and pack pinning.');
}
if(process.argv[2]==='--produce')process.stdout.write(JSON.stringify(checkpoints()));
else{
  const external=process.argv[2]==='--verify';
  const records=external?JSON.parse(fs.readFileSync(0,'utf8')):checkpoints();
  const cases={math,eligibility,shared,consumers,packed,currentConsumers,recovery:()=>recovery(records)};
  const inventory=read('evidence/production/02/coverage.md');
  const required=[...inventory.matchAll(/^\| `(R\d\d)\.(\w+)` \|/gm)].map(x=>x[1]+'.'+x[2]);
  assert.deepEqual(required,Object.keys(cases).map((name,i)=>'R0'+(i+1)+'.'+name));
  for(const [i,id] of required.entries()){
    const before=denied;
    Object.values(cases)[i]();
    assert(denied>before);
    console.log('PASS',id,'refusals',denied-before);
  }
  console.log('PASS',denied,'negative cases. Recovery mode',external?'fresh process':'in process');
  for(const file of ['game/dm-rules.js','campaign/production-rules.cjs','tests/production-rules.cjs',
    'game/characters.js','game/player-content.js','game/party.js','game/dm-world.js','examples/lantern-player.json',
    'campaign/game-runtime.cjs','tests/production-rules-browser.cjs','campaign/production-world-fixture.js',
    'campaign/rules-expansion/modifiers.cjs','campaign/rules-expansion/grants.cjs','campaign/rules-expansion/record.cjs',
    'evidence/production/02/coverage.md'])
    console.log('SHA-256',file,sha(read(file)));
}
