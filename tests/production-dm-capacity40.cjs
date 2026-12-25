'use strict';
const {Area:A,AreaPlay:P}=require('../campaign/game-runtime.cjs');
const {limits,forcedLimit}=require('../campaign/dm-capacity40.cjs');
const {open}=require('../campaign/dm-session40.cjs');
const {digest,check}=require('../campaign/rules-expansion/record.cjs');
const tag=x=>digest(A.canonical(x));
const deny=f=>{try{f()}catch{return}throw Error('expected refusal')};
function run(){
  const d=open(),a=d.catalog();
  const initial=d.start({play:'b'.repeat(32),seed:8});
  let p=initial.play;
  for(let i=0;i<A.maxHistory-2;i++)p=P.step(a,p,P.request(a,p,{verb:'switch'}));
  const saved={revision:d.revision,play:p};
  const start=d.restore(saved,tag(saved));
  const take=(s,verb)=>{
    const v=d.view(s),o=v.actions.find(x=>x.verb===verb);
    check(o&&o.id===d.scene(s).actions.find(x=>x.verb===verb).id);
    return d.choose(s,{id:o.id,head:v.head});
  };
  const pending=take(start,'talk');
  check(d.view(pending).pending&&!d.view(pending).paused);
  const pause=s=>{
    for(const v of [d.view(s),d.scene(s)])check(v.paused&&!v.pending&&!v.actions.length);
    deny(()=>d.choose(s,{id:d.view(start).actions[0].id,head:d.head(s)}));
  };
  const full=take(pending,'confirm'),cancelled=take(pending,'cancel');
  check(full.play.history.length===A.maxHistory&&full.play.known.hero.length===1);
  check(!cancelled.play.known.hero.length);
  pause(full);pause(cancelled);pause(take(start,'switch'));
  const cold=open();
  check(cold.view(cold.restore(structuredClone(full),d.head(full))).paused);
  arithmetic();
  console.log('PASS 5998 → preview → 5999 → confirm or cancel → 6000, cold restore. Ordinary 5999 pauses without a pending decision. No stale submission.');
}
function arithmetic(){
  // Probe the counters independently. Fabricated boards cannot enter the
  // adapter. They test the arithmetic only, including simultaneous limits.
  const assess=(story,side,review=false,walk=false,rows=0,size=0,active=true)=>
    limits({history:{length:A.maxHistory-story}},
      {active,commands:{length:A.maxHistory-side},review,board:{walk,history:{length:rows},data:'x'.repeat(size)}});
  check(!assess(2,2).paused&&assess(1,2).paused&&assess(2,1).paused);
  check(assess(2,1,true).canEnter&&assess(2,1,false,true).canEnter);
  check(assess(2,0,true).paused&&assess(2,0,false,true).paused);
  check(!assess(2,1,false,false,0,0,false).canEnter&&!assess(2,1,false,false,0,0,false).paused);
  check(!assess(2,2,false,false,3500-forcedLimit-4).paused&&assess(2,2,false,false,3500-forcedLimit-3).paused);
  check(assess(2,1,false,true,3500-forcedLimit-3).canEnter);
  check(assess(2,2,false,false,0,160000).paused);
  deny(()=>assess(2,-1));deny(()=>assess(-1,2));
  console.log('PASS side-command, board command and byte reserves, approach completion, preview capacity and two story awards. Counter cases isolated from real-play evidence.');
}
module.exports={arithmetic};
if(require.main===module)try{run()}catch(e){console.error('FAIL capacity',e.stack.split('\n').map(s=>s.match(/capacity40.cjs:(\d+)/)?.[1]).filter(Boolean));process.exitCode=1}
