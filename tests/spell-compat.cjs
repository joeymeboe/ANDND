// 8.1. Public synthetic inputs only. Frozen readers require the installed
// desktop content, but no production journals, phone transport or provider.
// As in production-journeys40, fix only the seed for the temporary start.
// No scene text, routes, raw states, IDs, maps or journals may leave this test.
'use strict';
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {isDeepStrictEqual:same}=require('node:util');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const baseline=path.join(root,'evidence/production/spells/8.1/fixtures.json');
const digest=value=>createHash('sha256').update(value).digest('hex');
const hash=value=>digest(JSON.stringify(value));
const check=ok=>{if(!ok)throw Error('Mismatch')};
const frozen=v=>path.join(root,'private/zerotier44','release'+v);
const load=(v,file)=>require(path.join(frozen(v),'campaign',file+'.cjs'));
const desktop=v=>load(v,'session-desktop40');
let stage='initialization';

// Pin the public release records plus the executable files used by these
// fixtures. A frozen release may include path adjustments to find its data.
function inputs(version){
  const manifest=fs.readFileSync(path.join(root,'evidence/production/31/source'+version+'.sha256'));
  const rows=['game/spell-data.js','game/creator-spells43.js','game/house-choices43.js',
    'game/characters.js','game/tactics.js','game/dm-tactics.js','game/creator-classes.js',
    'campaign/game-runtime.cjs','campaign/session-desktop40.cjs','campaign/session-journal40.cjs',
    'campaign/dm-session40.cjs','campaign/dm-encounter40.cjs','campaign/dm-house43.cjs',
    'campaign/session-powers43.cjs'].map(file=>{
      const full=path.join(frozen(version),file),sum=digest(fs.readFileSync(full));
      const name=path.relative(root,full);
      const row=manifest.toString().split('\n').find(line=>line.endsWith('  '+name));
      if(row)check(row===sum+'  '+name);
      return [file,sum];
    });
  return {manifest:digest(manifest),modules:hash(rows)};
}

function draftFor(C,gen){
  if(gen===0)return C.defaults('wizard');
  const K=gen===1?C.creator:C.house43.creator;
  const wizard={...K.defaults('wizard'),name:'Mira'};
  if(gen===2){
    wizard.picks['class-book']=['longstrider','mage-armor','magic-missile','shield','feather-fall','detect-magic'];
    wizard.picks['class-prepared']=wizard.picks['class-book'].slice(0,4);
  }
  return K.party(wizard,{...K.defaults('fighter'),name:'Ari'});
}

// Search only currently offered, discovered links in the two earlier editions.
// Pass actual decisions through the writer, never synthesize a combat snapshot.
function approach(dm,start){
  const target=dm.catalog().encounter.at, queue=[[start,[]]],seen=new Set();
  for(const [state,path] of queue){
    const scene=dm.scene(state);
    if(scene.at.hero===target)return path;
    if(seen.has(scene.at.hero))continue;
    seen.add(scene.at.hero);
    for(const a of scene.actions)if(a.verb==='go'&&a.mode!=='discovery-required')
      queue.push([dm.choose(state,{head:scene.head,id:a.id}),[...path,a.id]]);
  }
  throw Error('Route unavailable');
}

function fixture(directory,version,gen){
  const C=load(version,'game-runtime').Characters;
  const house=gen===2;
  const dm=house?load(version,'dm-house43').open():load(version,'dm-session40').open({creator:gen===1});
  const seed=1,draft=draftFor(C,gen),key={play:'a'.repeat(32),width:320};
  let state,writer,view;
  const fixed={...dm,start:q=>dm.start({...q,seed}),restore:(s,h)=>state=dm.restore(s,h)};
  const id='reader '+version+' / creator '+gen;
  const choose=predicate=>{
    const a=view.actions.find(predicate);
    check(a);
    view=writer.handle({...key,op:'choose',choice:a.id,stamp:view.stamp,
      operation:(view.revision+1).toString(16).padStart(32,'0')});
  };
  const action=re=>choose(a=>re.test(a.label));
  const verb=name=>choose(a=>a.verb===name);
  const checkpoints=[];
  // Compare full projections in memory. Retain just public facts about the
  // synthetic caster and the expected type of decision for later checks.
  function pin(decision,slots){
    stage=id+' / '+decision;
    check(view.pending&&view.role==='wizard'&&view.actor==='hero'&&same(view.sheet.slots,[slots,0,0]));
    check(view.actions.some(a=>decision==='shield'?/^Cast Shield/.test(a.label):a.verb==='confirm'));
    if(decision!=='shield'){
      const names={'mage-armor':'Mage Armor',longstrider:'Longstrider','magic-missile':'Magic Missile'};
      check(view.actions.some(a=>a.verb==='confirm'&&a.label.includes(names[decision])));
      check(view.actions.some(a=>a.verb==='cancel'));
    }
    const summary={decision,revision:view.revision,prepared:view.sheet.prepared,
      slots:view.sheet.slots,pending:view.pending,verbs:view.actions.map(a=>a.verb)};
    const before=fs.readFileSync(path.join(directory,'sessions.sqlite3'));
    for(const v of version===47?[47,47]:[version,version,47]){
      stage=id+' / '+decision+' / resume '+v;
      const reader=desktop(v).openPlaytest(directory);
      try{
        const after=reader.handle({...key,op:'resume'});
        check(same(after,view));
      }finally{reader.close()}
    }
    check(before.equals(fs.readFileSync(path.join(directory,'sessions.sqlite3'))));
    checkpoints.push(summary);
    stage=id+' / follow-up '+decision;
  }
  try{
    stage=id+' / start';
    writer=house?desktop(version).openCampaigns(directory,fixed,C.house43):
      desktop(version).open(directory,fixed,load(version,'room-session40').open(fixed));
    view=writer.handle({...key,op:'new',draft});
    check(view.sheet.slots[0]===2);
    if(house){
      action(/^Mage Armor /);
      pin('mage-armor',2);
      verb('confirm');
      check(view.sheet.slots[0]===1&&!view.pending);
      action(/^Longstrider /);
      pin('longstrider',1);
    }else{
      verb('group');
      for(const id of approach(dm,state))choose(a=>a.id===id);
      verb('encounter');
      action(/^Go /);
      verb('continue');
      pin('shield',2);
      action(/^Cast Shield/);
      check(view.sheet.slots[0]===1);
      for(let i=0;i<8&&!view.actions.some(a=>/^Cast Magic Missile /.test(a.label));i++){
        if(state.battle.review)verb('confirm');
        else if(view.actions.some(a=>/^Dodge/.test(a.label)))action(/^Dodge/);
        else action(/^End Turn/);
      }
      action(/^Cast Magic Missile /);
      pin('magic-missile',1);
    }
    return {input:hash({seed,...key,draft}),checkpoints};
  }finally{writer?.close()}
}

function run(){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'spell-compat-'));
  try{
    const results={format:1,inputs:{},plays:{}};
    for(const version of [44,45,46,47]){
      stage='pin modules '+version;
      results.inputs[version]=inputs(version);
      for(const gen of version===46?[0,1,2]:[2]){
        const tag=version+'-'+gen;
        results.plays[tag]=fixture(path.join(tmp,tag),version,gen);
      }
    }
    check(same(results.plays['44-2'],results.plays['45-2']));
    check(same(results.plays['46-2'],results.plays['47-2']));
    stage='compare recorded fixtures';
    if(process.argv[2]==='--summaries')console.log(JSON.stringify(results,null,2));
    else{
      check(same(results,JSON.parse(fs.readFileSync(baseline,'utf8'))));
      console.log('PASS spell compatibility 8.1 · 6 disposable plays · 12 checkpoints · 24 same-reader and 10 cross-release reopens · unchanged journals');
    }
  }finally{fs.rmSync(tmp,{force:true,recursive:true})}
}
try{run()}catch{console.error('Spell compatibility failed at '+stage);process.exitCode=1}
