// Compare the installed client and frozen desktop to the 1.2 / 8.1 controls.
// Never open a campaign source, enrolled endpoint or persistent journal here.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {compileFunction}=require('node:vm'),{createRequire}=require('node:module');
const {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const frozen=v=>path.join(root,'private/zerotier44','release'+v);
const prod=path.join(root,'evidence/production');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=file=>fs.readFileSync(file,'utf8');
const original=path.join(prod,'spells/1.2/census.json');
const baseline=path.join(prod,'spells/8.1/fixtures.json');
const release='50a';

function inventory(){
  const apk=path.join(root,'ANDND-0.50.apk');
  const receipt=read(path.join(prod,'31/delivery50.log'));
  const page=execFileSync('unzip',['-p',apk,'assets/ANDND-Play.html']);
  assert(receipt.includes('INSTALLED ANDND-0.50.apk over ZeroTier. SHA-256 '+sha(fs.readFileSync(apk))));
  assert.equal(sha(page),sha(fs.readFileSync(path.join(frozen(release),'ANDND-Play.html'))));
  assert.equal(sha(read(original)),'795d68c040323b3b659bbde9325ad77d1b491030d8b6901686fc59d5ef48088a');
  const old=JSON.parse(read(original)),source47=path.join(root,old.pin);
  const source50=read(path.join(prod,'31/source50.sha256'));
  assert.equal(sha(read(source47)),old.pinSHA256);
  assert.equal(sha(source50),'c508a979b6599295bc626d237d694a32b7e378a6ed51fe646a1811a6c41f200a');
  // Keep the original inventory logic and its 0.47 reference manifest. Route
  // the loader reads to frozen code so concurrent edits cannot affect results.
  const dir=frozen(release);
  const io={readFileSync(file,encoding){
    if(file===path.join(dir,old.pin))return fs.readFileSync(source47,encoding);
    assert(Object.hasOwn(old.files,path.relative(dir,file)));
    return fs.readFileSync(file,encoding);
  }};
  let now;
  const run=compileFunction(read(path.join(__dirname,'spell-census.cjs')),['require','__dirname','process']);
  run(name=>name==='node:fs'?io:require(name),path.join(dir,'tests'),
    {argv:['node','spell-census.cjs','--json'],stdout:{write:text=>{now=JSON.parse(text)}}});
  assert.equal(now.phone.assembledSHA256,sha(page));
  assert.equal(now.phone.publicPage,sha(page));
  assert.deepEqual(Object.keys(now.files).sort(),Object.keys(old.files).sort());
  for(const [file,info] of Object.entries(now.files)){
    assert(source50.split('\n').some(line=>line.trim().split(/\s+/)[1]==='private/zerotier44/release50/'+file
      &&line.startsWith(info.current+' ')),file);
  }
  for(const field of ['levels','spells','lists','defaults','diff','releaseRestrictions','desktop','filesByContext'])
    assert.deepEqual(now[field],old[field],field);
  assert.equal(now.phone.tablesSHA256,old.phone.tablesSHA256);
  assert.deepEqual(now.phone.files,old.phone.files);
  assert.deepEqual(now.drift.sort(),['ANDND-Play.html','android/AndroidManifest.xml',
    'game/campaign.css','game/session-ui.js','game/zero-link44.js']);
  console.log('PASS installed APK receipt, frozen page and loader output agree');
  console.log('PASS',Object.keys(now.files).length,'pinned 0.50 inputs,',now.spells.length,
    'listed spell IDs and',Object.keys(now.defaults).length,'class defaults unchanged');
  console.log('Changed from frozen 0.47:',now.drift.join(', '));
}

// Same empty-room boundary as the 8.3 pilot. Use each release's actual
// desktop writer, choices, action validation, effect ledger and SQLite reader.
function yard(v,directory){
  const file=path.join(frozen(v),'campaign/dm-house43.cjs'),load=createRequire(file);
  const fixtures={
    './dm-house-sources43.cjs':{pins:{test:'empty'},sources:()=>({inventory:{entry:'yard',edition:'test'}})},
    './room-geometry43.cjs':{full:'yard',load:()=>({})},
    './dm-house-crossings43.cjs':{...load('./dm-house-crossings43.cjs'),
      bind:()=>({at:()=>[],steps:()=>[],notice(){}})},
    './dm-house-fittings43.cjs':{bind:()=>({revision:'none',options(){},seated:()=>false})},
    './dm-house-subjects43.cjs':{bind:()=>({targets:()=>[]})},
    './dm-house-incidents43.cjs':{bind:()=>({revision:'quiet',back:{turn:()=>null},explore(){}})},
    './dm-house-rooms43.cjs':{...load('./dm-house-rooms43.cjs'),localOptions(){},
      brief:s=>({place:'Practice yard',text:'A quiet, empty yard.',people:[],items:[],bag:[],facts:[],
        journal:s.members[s.actor].lines.map(line=>({line}))})}
  };
  const m={exports:{}};
  compileFunction(read(file),['require','module'],{filename:file})(
    name=>Object.hasOwn(fixtures,name)?fixtures[name]:load(name),m);
  const dm=m.exports.open(),C=load('./game-runtime.cjs').Characters;
  return load('./session-desktop40.cjs').open(directory,{...dm,start:q=>{
    C.house43.checkParty(q.partyBuild);
    return dm.start({...q,seed:1});
  }});
}

function replay(){
  assert.equal(sha(read(baseline)),'d67fff704c1a1a3c4ec4ad1505aea144404f21eeff87fafb5620ea5a8bb393e8');
  const ref=JSON.parse(read(baseline)).plays['47-2'];
  const k=require(path.join(frozen(47),'campaign/game-runtime.cjs')).Characters.house43.creator;
  const wizard={...k.defaults('wizard'),name:'Mira'};
  wizard.picks['class-book']=['longstrider','mage-armor','magic-missile','shield','feather-fall','detect-magic'];
  wizard.picks['class-prepared']=wizard.picks['class-book'].slice(0,4);
  const draft=k.party(wizard,{...k.defaults('fighter'),name:'Ari'});
  const key={play:'a'.repeat(32),width:320};
  assert.equal(sha(JSON.stringify({seed:1,...key,draft})),ref.input);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-spell-baseline-'));
  const file=path.join(dir,'sessions.sqlite3');
  let session,view;
  function choose(match){
    const action=view.actions.find(match);
    assert(action);
    view=session.handle({...key,op:'choose',choice:action.id,stamp:view.stamp,
      operation:(view.revision+1).toString(16).padStart(32,'0')});
  }
  function check(i,decision){
    const {revision,pending,sheet,actions}=view;
    assert.deepEqual({decision,revision,prepared:sheet.prepared,slots:sheet.slots,pending,
      verbs:actions.map(a=>a.verb)},ref.checkpoints[i]);
    session.close();session=null;
    const before=sha(fs.readFileSync(file));
    session=yard(release,dir);
    assert.deepEqual(session.handle({...key,op:'resume'}),view);
    assert.equal(sha(fs.readFileSync(file)),before);
  }
  try{
    session=yard(47,dir);
    view=session.handle({...key,op:'new',draft});
    choose(a=>/^Mage Armor /.test(a.label));
    check(0,'mage-armor');
    choose(a=>a.verb==='confirm');
    assert.equal(view.sheet.slots[0],1);
    choose(a=>/^Longstrider /.test(a.label));
    check(1,'longstrider');
    choose(a=>a.verb==='cancel');
    assert(!view.pending);
    assert.equal(view.sheet.slots[0],1);
    console.log('PASS 0.47 → 50a wizard with two cold reads, identical pending decisions, one debit, no cancel cost');
  }finally{session?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
inventory();
replay();
