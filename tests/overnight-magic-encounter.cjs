'use strict';
// Open only a disposable synthetic journal. Patch copies in that same
// temporary directory, never shared source or the released desktop.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {registerHooks}=require('node:module');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const {isDeepStrictEqual:eq}=require('node:util');
const work=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-encounter-'));
const evidence=path.resolve(__dirname,'../evidence/production/spells/overnight/map-encounter');
const root=path.resolve(__dirname,'..');
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
function patched(){
  const files=new Map();
  function apply(name,expected){
    const diff=path.join(evidence,name);
    const found=[...fs.readFileSync(diff,'utf8').matchAll(/^(?:--- a|\+\+\+ b)\/(.*)$/gm)].map(m=>m[1]);
    check(eq(found,expected.flatMap(n=>[n,n])),'Unknown patch input');
    for(const n of expected){
      const src=path.join(root,n),dest=path.join(work,n);
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      fs.copyFileSync(src,dest);
      files.set(pathToFileURL(src).href,dest);
    }
    execFileSync('patch',['--batch','--fuzz=0','--forward','-p1','-i',diff],
      {cwd:work,timeout:3000,stdio:['ignore','pipe','pipe']});
  }
  if(!process.argv.includes('--integrated')){
    apply('integration.patch',['campaign/magic-map-battle.cjs','campaign/magic-map-reply.cjs','campaign/session-desktop40.cjs']);
    if(!process.argv.includes('--current-wire'))apply('wire-example.patch',['game/magic-map-wire.js']);
  }
  apply('fixture.patch',['tests/overnight-magic-stage.cjs']);
  return registerHooks({load(url,ctx,next){
    if(!files.has(url))return next(url,ctx);
    return {format:'commonjs',source:fs.readFileSync(files.get(url),'utf8'),shortCircuit:true};
  }});
}
function run(){
  const {scenario,draft}=require('./overnight-magic-stage.cjs');
  const desktop=require('../campaign/session-desktop40.cjs'),room=require('../campaign/room-house43.cjs');
  const wire=require('../campaign/session-zero44.cjs').playReply;
  const map=require('../campaign/magic-map.cjs'),travel=require('../game/room-travel.js');
  const adapter=require('../campaign/magic-map-encounter.cjs');
  const peer={magicMap:1,magicBattle:1,magic:1,orbit:1,floor:1};
  const base=scenario(true);
  let before,state;
  const dm={...base,choose(from,q){
    before=from.play;
    return state=base.choose(from,q);
  },walkGraph(){throw Error('Movement must remain closed')}};
  const db=desktop.open(path.join(work,'session'),dm,room.open(dm));
  const send=q=>JSON.parse(wire(db,'c'.repeat(32),{play:'2'.repeat(32),width:320,...peer,...q})).view;
  try{
    const pending=send({op:'new',draft:draft()});
    check(pending.pending&&pending.encounter&&!pending.frame&&!pending.magicMap,'Preview leaked');
    const hit=send({op:'choose',stamp:pending.stamp,choice:pending.actions[0].id,operation:'1'.repeat(32)});
    check(hit.encounter&&hit.magic?.events[0]?.count===3&&hit.sheet.slots[0]===pending.sheet.slots[0]-1,
      'Missing payment or hit');
    const {frame,magicMap,...rest}=hit;
    check(frame?.battle&&eq(map.read(hit)?.items,[{id:hit.magic.events[0].id,legs:[[0,1],[0,1],[0,1]]}]),
      'No confirmed battle frame');
    check(!travel.read(hit)&&!hit.chart&&!frame.walk&&!frame.floor&&!frame.portals.length&&
      eq(frame.actors,[0])&&frame.views.every(v=>!v.hits&&v.points.length===2)&&
      frame.orbit.points.length===2&&!frame.orbit.cuts.length&&!frame.orbit.lights.length,
      'Unexpected geometry or controls');
    check(eq(Object.keys(frame).sort(),['actors','battle','height','orbit','portals','views','width'])&&
      eq(frame.views.map(v=>Object.keys(v).sort()),[['image','points'],['image','points']]),'Unexpected metadata');
    const ordinary={...rest,frame:null};
    const resumed=send({op:'resume'});
    check(resumed.encounter&&!resumed.frame&&!resumed.magicMap&&!resumed.magic?.events?.length&&
      eq({...ordinary,magic:undefined},{...resumed,magic:undefined}),'Replay or changed ordinary view');
    const saved=JSON.stringify([before,state,ordinary]);
    function prepare(edit=()=>{},reader=dm){
      const args=structuredClone({before,state,view:ordinary});
      const request={open:true,magicBattle:true};
      edit(args);
      // A changed fixture has a different head. Rebind its synthetic
      // receipt to exercise the intended check beyond stamp rejection.
      if(dm.head(state)!==dm.head(args.state)){
        const {play,revision}=args.state.play;
        args.view.stamp=require('../campaign/game-runtime.cjs').DMLink.digest([play,revision,dm.head(args.state)]);
        args.view.magic=require('../campaign/magic-session.cjs').project(args.view,args.state.play,args.before,args.state.rows);
      }
      adapter.observe(request,args.view,args.state,args.before,reader,320);
      return {request,view:args.view};
    }
    let denied=0;
    function refuse(edit){
      check(!prepare(edit).request.encounter,'Unexpected grant '+(denied+1));denied++;
    }
    refuse(a=>a.before.members.hero.cells=[a.before.members.hero.position]);
    refuse(a=>a.state.play.members.hero.cells=[a.state.play.members.hero.position]);
    refuse(a=>a.state.play.world.smoke=[a.state.play.members.hero.place]);
    refuse(a=>a.state.play.fight.reaction={});
    refuse(a=>a.before.fight.board={});
    refuse(a=>a.state.play.pursuit=a.before.fight.id);
    refuse(a=>a.view.actor='ally');
    refuse(a=>a.view.stamp='0'.repeat(64));
    refuse(a=>a.before.fight.origins.reverse());
    refuse(a=>a.before.pending.key.key++);
    refuse(a=>a.state.play.sheets.hero.slots[0]++);
    refuse(a=>a.state.play.fight.round++);
    refuse(a=>a.view.magic.events[0].count++);
    refuse(a=>a.state.rows.find(r=>r.cause==='attack').audience=[]);
    // Private auxiliary data does not change the journal's real head.
    const hidden=prepare(a=>{a.state.unobserved='not for this viewer'},
      {...dm,scene:s=>({...dm.scene(s),undisclosed:s.unobserved}),
        observe:s=>({...dm.observe(s),undisclosed:s.unobserved})});
    check(hidden.request.encounter,'Private-only state affected eligibility');
    const masked=adapter.deliver(hidden.request,hidden.view,peer);
    check(masked.frame&&eq(JSON.parse(JSON.stringify(masked)),hit),'Private-only state affected wire output');
    check(adapter.deliver(hidden.request,hidden.view,peer)===hidden.view,'Duplicate frame');
    const stale=prepare();
    stale.view.stamp='0'.repeat(64);
    check(adapter.deliver(stale.request,stale.view,peer)===stale.view,'Changed final view');
    check(!map.read({...hit,actor:'ally'})&&!map.read({...hit,stamp:pending.stamp}),'Stale client binding');
    const legacy={...peer};delete legacy.magicBattle;
    check(!map.negotiate(legacy).magicBattle,'Old negotiation changed');
    const compact=prepare();
    check(adapter.deliver(compact.request,compact.view,legacy)===compact.view,'Legacy attachment');
    check(saved===JSON.stringify([before,state,ordinary]),'Writer state changed');
    console.log('PASS native ongoing attack, three legs, one debit, two endpoints, no travel or replay, private parity, stale and legacy fallback, '+denied+' host refusals');
  }finally{db.close()}
}
let hooks;
try{hooks=patched();run()}catch(e){
  console.error(String(e.stack).includes('at check ('+__filename)?e.message:'Encounter fixture unavailable',
    [...String(e.stack).matchAll(/\/([a-z0-9-]+\.cjs):(\d+):/gi)].slice(0,4).map(m=>m[1]+':'+m[2]).join(' '));
  process.exitCode=1;
}finally{hooks?.deregister();fs.rmSync(work,{recursive:true,force:true})}
