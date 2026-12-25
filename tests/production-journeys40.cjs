// Exercise the real offline writer and room projections in a temporary vault.
// No catalog, play key, decision text, locations or images leave this test.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {isDeepStrictEqual:same}=require('node:util');
const {Characters:C,Square:S,DMTactics:T}=require('../campaign/game-runtime.cjs');
const desktop=require('../campaign/session-desktop40.cjs');

function check(ok){if(!ok)throw Error('Journey check failed')}
// Only the temporary host's random start is made repeatable. The reader
// still constructs and validates the full play and owns every decision.
function observed(dm){
  let state;
  return {...dm,get state(){return state},
    start:args=>dm.start({...args,seed:0}),
    restore(saved,head){return state=dm.restore(saved,head)}};
}

// Plan over offers on scratch states. Neither hidden edges nor unopened
// discoveries are candidates. Every step is then sent via its current ID.
function route(dm,target){
  const queue=[[dm.state,[]]],seen=new Set();
  for(const [current,steps] of queue){
    const scene=dm.scene(current),at=scene.at[scene.actor];
    if(at===target)return steps;
    if(seen.has(at))continue;
    seen.add(at);
    for(const a of scene.actions)if(a.verb==='go'&&a.mode!=='discovery-required'&&!seen.has(a.destination))
      queue.push([dm.choose(current,{head:scene.head,id:a.id}),[...steps,a.target]]);
  }
  check(false);
}

// As in intro-loop36, the companion dodges once and later uses Second Wind.
// Select only offered player choices. The desktop handles NPC and downed turns.
function combat(map){
  let turns=0;
  return (board,actions)=>{
    const b=board.battle,actor=T.owner(board),u=b.units[actor];
    const choices=actions.filter(a=>a.verb==='tactic');
    const byName=name=>choices.find(a=>a.label.startsWith(name));
    if(b.pending)return choices[0]; // hero first on ties, accept reactions
    if(u.prone&&byName('Stand'))return byName('Stand');
    if(actor==='ally'&&u.action){
      turns++;
      if(turns===2)return byName('Dodge');
      if(turns===4)return byName('Second Wind');
    }
    const attack=u.cls==='wizard'?
      byName('Cast Magic Missile at ')||byName('Cast Fire Bolt at '):byName('Attack ');
    if(attack)return attack;
    if(u.move&&u.action){
      const g=S.map(map).get(board.floor),foe=b.units.guardian;
      const distance=p=>g.distance(p,foe);
      const paths=[...g.paths(b,actor).values()].filter(p=>p.cost&&p.cost<=u.move&&
        !g.occupied(b,p.at)&&distance(p.at)<distance(u));
      paths.sort((l,r)=>distance(l.at)-distance(r.at)||l.cost-r.cost);
      for(const {at} of paths){
        const move=byName('Move to '+at.q+','+at.r+' ·');
        if(move)return move;
      }
    }
    return byName('End Turn');
  };
}

// Also usable with the paired browser. The caller starts the play, passes the
// initial host view, and returns the next host view after each click/restart.
async function journey({dm,view,choose,reopen,fight=dm.state.play.partyBuild.cls==='wizard',lead=fight?'wizard':'fighter'}){
  let phase='opening',restarts=0;
  const play=()=>dm.state.play;
  const start=play(),a=dm.catalog();
  const click=async id=>{
    const index=view.actions.findIndex(x=>x.id===id);
    check(id&&index>=0);
    const prior=view;
    view=await choose(index);
    check(view.revision===prior.revision+1&&view.stamp!==prior.stamp);
    check(play().play===start.play&&same(dm.view(dm.state).actions,view.actions));
  };
  const select=(verb,target)=>click(dm.scene(dm.state).actions.find(x=>
    x.verb===verb&&(target===undefined||x.target===target))?.id);
  async function cold(){
    const head=dm.head(dm.state),prior=view;
    view=await reopen();restarts++;
    check(view.stamp===prior.stamp&&view.revision===prior.revision&&dm.head(dm.state)===head);
    check(view.pending===prior.pending&&same(view.actions,prior.actions)&&same(view.journal,prior.journal));
  }
  async function go(target){
    for(const id of route(dm,target)){
      await select('go',id);
      check(view.frame&&view.chart&&view.grouped&&view.together);
    }
    check(play().at.hero===target&&play().at.ally===target);
  }
  async function learn(fact,depth=0){
    if(play().known.hero.includes(fact))return;
    const e=a.events.find(x=>x.fact===fact);
    check(depth<4&&['inspect','talk','reveal'].includes(e?.on));
    for(const needed of e.needs||[])await learn(needed,depth+1);
    const person=e.person&&a.people.find(p=>p.id===e.person);
    await go(person?person.at:e.at);
    await select(e.on,person?person.id:e.id);
    if(view.pending)await select('confirm');
    check(play().known.hero.includes(fact));
  }
  try{
    check(a.startLevel===1&&start.seed===0&&view.revision===0&&view.frame&&view.chart);
    check(start.partyBuild.cls===lead&&view.name===start.partyBuild.name);
    await select('group');
    if(fight){
      phase='approach';
      await go(a.encounter.at);
      await select('encounter');
      const board=()=>dm.state.battle.board,act=combat(a.encounter.map);
      check(board().actors.hero.level===1&&same(board().heroBuild,start.partyBuild));
      let reviewed=false;
      for(let n=0;dm.state.battle.active;n++){
        check(n<120&&!view.outcome);
        const b=board();
        if(dm.state.battle.review){
          phase='tactical confirmation';
          if(!reviewed){await cold();reviewed=true}
          await select('confirm');
        }else if(b.walk)await select('continue');
        else if(b.outcome==='victory'&&b.floor===a.encounter.map.entry)await select('leave');
        else{
          phase=b.battle?'player turn':b.outcome==='victory'?'return':'approach';
          const pick=b.battle?act(b,view.actions):
            view.actions.find(x=>x.label.startsWith('Engage '))||view.actions.find(x=>x.label.startsWith('Go '));
          check(pick?.verb==='tactic');
          await click(pick.id);
        }
      }
      check(reviewed&&play().cleared&&board().outcome==='victory'&&play().known.hero.includes(a.encounter.victoryFact));
    }
    phase='witnessed discoveries';
    const end=a.events.find(e=>e.at===a.entry&&e.on==='finish'&&e.needs.length===(fight?1:2));
    check(end);
    for(const f of end.needs)await learn(f);
    await go(end.at);
    phase='decision recovery';
    await select('finish',end.id);
    check(view.pending&&!view.outcome);
    await cold();
    await select('cancel');
    check(!view.pending&&!view.outcome);
    await select('finish',end.id);
    await select('confirm');
    phase='completed visit';
    await cold();
    check(play().ending===end.id&&view.outcome===end.text&&!view.pending&&!view.actions.length);
    check(play().history.filter(h=>h.action.verb==='victory').length===Number(fight));
    check(!!dm.state.battle===fight&&play().cleared===fight);
    return {decisions:view.revision,restarts};
  }catch{
    throw Error('Journey failed during '+phase+' at decision '+(view?.revision??0));
  }
}

async function main(){
  const dm=observed(require('../campaign/dm-session40.cjs').open());
  const world=require('../campaign/room-session40.cjs').open(dm);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-visits40-'));
  let api;
  try{
    api=desktop.open(dir,dm,world);
    const completed=[];
    for(const fight of [false,true]){
      const key={play:(fight?'1':'2').repeat(32),width:fight?390:320};
      const resume=()=>api.handle({op:'resume',...key});
      let view=api.handle({op:'new',...key,draft:C.defaults(fight?'wizard':'fighter')}),last;
      const stats=await journey({dm,view,fight,
        choose(index){
          last={op:'choose',...key,stamp:view.stamp,choice:view.actions[index].id,
            operation:(view.revision+1).toString(16).padStart(32,'0')};
          return view=api.handle(last);
        },
        reopen(){
          api.close();api=desktop.open(dir,dm,world);
          return view=resume();
        }});
      let refused=false;
      try{api.handle(last)}catch{refused=true}
      check(refused&&same(resume(),view));
      completed.push({key,stamp:view.stamp,outcome:view.outcome});
      console.log('PASS',fight?'wizard with victory':'fighter without combat',
        stats.decisions,'decisions,',stats.restarts,'cold resumes, stale confirmation rejected.');
    }
    check(completed[0].outcome!==completed[1].outcome);
    for(const {key,stamp} of completed)check(api.handle({op:'resume',...key}).stamp===stamp);
  }finally{api?.close();fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={observed,journey};
if(require.main===module)main().catch(error=>{
  const reason=/^Journey failed during [a-z ]+ at decision \d+$/.test(error.message)?error.message:'Offline journey unavailable';
  console.error('FAIL',reason);process.exitCode=1;
});
