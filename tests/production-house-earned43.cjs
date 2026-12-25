'use strict';
// Restricted fixture. Only counts and a reviewed edition can leave this check.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {isDeepStrictEqual:eq}=require('node:util');
const {digest}=require('../campaign/rules-expansion/record.cjs');
const {paired}=require('./production-desktop43.cjs');
const desktop=require('../campaign/session-desktop40.cjs');
const journal=require('../campaign/session-journal40.cjs');
const {Characters:C}=require('../campaign/game-runtime.cjs');
const House=require('../campaign/dm-house43.cjs');
let stage='fixture',decision=0;
function check(ok){if(!ok)throw Error('Comparison held')}
function fixture(mode){
  // Match the same restricted helper revisions as the DM's board check.
  const dir=path.resolve(__dirname,'../private/campaigns/production-source/house');
  for(const [name,hash] of Object.entries({
    checks43:'a6997721d57a57bb4f87f9b7ee6f9291b05ae6c96a25ecd436c6cf09236e5372',
    ...(mode?{joined43:'103ada331a7abfdb311c3bdb9e1cf46fb41f74d6cacc4d7c35f79884fda815fe'}:
      {earned43:'85ce1a206caca377bba488530b71e2049e704a16ab28827cb83efa721f64217b'})
  })){
    const file=path.join(dir,name+'.cjs'),info=fs.lstatSync(file);
    check(fs.realpathSync(file)===file&&info.isFile()&&info.nlink===1&&!(info.mode&0o077)&&
      info.uid===process.getuid()&&digest(fs.readFileSync(file))===hash);
  }
  return require(path.join(dir,mode?'joined43.cjs':'earned43.cjs')).journey(mode);
}
async function run(mode){
  stage='fixture';decision=0;
  const journey=fixture(mode);
  const {dm:reference,start,commands,before,after}=journey;
  const {play,seed,partyBuild:draft}=start,width=mode==='second'?390:320;
  const points=new Map((mode?['tactical','before','decision','pending','resolved','returning','terminal','after']:
    ['before','after']).map(name=>[journey[name].state.play.revision,journey[name]]));
  const n=before.state.play.revision;
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-earned-'));
  let store,send,v,restores=0,claims=0;
  const claimed={hero:0,ally:0};
  let omitted=false;
  const resume=()=>send({op:'resume',play,width});
  async function open(folder='host'){
    stage='reader';
    store?.close();
    const dm=House.open();
    check(dm.revision===reference.revision);
    // Pin only this disposable play to the fixture seed. The host generates
    // real seeds normally and offers no seed parameter over the wire.
    const reader={...dm,start:q=>dm.start({...q,seed})};
    store=desktop.openCampaigns(path.join(root,'private',folder),reader);
    send=await paired(store);
  }
  async function cold(expected,folder){
    await open(folder);
    stage='cold resume';
    v=await resume();restores++;
    if(expected)check(eq(v,expected));
    check(v.revision===decision);
  }
  function compare(point){
    stage='journal comparison';
    const db=journal.open(path.join(root,'private','host'));
    try{
      const {revision,snapshot:s}=db.read(play);
      check(revision===decision&&s.head===point.head&&eq(s.state,point.state));
      const replay=reference.restore(s.state,point.head),view=reference.view(replay);
      check(v.actor===view.actor&&eq(v.actions,view.actions)&&eq(v.journal,view.journal.map(r=>r.line)));
      check(!v.encounter||!v.chart);
      if(mode&&point===journey.terminal)check(!v.outcome&&v.actions.length);
      if(mode&&point===after)check(!!v.outcome&&!v.actions.length&&!v.chart);
      for(const id of ['hero','ally']){
        const a=reference.member(replay,id);
        check(s.effects.actors[id].level===a.level);
        check(!!s.effects.actors[id].pending===!!replay.play.awards.members[id].queue.length);
        check(s.effects.events.filter(e=>e.kind==='claim'&&e.target===id).length===claimed[id]);
        if(v.actor===id){
          check(v.sheet.hp===a.hp&&v.sheet.level===a.level&&eq(v.sheet.slots,a.slots));
          const rows=reference.carried(replay,id);
          const removed=a.inventory.filter(item=>!rows.some(t=>t.id===item.id));
          if(removed.length)omitted=true;
          for(const item of removed)check(!v.sheet.carried.includes(item.name));
          const stock=replay.play.members[id].equipment;
          let spent=0;
          for(const type of ['torch','oil','candle']){
            const original=rows.reduce((n,item)=>n+item.quantity*(item.type===type?1:
              item.contents?.find(i=>i.type===type)?.quantity||0),0);
            if(!original)continue;
            check(v.sheet.supplies.some(t=>t.toLowerCase()===type+' × '+stock[type]+' / '+original));
            if(type!=='candle')spent+=100*(original-stock[type]);
          }
          check(v.sheet.loadHundredths===C.profile(a).loadHundredths-spent-
            removed.reduce((n,t)=>n+t.quantity*(t.weightHundredths||0),0));
        }
      }
    }finally{db.close()}
  }
  try{
    fs.mkdirSync(path.join(root,'private'),{mode:0o700});
    await open();
    stage='start';
    v=await send({op:'new',play,width,draft});
    for(const cmd of commands){
      stage='offer';
      check(v.revision===decision&&v.actions.some(a=>a.id===cmd.id));
      const q={op:'choose',play,width,choice:cmd.id,stamp:v.stamp,
        operation:(decision+1).toString(16).padStart(32,'0')};
      const actor=v.actor;
      if(cmd.advance){
        stage='review';
        check(v.advance&&claimed[actor]===cmd.advance.level-2&&!v.advance.draft.ally);
        let a=C.creator2.actor(v.advance.draft,actor);
        for(const step of v.advance.advances)a=C.growth.apply(a,step);
        if(v.advance.preparedAt===2)a=C.longRest(a);
        check(a.id===actor&&a.level===v.sheet.level&&a.level+1===cmd.advance.level);
        const {picks}=C.growth.options(a,cmd.advance.level,cmd.advance.picks);
        check(eq(picks,cmd.advance.picks));
        q.advance={level:cmd.advance.level,picks};
        if(!points.has(decision))await cold(v);
      }
      const drop=!!cmd.advance&&!claims||mode&&decision===journey.pending.state.play.revision;
      stage='transfer';
      v=await send(q,drop);
      decision++;
      if(drop){
        await cold();
        stage='stale request';
        let refused=false;
        try{store.handle(q)}catch{refused=true}
        check(refused&&eq(v,await resume()));
      }
      if(cmd.advance){
        check(v.actor===actor&&v.sheet.level===cmd.advance.level&&!v.advance);
        claimed[actor]++;claims++;
      }
      if(!mode&&decision===n-1)await cold(v);
      if(points.has(decision)){
        compare(points.get(decision));
        if(!drop)await cold(v);
      }
    }
    check(claims===(mode?4:2)&&claimed.hero===claimed.ally);
    if(mode==='first')check(omitted);
    stage='backup';
    const campaign=path.join(root,'campaign');
    fs.mkdirSync(campaign);
    for(const name of ['session-backup40.cjs','session-journal40.cjs'])
      fs.copyFileSync(path.join(__dirname,'../campaign',name),path.join(campaign,name));
    const backup=require(path.join(campaign,'session-backup40.cjs'));
    const receipt=await backup.backup('private/host','award');
    check(eq(receipt,await backup.restore('award','private/recovered')));
    await cold(v,'recovered');
    console.log('PASS earned development route',reference.revision,{decisions:decision,claims,restores},
      'matched continuous state, private review, dropped reply, duplicate refusal, independent backup.');
    return {start,head:after.head,revision:reference.revision};
  }finally{store?.close();fs.rmSync(root,{recursive:true,force:true})}
}
async function main(){
  if(process.argv.length===2)return run();
  check(process.argv.length===3&&process.argv[2]==='--joined');
  const first=await run('first'),second=await run('second');
  check(first.revision===second.revision&&eq(first.start,second.start)&&first.head!==second.head);
  console.log('PASS same input and edition, two distinct final checkpoints.');
}
module.exports={fixture};
if(require.main===module)main().catch(err=>{
  const line=err.stack.split('\n').find(x=>x.includes('production-house-earned43.cjs:')&&!x.includes('at check'))?.match(/cjs:(\d+)/)?.[1];
  console.error('HOLD earned check',stage,'after',decision,'decisions, test line',line);process.exitCode=1;
});
