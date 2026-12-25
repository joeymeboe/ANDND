'use strict';
// No saved play, private selectors, choice labels, coordinates or seed
// in the evidence. Derive the fork in memory from the current reader.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {isDeepStrictEqual:eq}=require('node:util');
const {execFileSync}=require('node:child_process');
const {registerHooks}=require('node:module');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-visual-'));
const proof='evidence/production/spells/overnight/map-encounter';
let stage='startup',hooks,session;
const check=v=>{if(!v)throw Error('Journey held')};
function proposal(){
  const rel='campaign/magic-map-battle.cjs',src=path.join(root,rel),temp=path.join(dir,rel);
  const diff=path.join(root,proof,'journey.patch');
  check(eq([...fs.readFileSync(diff,'utf8').matchAll(/^(?:--- a|\+\+\+ b)\/(.*)$/gm)].map(m=>m[1]),[rel,rel]));
  fs.mkdirSync(path.dirname(temp));
  fs.copyFileSync(src,temp);
  execFileSync('patch',['--batch','--fuzz=0','--forward','-p1','-i',diff],
    {cwd:dir,timeout:3000,stdio:['ignore','pipe','pipe']});
  const url=pathToFileURL(src).href;
  return registerHooks({load(id,ctx,next){
    return id===url?{format:'commonjs',shortCircuit:true,source:fs.readFileSync(temp,'utf8')}:next(id,ctx);
  }});
}
function run(){
  const {route}=require('./overnight-mystic-house-route.cjs');
  const G=require('../campaign/room-geometry43.cjs'),geo=G.load(G.full);
  const x=require('../campaign/dm-house-sources43.cjs').sources();
  const House=require('../campaign/dm-house43.cjs'),World=require('../campaign/room-house43.cjs');
  const desktop=require('../campaign/session-desktop40.cjs'),wire=require('../campaign/session-zero44.cjs').playReply;
  const {Characters:C,DMLink}=require('../campaign/game-runtime.cjs'),K=C.house43.creator;
  const map=require('../campaign/magic-map.cjs'),travel=require('../game/room-travel.js');
  const attacks=require('../campaign/session-room-attacks.cjs');
  const wizard=K.defaults('wizard');
  wizard.picks['gear-pack']=['explorer'];
  wizard.picks['class-cantrips']=['fire-bolt','ray-of-frost','acid-splash'];
  const draft=K.party(K.adjust(wizard),K.defaults('fighter'));
  const base=path.join(dir,'base'),second=path.join(dir,'fork');
  const dm=House.open(),world=World.open(dm);
  let play,stamp,latest,seq=0,render=false;
  const operation=()=>(++seq).toString(16).padStart(32,'0');
  // Use the pinned fixture to drive the desktop once. Only the disposable
  // start uses its fixed seed. Never substitute a state or alter dice.
  const driver={...dm,start(input){
    play=input.play;
    const reader={...dm,start:q=>latest=dm.start({...q,seed:input.seed}),
      choose:(s,q)=>latest=dm.choose(s,q)};
    session=desktop.open(base,reader,{
      present:(...a)=>render?world.present(...a):null,
      furnished:(...a)=>world.furnished(...a)
    });
    stamp=session.handle({op:'new',draft:input.partyBuild,play,width:320}).stamp;
    return latest;
  },choose(state,{id,head,...extras}){
    check(head===dm.head(state));
    const view=session.handle({op:'choose',choice:id,stamp,play,width:320,operation:operation(),...extras});
    stamp=view.stamp;
    check(stamp===DMLink.digest([play,latest.play.revision,dm.head(latest)]));
    return latest;
  }};
  stage='earned journey';
  const a=route({dm:driver},draft);
  a.advance();
  const target=Object.values(G.proximity().records).filter(r=>!r.hold&&r.places.length===1&&
    r.marks.some(m=>m.role==='printed-X'));
  check(target.length===1);
  const goal=target[0].places[0],edges=Object.values(geo.endpoints).filter(e=>e.status==='measured');
  const mode=e=>x.rules.gates[e.route].mode;
  const here=()=>dm.observe(a.s()).place;
  const go=to=>{
    const c=a.offers().find(c=>c.op==='go'&&c.destination===to);
    check(c);a.choose('go',c.target);check(here()===to);
  };
  stage='approach';
  a.gate('open');
  // Use only currently issued choices. Topology suggests a destination
  // but never grants a gate operation, a crossing or a target.
  const queue=[[here()]],seen=new Set(queue[0]);
  for(const line of queue){
    if(line.at(-1)===goal)break;
    for(const e of edges)if(e.origin===line.at(-1)&&!seen.has(e.destination)&&
      ['access','free'].includes(mode(e))){
      seen.add(e.destination);queue.push([...line,e.destination]);
    }
  }
  const pathTo=queue.find(line=>line.at(-1)===goal);
  check(pathTo);
  // Include ordinary rolled checks on the way. The resulting first attack
  // must naturally hit on both forks. Never pick a new seed or reroll.
  const to=origin=>edges.filter(e=>e.origin===origin&&mode(e)==='free').map(e=>e.destination);
  const by=kind=>new Set(edges.filter(e=>mode(e)===kind).map(e=>e.origin));
  const branches=by('slab');
  for(const place of pathTo.slice(0,-1)){
    if(here()!==place)go(place);
    for(const branch of to(place).filter(p=>!pathTo.includes(p)&&branches.has(p))){
      go(branch);
      for(const action of a.offers().filter(c=>c.op==='gate'&&c.mode==='force'))
        if(a.find('gate',action.target,'force'))a.choose('gate',action.target,'force');
      go(place);
    }
  }
  const approach=here();
  // Include the optional observation without crossing the hazard.
  const side=to(approach).find(p=>p!==goal&&edges.some(e=>e.origin===p&&mode(e)==='trap'));
  check(side);
  go(side);
  go(edges.find(e=>e.origin===side&&mode(e)==='trap').destination);
  a.choose('tracks');go(side);go(approach);
  render=true;
  const caps={magic:1,orbit:1,floor:1,magicMap:1,magicBattle:1};
  const send=q=>JSON.parse(wire(session,'f'.repeat(32),{...caps,width:320,play,...q})).view;
  const approachView=send({op:'resume'});
  check(approachView.frame?.orbit&&approachView.frame.walk&&!approachView.encounter);
  go(goal);
  stage='native target qualification';
  const fork=a.s(),s=fork.play,f=s.fight,who=s.actor,m=s.members[who],origin=m.position;
  check(f&&!f.board&&f.lead===who&&f.order[f.index]===who&&!f.reaction);
  const choices=dm.scene(fork).actions.filter(c=>c.op==='battle');
  const bolts=choices.filter(c=>c.target.action==='fire-bolt');
  const qualified=i=>choices.some(c=>attacks.handles(c.target.action)&&c.target.key===i);
  const at=i=>f.origins[i],aligned=i=>at(i)[0]===origin[0]&&
    (at(i)[1]===origin[1]||at(i)[2]===origin[2]);
  const distance=i=>at(i).reduce((d,n,j)=>d+Math.abs(n-origin[j]),0);
  const blocked=bolts.find(({target:{key:i}})=>!qualified(i)&&aligned(i)&&bolts.some(({target:{key:j}})=>
    aligned(j)&&distance(j)<distance(i)&&f.hp[j]>0&&at(j).every((v,n)=>
      v>=Math.min(at(i)[n],origin[n])&&v<=Math.max(at(i)[n],origin[n]))));
  const clear=bolts.find(({target:{key:i}})=>qualified(i)&&aligned(i)&&distance(i)===1);
  check(clear&&blocked&&[clear,blocked].every(c=>!m.cells.some(p=>eq(p,at(c.target.key)))));
  session.close();session=null;
  // Fork only the closed disposable history in an owner-only directory.
  fs.mkdirSync(second,{mode:0o700});
  fs.copyFileSync(path.join(base,'sessions.sqlite3'),path.join(second,'sessions.sqlite3'));
  const choice=(v,id)=>({op:'choose',choice:id,operation:operation(),stamp:v.stamp});
  for(const [folder,target,eligible] of [[base,blocked,false],[second,clear,true]]){
    stage=eligible?'measured impact':'obstructed impact';
    // Start each branch cold with the actual desktop reader and map.
    const current=House.open();
    session=desktop.open(folder,current,World.open(current));
    const prior=send({op:'resume'});
    check(prior.encounter&&!prior.frame&&prior.stamp===stamp&&prior.actions.some(c=>c.id===target.id));
    const pending=send(choice(prior,target.id));
    check(pending.pending&&!pending.magicMap&&!pending.frame&&!pending.magic?.events?.length);
    const confirm=choice(pending,pending.actions.find(c=>c.verb==='confirm').id);
    const hit=send(confirm);
    check(hit.encounter&&!hit.pending&&!hit.chart&&!travel.read(hit)&&eq(hit.sheet.slots,prior.sheet.slots)&&
      hit.magic?.events.length===1&&hit.magic.events[0].phase==='hit'&&hit.magic.events[0].material==='fire');
    if(eligible){
      check(eq(map.read(hit)?.items,[{id:hit.magic.events[0].id,legs:[[0,1]]}])&&
        hit.frame?.battle&&hit.frame.orbit.points.length===2&&!hit.frame.walk&&!hit.frame.portals.length);
    }else check(!hit.frame&&!hit.magicMap);
    let stale=false;
    try{send(confirm)}catch{stale=true}
    check(stale);
    session.close();session=null;
    const journal=require('../campaign/session-journal40.cjs').open(folder);
    let snapshot;
    try{snapshot=journal.read(play).snapshot}finally{journal.close()}
    const post=snapshot.state.play;
    check(post.revision===s.revision+2&&post.fight.used&&post.dice>s.dice&&
      eq(post.members[who].cells,m.cells)&&eq(post.members[who].known,m.known)&&
      eq(post.members[who].visited,m.visited)&&eq(post.members[who].position,origin)&&
      post.fight.hp[target.target.key]<f.hp[target.target.key]);
    const priorCast=dm.choose(fork,{id:target.id,head:dm.head(fork)}).play;
    const {measured}=require('../campaign/magic-map-encounter-sight.cjs');
    check(measured(priorCast,post,target.target.key,geo.places[m.place])===eligible);
    if(eligible){
      stage='cold replay';
      const cold=House.open();
      session=desktop.open(folder,cold,World.open(cold));
      const again=send({op:'resume'});
      check(again.stamp===hit.stamp&&eq(again.actions,hit.actions)&&eq(again.sheet,hit.sheet)&&
        !again.frame&&!again.magicMap&&!again.magic?.events.length);
      session.close();session=null;
    }
  }
  console.log('PASS native journey, '+s.revision+' prefix decisions, two confirmed Fire Bolt hits, one measured leg, one obstructed compact, no slot spend, discovery, movement or replay');
}
try{
  if(!process.argv.includes('--integrated'))hooks=proposal();
  run();
}catch(error){
  const where=[...String(error.stack).matchAll(/overnight-magic-encounter-journey\.cjs:(\d+):/g)];
  console.error('Held',stage,where.slice(0,3).map(m=>m[1]).join(' '),
    [...String(error.stack).matchAll(/\/(session-[a-z0-9-]+\.cjs:\d+):/g)].slice(0,3).map(m=>m[1]).join(' '));
  process.exitCode=1;
}finally{session?.close();hooks?.deregister();fs.rmSync(dir,{recursive:true,force:true})}
