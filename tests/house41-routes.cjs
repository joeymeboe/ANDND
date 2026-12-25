'use strict';
// #41.1.2. Translate the pinned disposable journeys once. The UI driver
// receives visible offer descriptors, never a saved play or a choice ID.
const fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module'),{compileFunction}=require('node:vm');
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:eq}=require('node:util');
const base=path.resolve(__dirname,'..'),release=path.join(base,'private/zerotier44/release98a');
const output=path.join(base,'private/death-house-playthrough/r1/1.2/routes.json');
const hash=b=>createHash('sha256').update(b).digest('hex');
const check=ok=>{if(!ok)throw Error('Route comparison held')};
const staged=name=>require(path.join(release,'campaign',name+'.cjs'));
const roles=['hero','ally'];
let stage='source',checkpoint='';
function restricted(file,pin){
  const stat=fs.lstatSync(file);
  check(fs.realpathSync(file)===file&&stat.isFile()&&stat.uid===process.getuid()&&stat.nlink===1&&!(stat.mode&0o077));
  const bytes=fs.readFileSync(file);
  if(pin)check(hash(bytes)===pin);
  return bytes.toString();
}
// Like overnight-progression-route, select the current creator and default
// level choices. All actions, dice and awards still come from the reader.
function original(name,C){
  const root=path.join(base,'private/campaigns/production-source/house');
  const file=path.join(root,'joined43.cjs'),helper=path.join(root,'checks43.cjs');
  const text=restricted(file,'103ada331a7abfdb311c3bdb9e1cf46fb41f74d6cacc4d7c35f79884fda815fe');
  const script=restricted(helper,'a6997721d57a57bb4f87f9b7ee6f9291b05ae6c96a25ecd436c6cf09236e5372');
  // Routine offers commit immediately on the negotiated client. Model this
  // before deriving the journey, as encounter rolls bind the revision too.
  const ctx={exports:{}},from=createRequire(helper),reader=staged('dm-house43').open();
  const negotiated={...reader,choose(state,command){
    const direct=reader.routine(state).includes(command.id);
    return reader.choose(state,direct?{...command,routine:1}:command);
  }};
  compileFunction(script,['module','require'],{filename:helper})(ctx,id=>
    id===require.resolve('../campaign/dm-house43.cjs')?{open:()=>negotiated}:from(id));
  const f=ctx.exports,K=C.house43.creator,local=createRequire(file),mod={exports:{}};
  const use={...f,player(seed,d){
    const create=(actor,background)=>K.adjust({...K.defaults(actor.cls),background});
    const draft=K.party(create(d,d.background),create(d.ally,name==='A'?d.ally.background:d.background));
    C.house43.checkParty(draft);
    const a=f.player(seed,draft);
    a.advance=()=>{
      const owner=a.d.member(a.s(),a.s().play.actor),level=owner.level+1;
      const {picks}=C.house43.level(owner,level);
      a.send(a.find('advance'),{advance:{level,picks}});
    };
    return a;
  }};
  compileFunction(text,['module','require','__dirname','__filename'],{filename:file})(
    mod,id=>id==='./checks43.cjs'?use:local(id),root,file);
  return mod.exports.journey(name==='A'?'first':'second');
}
function route(name){
  check(['A','B'].includes(name));
  const data=JSON.parse(restricted(output));
  const item=data.routes[name];
  check(data.version===1&&item.version===1&&item.route===name);
  return item;
}
function buildRoute(name,build){
  stage='source';checkpoint=name;
  const {Characters:C}=staged('game-runtime');
  const trip=original(name,C),{dm:ref,start,commands:history}=trip;
  const {partyBuild:draft,seed}=start;
  const dm=staged('dm-house43').open();
  check(dm.revision===ref.revision&&dm.rules===ref.rules);
  const marks=new Map(['tactical','before','decision','pending','resolved','returning','terminal','after']
    .map(point=>[trip[point].state.play.revision,point]));
  check(marks.size===8);
  stage='matching';
  // A changed journal changes all opaque offer IDs. Match the current
  // visible verb, full label, actor and ordinal among equivalent offers.
  let source=ref.start(start),state=dm.start(start);
  const commands=[],milestones={},abilities={};
  for(const [i,cmd] of history.entries()){
    checkpoint=name+String(i+1).padStart(3,'0');
    const view=ref.view(source),target=view.actions.find(a=>a.id===cmd.id);
    check(target);
    const {label,verb}=target,actor=view.actor,match=a=>a.verb===verb&&a.label===label;
    const offers=view.actions.filter(match),index=offers.indexOf(target),count=offers.length;
    const auto=verb==='confirm'&&commands.at(-1)?.verb==='go'?'passage':null;
    source=ref.choose(source,{head:view.head,...cmd});
    const mark=marks.get(i+1);
    if(mark)milestones[mark]=checkpoint;
    const action={checkpoint,actor,verb,label,index,count,advance:cmd.advance??null,auto};
    const active=dm.view(state);
    {
      const matches=active.actions.filter(match);
      check(active.actor===actor&&matches.length===count&&index>=0);
      const {id}=matches[index];
      if(!active.pending&&!state.play.fight){
        const list=active.actions.filter(a=>a.verb==='ability').map(a=>a.label);
        const k=actor+dm.member(state,actor).level;
        if(list.length&&!abilities[k])abilities[k]={checkpoint,actor,offers:list};
      }
      if(cmd.advance){
        const a=dm.member(state,actor),{level,picks}=cmd.advance;
        check(level===a.level+1&&eq(picks,C.house43.level(a,level).picks));
        C.house43.checkAdvance(a,cmd.advance);
      }
      const direct=dm.routine(state).includes(id);
      check(direct===!!cmd.routine);
      action.routine=direct;
      if(direct){
        const manual=dm.view(dm.choose(state,{head:active.head,id}));
        check(manual.pending&&manual.actions.length===2);
        action.counterpart=manual.actions.find(a=>a.verb==='confirm').label;
      }
      action.roller=dm.rollers(state).some(row=>row.id===id);
      staged('roll-public').present(active,state,false);
      action.roll=active.rollPrompt?.choice===id;
      const before=active.place;
      state=dm.choose(state,{head:active.head,id,...(direct?{routine:1}:{}),
        ...(cmd.advance?{advance:cmd.advance}:{}),carry:'standard'});
      const next=dm.view(state);
      action.expected={revision:state.play.revision,actor:next.actor,pending:next.pending,encounter:!!state.play.fight,
        place:next.place,changedPlace:before!==next.place,level:dm.member(state,next.actor).level,complete:!!next.outcome};
      if(direct)check(!next.pending);
    }
    {
      const a=ref.view(source),b=dm.view(state);
      check(a.actor===b.actor&&a.pending===b.pending&&a.place===b.place&&a.outcome===b.outcome);
      if(mark)check(trip[mark].head===ref.head(source));
    }
    if(mark)action.milestone=mark;
    commands.push(action);
    if(action.routine){
      check(!mark);
      commands.push({checkpoint:checkpoint+'r',actor,verb:'confirm',label:action.counterpart,index:0,count:1,
        advance:null,auto:'routine',expected:action.expected});
      delete action.counterpart;
    }
  }
  stage='endpoint';
  check(roles.every(id=>dm.member(state,id).level===3&&
    eq(commands.filter(c=>c.actor===id&&c.advance).map(c=>c.advance.level),[2,3])));
  const end=dm.view(state);
  check(end.outcome&&!end.actions.length&&state.play.resolution===trip.after.state.play.resolution);
  const plan={version:1,route:name,build,reader:dm.revision,rules:dm.rules,draft,seed,play:start.play,
    randomness:'Only the disposable desktop pins the fixture play identifier and seed. Normal rolls thereafter.',
    commands,milestones,abilities,restart:name==='A'?[]:['pending','resolved','after'].map(k=>milestones[k]),
    alternatives:['Match only the exact current offer and occurrence. Stop on a mismatch.',
      'Skip a routine confirmation only after a single committed direct action.',
      'Use the passage dialog when present. Never submit a second crossing.']};
  return {plan,result:state.play.resolution};
}
function main(){
  check(process.cwd()===base);
  const build={version:'0.98',reader:41,html:hash(fs.readFileSync(path.join(release,'ANDND-Play.html'))),
    module:hash(fs.readFileSync(path.join(release,'campaign/dm-house43.cjs')))};
  const a=buildRoute('A',build),b=buildRoute('B',build);
  check(a.result!==b.result&&!eq(a.plan.draft,b.plan.draft));
  const routes={A:a.plan,B:b.plan};
  stage='write';
  const dir=path.dirname(output);
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const st=fs.lstatSync(dir);
  check(st.isDirectory()&&fs.realpathSync(dir)===dir&&st.uid===process.getuid()&&!(st.mode&0o077));
  const temp=output+'.'+process.pid;
  fs.writeFileSync(temp,JSON.stringify({version:1,routes},null,2)+'\n',{mode:0o600,flag:'wx'});
  fs.renameSync(temp,output);
  for(const name of ['A','B']){
    const plan=route(name);check(eq(plan,routes[name]));
    console.log('PASS',name,plan.commands.length,'reference offers,',plan.commands.at(-1).expected.revision,
      'commits,',Object.keys(plan.milestones).length,'milestones,',plan.commands.filter(c=>c.advance).length,'claims.');
  }
}
module.exports={route};
if(require.main===module)try{main()}catch(e){
  const lines=e.stack.match(/house41-routes\.cjs:\d+/g)?.slice(0,3);
  console.error('HOLD',stage,checkpoint,lines);process.exitCode=1;
}
