'use strict';
// Disposable public test parties in the packaged reader. The pinned author's
// script may select offered choices, but never supplies effects or save data.
// Run from the project root. Print counts only, including on a held replay.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto'),{compileFunction}=require('node:vm');
const {isDeepStrictEqual:equal}=require('node:util');
const root=process.cwd(),args=process.argv.slice(2);
const expanded=args.includes('--expanded'),roster=expanded?'expanded':'default';
const privateRoot=path.join(root,'private/windfall/packs36/progression');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-progress-restart-'));
const hash=data=>createHash('sha256').update(data).digest('hex');
const digest=data=>hash(JSON.stringify(data));
const ids=['hero','ally'],token=n=>n.toString(16).padStart(32,'0');
const points=['tactical','before','decision','pending','resolved','returning','terminal','after'];
let stage='inputs',cursor=0,home,artifact,House,C,K,generation,Phone,Store,Session,Sync;
const get=n=>require(path.join(home,'campaign',n+'.cjs'));
function check(v){if(!v)throw Error('Comparison held')}
function ready(){
  for(const flag of ['PAUSE','TIMING'])check(!fs.existsSync(path.join(root,'private/windfall',flag)));
}
function read(file,privateOnly=false){
  const info=fs.lstatSync(file);
  check(fs.realpathSync(file)===file&&info.isFile()&&info.nlink===1&&info.uid===process.getuid());
  if(privateOnly)check(!(info.mode&0o077));
  return fs.readFileSync(file);
}
function prepare(){
  ready();
  check(args.every(a=>['--baseline','--first','--second','--capacity','--expanded','--reference'].includes(a)));
  check(args.filter(a=>['--first','--second','--capacity'].includes(a)).length<=1);
  const frozen=args.includes('--baseline');
  home=path.join(frozen?path.join(privateRoot,'baseline'):tmp,'isolated/zerotier44/disposable');
  const extras=['phone.cjs','reports.cjs','snapshot-worker.js'].map(n=>'campaign/offline/sync/'+n);
  let receipt;
  if(frozen){
    const prefix=path.join(privateRoot,'baseline'),buf=read(path.join(prefix,'manifest.json'),true);
    check(hash(buf)==='6b6cfce7cd2980f101b8ab1a80ab530c870be34e4f470b316aab0a495ccbd7cf');
    receipt=JSON.parse(buf);
    for(const file of ['ANDND-Play.html','house-worker.js'])
      check(hash(read(path.join(prefix,'assets',file),true))===receipt.artifacts[file]);
    const pins=['46ecbf9c85a987812c8e2ea2a32039cd50bd04caf269fbd4371041c42cd7db7b',
      '1b1771787808191c98a5ff274362744b74c7c79fdb45196dffca508823857dba',
      '729378f9d88f95514989c2c257de7fd08c48a0e2b70945783a8e848758339330'];
    extras.forEach((name,i)=>check(hash(read(path.join(home,name),true))===pins[i]));
  }else{
    const candidate=require(path.join(root,'campaign/offline/release/candidate.cjs')).assemble();
    receipt=candidate.receipt;
    const write=(file,data)=>{
      check(/^(campaign|game)\/[\w/-]+\.(?:cjs|js|bin|json)$/.test(file));
      const output=path.join(home,file);
      fs.mkdirSync(path.dirname(output),{recursive:true,mode:0o700});
      fs.writeFileSync(output,data,{mode:0o600,flag:'wx'});
    };
    for(const [file,data] of candidate.desktop)write(file,data);
    for(const name of extras){
      const data=read(path.join(root,name));
      if(!Object.hasOwn(receipt.inventory,name))write(name,data);
      else check(hash(data)===receipt.inventory[name]);
    }
  }
  for(const [file,expected] of Object.entries(receipt.inventory))
    check(hash(read(path.join(home,file),true))===expected);
  artifact=receipt.artifacts.desktop;
  C=get('game-runtime').Characters;K=C.house43.creator;
  House=get('dm-house43');generation=get('offline/pack/read').generation;
  check(generation===receipt.artifacts.generation);
  Phone=get('offline/sync/phone');Store=get('offline/sync/sqlite');
  Session=get('session-desktop40');Sync=get('offline/sync/desktop');
}
function helper(relative,pin,imported){
  const file=path.join(root,relative),raw=read(file,relative.startsWith('private/'));
  check(hash(raw)===pin);
  const mod={exports:{}};
  compileFunction(raw.toString(),['module','require','__dirname','__filename'],{filename:file})(
    mod,id=>id.startsWith('node:')?require(id):imported(id),path.dirname(file),file);
  return mod.exports;
}
function publicTest(name,pin){
  return helper('tests/'+name+'.cjs',pin,id=>{
    check(/^\.\.\/campaign\/[\w/-]+\.cjs$/.test(id));
    return require(path.join(home,'tests',id));
  });
}
function reference(mode){
  const dm=House.open(),commands=[];
  const inventory=read(path.join(root,'private/campaigns/production-source/house/inventory43.json'),true);
  check(hash(inventory)==='fcf9f19b939d3bc486e53e35ee9caa67ed1139b8f04391569710e0d55bb2847c');
  let approaches=0,passes=0,prior,bonusStrikes=0;
  function chosen(state,op,predicate=()=>true){
    const choice=dm.scene(state).actions.find(a=>a.op===op&&predicate(a));
    check(choice);
    let result=choose(state,{head:dm.head(state),id:choice.id});
    if(result.play.pending){
      const yes=dm.view(result).actions.find(a=>a.verb==='confirm');
      check(yes);result=choose(result,{head:dm.head(result),id:yes.id});
    }
    return result;
  }
  function choose(state,q){
    cursor=commands.length;
    const action=dm.scene(state).actions.find(a=>a.id===q.id);
    check(action&&q.head===dm.head(state));
    // Current entrances require the measured approach. The second return
    // alternates turns, so wait legally before completing the same crossing.
    if(action.op==='go'){
      const edge=dm.view(state).actions.find(a=>a.id===q.id);
      check(edge);
      if(edge.atSite===false){
        const road=dm.observe(state,true).exits.find(e=>e.id===q.id)?.path;
        check(road?.length>1&&edge.passageKey);
        let moved=chosen(state,'step',a=>equal(a.target,road[1]));approaches++;
        if(moved.play.actor!==state.play.actor){moved=chosen(moved,'pass');passes++}
        const crossing=dm.view(moved).actions.find(a=>a.passageKey===edge.passageKey);
        check(moved.play.actor===state.play.actor&&crossing&&crossing.atSite!==false);
        return choose(moved,{id:crossing.id,head:dm.head(moved)});
      }
    }
    const routine=dm.routine(state).includes(q.id);
    const next=dm.choose(state,{...q,...(routine?{routine:1}:{})});
    if(!state.play.journey?.outcome&&next.play.journey?.outcome){
      check(!prior);prior=state;
    }
    commands.push({id:q.id,actor:state.play.actor,advance:q.advance,routine,head:dm.head(next)});
    return next;
  }
  const f=helper('private/campaigns/production-source/house/checks43.cjs',
    'a6997721d57a57bb4f87f9b7ee6f9291b05ae6c96a25ecd436c6cf09236e5372',id=>{
      const n=path.basename(id,'.cjs');
      if(n==='dm-house-sources43')return {sources:()=>({...get(n).sources(),inventory:JSON.parse(inventory)})};
      return n==='dm-house43'?{open:()=>({...dm,choose})}:get(n);
    });
  // Keep the earlier expanded-party exercise's explicit high-roll setup
  // separate from the ordinary builder defaults. Neither route uses fast XP.
  const draft=expanded?K.party(...['tarocchi','pugilist'].map((cls,i)=>
    K.adjust({...K.defaults(cls),...(!i?{background:'Urchin'}:{}),ability:K.rollAbilities(()=>6)}))):
    K.party(K.adjust({...K.defaults('fighter'),background:'Urchin'}),K.defaults('wizard'));
  C.house43.checkParty(draft);
  const api={...f,player(seed){
    const p=f.player(seed,draft);
    // Keep the independently issued immutable checkpoints for comparison.
    p.snapshot=()=>({state:p.s(),head:dm.head(p.s())});
    if(expanded){
      // The historical attack selector ended the Pugilist's turn with
      // an offered bonus attack still available. Use the current menu.
      const send=p.send;
      p.send=(offer,extra)=>{
        const bonus=p.s().play.fight&&p.s().play.actor==='ally'&&/^End [Tt]urn/.test(offer.label)&&
          p.offers().find(a=>/^Bonus strike/.test(a.label));
        if(bonus)bonusStrikes++;
        return send(bonus||offer,extra);
      };
    }
    p.advance=()=>{
      const s=p.s(),actor=dm.member(s,s.play.actor),level=actor.level+1;
      check(s.play.awards.members[s.play.actor].queue[0]?.level===level);
      const picks=C.house43.level(actor,level).picks;
      p.send(p.find('advance'),{advance:{level,picks}});
    };
    return p;
  }};
  const joined=helper('private/campaigns/production-source/house/joined43.cjs',
    '103ada331a7abfdb311c3bdb9e1cf46fb41f74d6cacc4d7c35f79884fda815fe',id=>{
      check(id==='./checks43.cjs');return api;
    });
  const result=joined.journey(mode),end=result.after.state.play;
  check(commands.length===end.revision&&!end.campaign&&!!end.journey?.outcome&&!end.ending);
  const boundary=result.returning.state.play,landed=result.terminal.state.play;
  check(boundary.awards.stage===1&&!boundary.journey?.outcome&&landed.awards.stage===2);
  check(landed.journey.outcome===end.journey.outcome&&end.crossings===landed.crossings);
  check(end.resolution&&end.resolution===landed.resolution&&end.resolution===result.resolved.state.play.resolution);
  check(ids.every(id=>equal(landed.members[id].position,end.members[id].position)));
  check(equal(draft,end.partyBuild)&&result.pending.state.play.pending&&!result.resolved.state.play.pending);
  const goals=f.x.conditions.milestones;
  check(goals.length===2&&end.awards.stage===goals.length);
  const checkpoints=new Map();
  for(const key of points){
    const {state,head}=result[key],s=dm.restore(state,head);
    const effects=dm.verifiedEffects(s),view=dm.view(s);
    checkpoints.set(s.play.revision,{key,head,state,effects,view});
  }
  const awards=checkpoints.get(end.revision).effects.events.filter(e=>['earn','claim'].includes(e.kind));
  check(awards.length===8&&checkpoints.size===points.length);
  for(const {proof,level} of goals)for(const role of ids){
    const pair=awards.filter(e=>e.target===role&&e.cause===proof);
    check(pair.length===2&&pair[0].kind==='earn'&&pair[1].kind==='claim'&&
      pair[0].revision<pair[1].revision&&pair.every(e=>e.level===level&&equal(e.audience,[role])));
  }
  check(prior&&prior.play.revision+1===landed.revision&&prior.play.pending?.op==='go');
  if(!args.includes('--baseline')){
    check(end.history.filter(cmd=>cmd.returnTogether===1).length===1);
    check(landed.history.at(-1).returnTogether===1&&landed.history.at(-1).worldRevision);
    check(landed.members.hero.place===landed.members.ally.place&&!equal(landed.members.hero.position,landed.members.ally.position));
    check(ids.every(k=>landed.members[k].status==='alive'&&!landed.members[k].emerged&&landed.members[k].position));
    const events=checkpoints.get(landed.revision).effects.events;
    check(events.filter(e=>e.revision===landed.revision&&e.kind==='earn').length===2);
    check(events.filter(e=>e.revision===landed.revision&&e.kind==='repeat'&&e.audience.length===2).length===1);
  }
  check(!expanded||bonusStrikes>0);
  return {dm,prior,commands,bonusStrikes,start:result.start,approaches,passes,checkpoints,resolution:end.resolution,ending:end.journey.outcome};
}
function refused(fn){
  let failed=false;
  try{fn()}catch{failed=true}
  check(failed);
}
async function replay(mode){
  ready();stage='reference';cursor=0;
  const ref=reference(mode);
  const {play,seed,partyBuild:draft}=ref.start,width=mode==='first'?320:390;
  const directory=path.join(tmp,mode,'phone');
  const stats={width,roster,bonusStrikes:ref.bonusStrikes,choices:0,approaches:ref.approaches,passes:ref.passes,checkpoints:0,
    cold:0,dropped:0,duplicates:0,stale:0,unearned:0,claims:{hero:0,ally:0}};
  let store,phone,cp,view,stamp;
  function open(){
    store?.close();
    store=Store.open(directory);
    phone=Phone.open({dm:House.open(),generation,store});
  }
  function inspect(){
    cp=phone.checkpoint(play,value=>{view=value.view;stamp=value.stamp});
    check(cp.revision===cursor&&view.head===cp.snapshot.head&&cp.prefs.revision===0);
    check(!cp.prefs.values.houseLevels&&phone.status(play).pending===cursor+1);
  }
  function restart(){
    ready();stage='cold resume';
    const raw=store.read(play),before=digest([cp,view,stamp]);
    open();inspect();inspect();
    check(store.read(play)===raw&&digest([cp,view,stamp])===before);
    stats.cold++;
  }
  function denied(request){
    const raw=store.read(play);
    refused(()=>phone.commit(request));
    check(store.read(play)===raw);
  }
  function compare(point){
    stage='checkpoint';
    const {state,effects,head}=cp.snapshot;
    check(head===point.head&&equal(state,point.state));
    check(equal(effects,point.effects)&&equal(view,point.view));
    for(const role of ids){
      const member=state.play.sheets[role],ledger=effects.actors[role],award=state.play.awards.members[role];
      check(award.level===member.level&&ledger.level===member.level&&!!ledger.pending===!!award.queue.length);
      const claims=effects.events.filter(e=>e.kind==='claim'&&e.target===role);
      check(stats.claims[role]===claims.length&&claims.every((e,n)=>e.level===n+2));
      check(equal(claims.map(e=>e.data),member.advances??[]));
    }
    stats.checkpoints++;
  }
  try{
    stage='new';cursor=0;open();
    phone.commit({op:'new',operation:token(1),play,width,draft,seed});inspect();
    for(const command of ref.commands){
      stage='choose';
      const {id,actor,advance,routine}=command;
      check(view.actor===actor&&view.actions.some(a=>a.id===id));
      const request={op:'choose',operation:token(cursor+2),play,width,stamp,choice:id,routine:Number(routine)};
      if(!cursor){
        denied({...request,advance:{level:2,picks:{}}});stats.unearned++;
      }
      if(cursor===ref.prior.play.revision){
        restart();
        check(cp.snapshot.head===ref.dm.head(ref.prior)&&equal(cp.snapshot.state,ref.prior));
      }
      if(advance){
        stage='earned choice';
        const active=cp.snapshot.state.play.sheets[actor];
        const pending=cp.snapshot.effects.actors[actor].pending;
        check(pending.level===active.level+1&&advance.level===pending.level);
        check(equal(advance.picks,C.house43.level(active,pending.level).picks));
        denied({...request,advance:{...advance,level:advance.level+1}});stats.unearned++;
        request.advance=advance;
      }
      // Deliberately discard the return value. Read the durable save through
      // the same routine as a lost worker reply. No automatic resubmission.
      stage='commit';phone.commit(request);cursor++;inspect();stats.choices++;
      check(cp.snapshot.head===command.head);
      if(advance){
        stats.claims[actor]++;stats.dropped++;
        check(cp.snapshot.state.play.sheets[actor].level===advance.level);
        restart();
        stage='duplicate';
        const raw=store.read(play);
        check(phone.commit(request).digest===cp.digest&&raw===store.read(play));stats.duplicates++;
        denied({...request,operation:token(10000+cursor)});stats.stale++;
        denied({...request,advance:{...advance,level:advance.level+1}});stats.stale++;
      }
      const point=ref.checkpoints.get(cursor);
      if(point){
        compare(point);
        if(['tactical','before','pending','resolved','returning','terminal'].includes(point.key))restart();
      }
    }
    check(stats.checkpoints===points.length&&ids.every(k=>stats.claims[k]===2));
    check(stats.dropped===4&&stats.duplicates===4&&stats.stale===8&&stats.unearned===5);
    if(mode==='first'&&!expanded&&!args.includes('--baseline'))Object.assign(stats,legacy(ref));
    stage='backup';
    const proof=await backup({mode,play,width,cp,stamp,raw:store.read(play)});
    return {resolution:ref.resolution,stats:{...stats,...proof}};
  }finally{store?.close()}
}
async function run(){
  prepare();
  if(args.includes('--capacity')){
    stage='capacity';
    const result=await require('./overnight-progression-limits.cjs').capacity({home,tmp,get,ready});
    console.log(JSON.stringify({artifact,...result}));
    return;
  }
  const modes=args.includes('--first')?['first']:args.includes('--second')?['second']:['first','second'];
  const routes=[];
  for(const mode of modes){
    if(args.includes('--reference')){
      stage='reference';ready();
      const r=reference(mode),s=r.checkpoints.get(r.commands.length).state.play;
      routes.push({resolution:r.resolution});
      console.log(JSON.stringify({artifact,roster,choices:r.commands.length,levels:ids.map(k=>s.sheets[k].level),
        together:s.members.hero.place===s.members.ally.place,bonusStrikes:r.bonusStrikes}));
      continue;
    }
    const r=await replay(mode);routes.push(r);
    console.log(JSON.stringify({artifact,...r.stats}));
  }
  // The same survival summary may follow two different recorded decisions.
  if(routes.length===2)check(routes[0].resolution!==routes[1].resolution);
}
run().catch(error=>{
  const site=error.stack?.match(/progression-restart\.cjs:(\d+):/);
  console.error('Progression held',stage,cursor,site?.[1]??'');
  process.exitCode=1;
}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
// Same transaction adapter as the worker's offline snapshot regression.
// The receiver and the session it rebuilds are separate SQLite owners.
async function backup({mode,play,width,cp,stamp,raw}){
  const directory=path.join(tmp,mode,'backup'),records=new Map(),key=k=>JSON.stringify(k);
  const tx=(_,cb)=>new Promise(done=>{
    const read=result=>{const r={result};queueMicrotask(()=>r.onsuccess?.());return r};
    cb({get:k=>read(structuredClone(records.get(key(k)))),getKey:k=>read(records.has(key(k))?k:undefined),
      put:(v,k)=>records.set(key(k),structuredClone(v)),delete:k=>records.delete(key(k))},done);
  });
  const source=read(path.join(home,'campaign/offline/sync/snapshot-worker.js')).toString();
  const outbox=new Function(source+';return SnapshotOutbox')();
  const scope={generation:cp.generation,revision:cp.reader,rules:cp.rules};
  let worker=outbox(tx,scope),receiver,parts=0,backed=false;
  function reopen(){
    receiver?.close();
    receiver=Sync.open({directory,dm:House.open(),generation});
    worker=outbox(tx,scope);
  }
  try{
    reopen();
    for(;;){
      const q=await worker.request(play,raw);
      if(!q)break;
      check(q.kind==='snapshot'&&++parts<=256);
      const reply=receiver.handle(q);
      check(reply.state==='more'||reply.state==='backed');
      if(reply.state==='backed'){
        check(!backed&&reply.after===cp.digest&&reply.count===cp.revision+1);
        reopen();check(equal(receiver.handle(q),reply));backed=true;
      }
      const update=await worker.receive(q,reply,raw);
      if(update.after)raw=update.after;
    }
    const after=JSON.parse(raw).data;
    check(backed&&!after.queue.length&&after.local.digest===cp.digest);
  }finally{receiver?.close()}
  stage='recovered journal';
  const journal=get('session-journal40').open(directory);
  try{
    const restored=journal.read(play);
    check(restored.revision===cp.revision&&equal(restored.snapshot,cp.snapshot));
  }finally{journal.close()}
  stage='paired read';
  const {paired}=publicTest('production-desktop43','218ddde4629c218894e0cbbcd347433a8dc0865b2e2b2342bc7fc2a45741d410');
  const request={op:'resume',play,width};
  const session=Session.openCampaigns(directory,House.open(),C.house43);
  try{
    const send=await paired(session),view=await send(request),again=await send(request);
    check(equal(view,again)&&view.stamp===stamp&&view.revision===cp.revision);
    const s=cp.snapshot.state.play,member=s.sheets[s.actor];
    check(view.actor===s.actor&&view.sheet.level===member.level&&view.sheet.hp===member.hp);
    check(equal(view.sheet.slots,member.slots));
  }finally{session.close()}
  return {backup:1,backupParts:parts,backupRetry:1,pairedReads:2};
}
// Hold old journals to their own outcome and digest. Upgrading never moves
// a traveler or claims a level as a side effect of reading the save.
function legacy(ref){
  ready();stage='previous queue';
  const {dm,prior,commands,start:{play,partyBuild:draft}}=ref;
  const {bind}=get('offline/sync/engine'),engine=bind(dm,generation);
  const state=prior,revision=state.play.revision,head=dm.head(state);
  const snapshot={play,adapter:dm.revision,head,state,draft,effects:dm.verifiedEffects(state)};
  const cp=engine.wrap(play,{revision,snapshot},{v:1,revision:0,values:{}});
  const {stamp}=engine.inspect(cp);
  const q={play,width:320,op:'choose',choice:commands[revision].id,operation:token(3100),stamp,routine:0};
  check(state.play.pending?.op==='go');
  check(engine.entry(cp,q).next.snapshot.head===commands[revision].head);
  refused(()=>engine.entry(cp,{...q,returnTogether:1}));
  refused(()=>dm.choose(state,{head,id:q.choice,returnTogether:1}));
  const stats={oldQueued:0,oldResumed:0,cancelled:0,continued:0};
  for(const kind of ['withPriorReturn','withPriorContent']){
    stage=kind==='withPriorReturn'?'prior split':'prior terminal';
    const old=dm[kind](reader=>bind(reader,generation).entry(cp,q).next);
    check(!old.snapshot.state.play.history.at(-1).returnTogether);
    const queued=engine.entry(cp,q,old.digest).next;
    check(queued.digest===old.digest&&equal(queued.snapshot,old.snapshot));stats.oldQueued++;
    const fresh=House.open(),opened=fresh.restore(structuredClone(old.snapshot.state),old.snapshot.head);
    check(equal(fresh.verifiedEffects(opened),old.snapshot.effects));stats.oldResumed++;
    const original=opened.play,split=kind==='withPriorReturn',last=original.actor;
    check(original.awards.stage===2);
    check(split?original.journey?.outcome===ref.ending&&!original.ending:
      original.ending===ref.ending&&!original.journey);
    const waiting=ids.find(k=>k!==last);
    check(original.members[waiting].emerged&&original.members[waiting].status==='alive');
    function offer(s,op){return fresh.scene(s).actions.find(a=>a.op===op)}
    function use(s,op,advance){
      const choice=offer(s,op);check(choice);
      return fresh.choose(s,{head:fresh.head(s),id:choice.id,...(advance?{advance}:{})});
    }
    if(split)check(!offer(opened,'continue'));
    // The existing subjects can claim in either order without moving.
    const claim=s=>{
      const a=fresh.member(s,s.play.actor);
      check(a.level===2&&s.play.awards.members[s.play.actor].queue[0]?.level===3);
      return use(s,'advance',{level:3,picks:C.house43.level(a,3).picks});
    };
    const advanced=claim(opened),both=claim(use(advanced,'switch'));
    check(both.play.actor===waiting&&equal(both.play.members[waiting].position,original.members[waiting].position));
    const recover=offer(both,'continue');
    check(recover&&fresh.view(both).actions.some(a=>a.id===recover.id&&a.verb==='go'&&a.exterior));
    const pending=use(both,'continue'),cancelled=use(pending,'cancel');
    check(equal(cancelled.play.members,both.play.members)&&equal(cancelled.play.awards,both.play.awards));
    stats.cancelled++;
    const again=use(cancelled,'continue'),joined=use(again,'confirm'),s=joined.play;
    check(s.journey?.outcome===ref.ending&&s.play===play&&s.actor===waiting);
    check(s.members.hero.place===s.members.ally.place&&!equal(s.members.hero.position,s.members.ally.position));
    check(ids.every(k=>s.members[k].position&&!s.members[k].emerged&&!s.members[k].bound));
    if(split)check(equal(s.members[last].position,original.members[last].position));
    check(equal(s.sheets,both.play.sheets)&&equal(s.awards,both.play.awards));
    check(s.crossings===both.play.crossings&&!offer(joined,'continue'));
    refused(()=>fresh.choose(joined,{head:fresh.head(joined),id:recover.id}));
    const cold=House.open(),loaded=cold.restore(structuredClone(joined),fresh.head(joined));
    check(equal(cold.view(loaded),fresh.view(joined))&&equal(cold.verifiedEffects(loaded),fresh.verifiedEffects(joined)));
    stats.continued++;
  }
  return stats;
}
