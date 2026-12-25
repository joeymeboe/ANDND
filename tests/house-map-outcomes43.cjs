'use strict';
// Observe only disposable, approved journeys. No permissions or outcome
// decisions live here. In particular, pending progression must not reopen
// the exploration layer when a character has already finished.
const fs=require('node:fs'),path=require('node:path');
const {isDeepStrictEqual:eq}=require('node:util');
const G=require('../campaign/room-geometry43.cjs'),World=require('../campaign/room-house43.cjs');
const source=path.resolve(__dirname,'../private/campaigns/production-source/house');
const {check}=G;
function joined(DM,revision){
  const {journey}=require(path.join(source,'joined43.cjs'));
  const counts={branches:0,checkpoints:0,clears:0,interruptions:0,cold:0,labels:0,stale:0};
  let previous;
  for(const mode of ['first','second']){
    const trip=journey(mode),dm=DM.open(),world=World.open(dm);
    check(trip.dm.revision===revision&&dm.revision===revision);
    const states=new Map();
    for(const stage of ['tactical','before','decision','pending','resolved','returning','terminal','after'])
      states.set(trip[stage].state.play.revision,stage);
    check(states.size===8);
    let s=dm.start(trip.start);
    for(const cmd of trip.commands){
      s=dm.choose(s,{...cmd,head:dm.head(s)});
      const stage=states.get(s.play.revision);
      if(!stage)continue;
      const expected=trip[stage],o=dm.observe(s);
      check(expected.head===dm.head(s)&&eq(s,expected.state));
      const packet=world.present(s),links=packet.chart?.chart?.floors.flatMap(f=>f.links.filter(l=>!l.passive))??[];
      check(packet.head===o.head&&packet.actor===o.actor);
      if(o.concluded||o.combat){
        check(packet.chart===null&&packet.frame===null);counts.clears++;
      }else{
        check(packet.chart&&packet.chart.revision===s.play.revision);
        for(const l of links){
          check(o.exits.some(e=>e.id===l.id&&o.known.includes(e.token)&&o.trail.exits[e.token]===l.label));
          counts.labels++;
        }
      }
      if(stage==='pending'){
        check(o.pending&&!links.length&&!packet.frame&&!packet.chart.trail.exits.length);
        counts.interruptions++;
      }
      if(stage==='pending'||stage==='returning'){
        const cold=DM.open(),restored=cold.restore(expected.state,expected.head);
        check(eq(World.open(cold).present(restored),packet));counts.cold++;
        if(previous){
          let denied=false;
          try{world.present(s,{head:previous[stage].head})}catch{denied=true}
          check(denied);counts.stale++;
        }
      }
      counts.checkpoints++;
    }
    if(previous)check(eq(previous.start,trip.start)&&previous.after.head!==trip.after.head);
    previous=trip;counts.branches++;
  }
  check(counts.checkpoints===16&&counts.interruptions===2&&counts.cold===4&&counts.stale===2);
  console.log('PASS branched map restores',revision,counts);
}
function run(){
  check(path.resolve('.')===path.resolve(__dirname,'..'));
  for(const [name,pin] of Object.entries({
    checks43:'a6997721d57a57bb4f87f9b7ee6f9291b05ae6c96a25ecd436c6cf09236e5372',
    joined43:'103ada331a7abfdb311c3bdb9e1cf46fb41f74d6cacc4d7c35f79884fda815fe',
    outcomes43:'ede25821174b0f349ebd5046be14d9ebcafcc9992365840af3033b9545afdac5'
  })){
    const file=path.join(source,name+'.cjs'),m=fs.lstatSync(file);
    check(m.isFile()&&m.nlink===1&&m.uid===process.getuid()&&!(m.mode&0o077)&&fs.realpathSync(file)===file);
    check(G.hash(fs.readFileSync(file))===pin);
  }
  const {journey}=require(path.join(source,'outcomes43.cjs'));
  const counts={restores:0,clears:0,stale:0,resumes:0};
  const DM=require('../campaign/dm-house43.cjs');
  const revision=DM.open().revision;
  if(process.argv.includes('--joined'))return joined(DM,revision);
  for(const mode of ['pause','defeat','survivor','both']){
    const {dm,terminal,after,commands}=journey(mode);
    const fresh=DM.open(),world=World.open(fresh),api=World.bind(fresh,G.full);
    check(dm.revision===revision&&fresh.revision===revision);
    let s=fresh.restore(terminal.state,terminal.head);
    // An encounter may finish without another choice. Use the actual
    // predecessor even when the fixture captures the same endpoint twice.
    const previous=fresh.steps(s).at(-2).head;
    check(previous&&previous!==terminal.head);
    counts.restores++;
    for(;;){
      const head=fresh.head(s),{play,actor,revision}=s.play,stamp={play,actor,revision,head};
      check(fresh.observe(s).concluded&&api.present(s,stamp)===null);
      check(api.passage(s,stamp,{id:'retired',revision})===null);
      for(const width of [320,390]){
        check(eq(world.present(s,{...stamp,width}),{head,actor,frame:null,chart:null}));
        counts.clears++;
      }
      let denied=false;
      try{world.present(s,{head:previous})}catch{denied=true}
      check(denied);counts.stale++;
      if(revision===commands.length)break;
      s=fresh.choose(s,{head,...commands[revision]});
    }
    check(fresh.head(s)===after.head&&eq(s,after.state));
    if(mode==='pause'){
      const resume=fresh.view(s).actions.find(c=>c.verb==='resume');
      s=fresh.choose(s,{id:resume.id,head:fresh.head(s)});
      const r=world.present(s);
      check(r.head===fresh.head(s)&&!r.frame&&r.chart?.trail.visits.length&&!r.chart.chart);
      counts.resumes++;
    }
  }
  console.log('PASS cleared and reopened maps',revision,counts);
}
try{run()}catch(e){
  const lines=e.stack?.split('\n').map(l=>l.match(/house-map-outcomes43\.cjs:(\d+)/)?.[1]).filter(Boolean);
  console.error('HOLD local ending maps',lines);process.exitCode=1;
}
