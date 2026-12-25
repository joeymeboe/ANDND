// The only outputs are counts and content pins. Use isolated in-memory plays.
'use strict';
const {createHash}=require('node:crypto');
const {Area:A,AreaPlay:P,AreaStore:V,Characters:C,DMTactics:T}=require('../campaign/game-runtime.cjs');
const open=()=>require('../campaign/dm-session40.cjs').open();
const tag=x=>createHash('sha256').update(A.canonical(x)).digest('hex');
const check=v=>{if(!v)throw Error('session test')};
const counts={checks:0,refusals:0,reopens:0};
function deny(f){
  try{f()}catch{counts.refusals++;return}
  throw Error('expected refusal');
}
const dm=open(),a=dm.catalog(),entry=a.entry;
function fresh(seed=0,partyBuild,options,original=dm){
  const dm=options?require('../campaign/dm-session40.cjs').open(options):original;
  const a=dm.catalog();
  let s=dm.start({play:'a'.repeat(24),seed,partyBuild});
  const view=()=>dm.view(s),scene=()=>dm.scene(s),here=()=>s.play.at[s.play.actor];
  function pick(verb,test=()=>true){
    const x=scene().actions.find(x=>x.verb===verb&&test(x));
    check(x);
    const prior=dm.head(s);
    const req={head:prior,id:x.id};
    const next=dm.choose(s,req);
    check(dm.head(s)===prior&&dm.head(next)!==prior);
    s=next;
    return req;
  }
  function reopen(){
    const next=require('../campaign/dm-session40.cjs').open(options),before=dm.head(s),copy=JSON.parse(JSON.stringify(s));
    const restored=next.restore(copy,before);
    check(tag(next.view(restored))===tag(view())&&next.head(restored)===before);
    V.inspect({area:a,play:restored.play,board:restored.battle?.board||null,draft:''},true);
    counts.reopens++;
    s=dm.restore(copy,before);
  }
  function travel(id){
    const q=[[here(),[]]],seen=new Set();
    for(const [at,path] of q){
      if(seen.has(at))continue;
      seen.add(at);
      if(at===id){
        for(const rid of path)pick('go',o=>o.target===rid);
        check(here()===id);return;
      }
      for(const r of a.routes)if(!r.needs?.length){
        if(r.from===at)q.push([r.to,[...path,r.id]]);
        if(r.to===at&&r.back)q.push([r.from,[...path,r.id]]);
      }
    }
    throw Error('no path');
  }
  return {get s(){return s},area:a,view,scene,here,pick,reopen,travel};
}
function opening(){
  const t=fresh(),{view,pick,reopen,scene}=t;
  check(view().actions.filter(x=>x.verb==='talk').length===2);
  const start=dm.head(t.s),stale=pick('talk');
  check(view().pending&&!view().facts.length);reopen();
  deny(()=>dm.choose(t.s,stale));
  deny(()=>dm.choose(t.s,{...stale,head:dm.head(t.s)}));
  deny(()=>dm.choose(t.s,{head:dm.head(t.s),id:view().actions[0].id,roll:20}));
  deny(()=>dm.restore(t.s,start));
  for(const corrupt of [
    s=>s.play.known.hero.push(a.facts[0].id),s=>s.play.seed++,s=>s.play.pending=null,
    s=>s.play.at.hero=a.encounter.at,s=>s.play.history[0].audience.push('ally'),
    s=>s.play.history[0].action.text='forged',s=>s.play.history[0].actor='ally',
    s=>s.revision='f'.repeat(64),s=>s.play.writer='chat']){
    const copy=structuredClone(t.s);corrupt(copy);deny(()=>dm.restore(copy,tag(copy)));
  }
  pick('cancel');check(!view().facts.length);
  for(const person of a.people){pick('talk',x=>x.target===person.id);pick('confirm')}
  check(view().facts.length===2&&!view().actions.some(x=>x.verb==='report'));
  pick('go');pick('switch');check(view().facts.length===0&&t.here()===entry);
  check(view().journal.length===0&&!view().together&&scene().visited.ally.length===1);
  pick('switch');t.travel(entry);reopen();
  for(const who of ['hero','ally'])check(t.s.play.at[who]===entry);
  const raw=JSON.stringify(view());
  check(!['known','at','seed','history','destination','target','random','play','revision','positions','campaign'].some(k=>raw.includes('"'+k+'":')));
  const extra=P.step(a,t.s.play,P.request(a,t.s.play,{verb:'ask',text:'Where am I?'}));
  const bad={...t.s,play:extra};deny(()=>dm.restore(bad,tag(bad)));
  deny(()=>fresh(0,C.defaults('pugilist')));
  deny(()=>fresh(0,{...C.defaults('fighter'),level:5}));
}
function exploration(){
  const ways=new Set(),rooms=new Set(),checks=a.events.filter(x=>x.on==='check');
  for(const cls of ['fighter','wizard']){
    const build={...C.defaults(cls),background:'Scholar'};
    const t=fresh(2,build),{travel,pick,scene,reopen}=t;
    pick('group');
    if(cls==='wizard')pick('switch');
    const order=cls==='wizard'?[...a.routes].reverse():a.routes;
    for(const r of order.filter(r=>!r.needs?.length)){
      travel(r.from);
      for(const end of [r.to,r.from]){
        const side=scene().actions.find(x=>x.verb==='go'&&x.target===r.id);
        check(side.destination===end);
        pick('go',x=>x.id===side.id);
        const n=t.s.play;check(n.at.hero===end&&n.at.ally===end);
        rooms.add(end);ways.add(r.id+'/'+end);
      }
    }
    for(const e of checks){
      travel(e.at);
      const pickCheck=()=>pick('check',x=>x.target===e.id);
      const prior=t.s.play.random;
      pickCheck();pick('cancel');check(t.s.play.random===prior);
      pickCheck();const s=t.s.play;
      const mod=C.skill(P.character(a,s.actor,s),e.skill);
      check(s.pending.label.endsWith((mod<0?'':'+')+mod+' vs DC '+e.dc));
      pick('confirm');const after=t.s.play;
      check(after.rolls.at(-1).add===mod&&!scene().actions.some(x=>x.target===e.id));
      check(after.known[s.actor].includes(e.fact)===after.rolls.at(-1).success);
      check(!scene().actions.some(x=>x.mode==='discovery-required'));
      counts.checks++;
    }
    travel(entry);reopen();
    check(t.s.play.rolls.length===checks.length);
    const item=a.items.find(x=>rooms.has(x.at));
    travel(item.at);pick('take',o=>o.target===item.id);pick('give',o=>o.target===item.id);reopen();
    pick('confirm');pick('switch');check(t.view().bag.includes(item.name));
    travel(entry);travel(item.at);check(!t.view().items.includes(item.name));
  }
  counts.rooms=rooms.size;counts.directions=ways.size;
  check(rooms.size===15&&ways.size===30);
}
function story(t,end,trace=()=>{}){
  const a=t.area;
  function acquire(id){
    if(t.s.play.known[t.s.play.actor].includes(id))return;
    const e=a.events.find(e=>e.fact===id);
    check(e);
    for(const pre of e.needs||[])acquire(pre);
    t.travel(e.at||a.people.find(p=>p.id===e.person).at);
    t.pick(e.on,o=>o.target===(e.person||e.id));
    if(t.view().pending)t.pick('confirm');
    check(t.s.play.known[t.s.play.actor].includes(id));
  }
  for(const id of end.needs)acquire(id);
  t.travel(end.at);
  const pick=()=>t.pick('finish',x=>x.target===end.id);
  trace(t.s);pick();trace(t.s);t.pick('cancel');trace(t.s);check(!t.s.play.ending);
  pick();t.reopen();trace(t.s);const req=t.pick('confirm');t.reopen();trace(t.s);
  check(t.view().outcome===end.text&&!t.view().actions.length);
  deny(()=>dm.choose(t.s,req));
  check(!t.s.play.level&&P.character(a,'hero',t.s.play).level===1);
}
function battle(mode){
  const t=fresh(mode==='withdraw'?1:0),{pick,reopen}=t;
  pick('group');t.travel(a.encounter.at);pick('encounter');
  pick('tactic');pick('stop');pick('leave');
  pick('encounter');pick('tactic');reopen();pick('continue');
  let n=0,reviewed=false;
  while(t.s.battle.board.battle){
    const b=t.s.battle.board,who=T.owner(b);
    check(b.revision<160&&who);
    for(const id of b.members){
      const u=b.battle.units[id];
      check(t.view().text.includes(u.name+' · '+u.hp+' HP'+(u.cls==='wizard'?' · '+u.slots[0]+' level 1 slots':'')));
    }
    const options=t.view().actions;
    const find=re=>options.find(x=>re.test(x.label));
    let x=find(/^(Confirm|Cast Shield)/);
    if(!x&&mode==='withdraw')x=find(/^Withdraw/);
    if(!x&&mode==='victory'&&who==='ally'&&b.battle.units.ally.action){
      n++;
      if(n===2)x=find(/^Dodge/);
      if(n===4)x=find(/^Second Wind/);
    }
    x=x||find(/^(Cast Magic Missile|Attack|Cast Fire Bolt)/)||find(/^End/)||options[0];
    if(!reviewed&&x.verb==='confirm'){
      const before=tag(b);
      reopen();pick('cancel');check(before===tag(t.s.battle.board));reviewed=true;if(mode==='victory'&&n)n--;
      continue;
    }
    pick(x.verb,o=>o.id===x.id);
  }
  const b=t.s.battle.board;
  check(b.outcome===(mode==='withdraw'?'withdrawal':mode));
  reopen();
  const forged=structuredClone(t.s);forged.battle.board.actors.hero.hp++;
  deny(()=>dm.restore(forged,tag(forged)));
  if(mode==='defeat'){check(!t.s.play.cleared&&!t.view().actions.length);return t}
  pick('tactic',o=>/^Go /.test(o.label));if(t.s.battle.board.walk)pick('continue');
  pick('leave');reopen();
  check(t.s.play.cleared===(mode==='victory'));
  if(mode==='withdraw'){
    const hp=tag(t.s.battle.board.actors);pick('encounter');check(tag(t.s.battle.board.actors)===hp);return t;
  }
  check(t.s.play.history.filter(x=>x.action.verb==='victory').length===1);
  check(!t.view().actions.some(x=>x.verb==='encounter'));
  for(const k of ['hero','ally'])check(t.s.play.known[k].includes(a.encounter.victoryFact)===(b.actors[k].hp>0));
  story(t,a.events.find(x=>x.on==='finish'&&x.at===entry&&x.needs.length===1));
  return t;
}
function survivor(){
  const t=fresh(3,C.defaults('fighter')),{pick,view,reopen}=t;
  pick('group');t.travel(a.encounter.at);pick('encounter');pick('tactic');pick('continue');
  while(t.s.battle.board.battle){
    const b=t.s.battle.board;
    check(b.revision<100);
    const f=re=>view().actions.find(x=>re.test(x.label));
    const x=f(/^(Confirm|Pass)/)||(b.actors.ally.dead&&f(/^Withdraw/))||f(/^End/)||view().actions[0];
    pick(x.verb,o=>o.id===x.id);
  }
  check(t.s.battle.board.outcome==='withdrawal'&&t.s.play.lostAlly);
  reopen();pick('tactic',o=>/^Go /.test(o.label));if(t.s.battle.board.walk)pick('continue');
  pick('leave');check(!view().grouped&&view().other===null);
  check(!view().actions.some(x=>['switch','group','report','give'].includes(x.verb)));
  const trail=tag(t.scene().visited.ally);
  t.travel(entry);reopen();check(tag(t.scene().visited.ally)===trail);
  check(!view().actions.some(x=>['switch','group','report','give'].includes(x.verb)));
  check(t.s.play.history.filter(h=>h.action.verb==='loss').length===1);
  return t;
}
if(require.main!==module)module.exports={battle,survivor,fresh,story,a,dm};
else try{
  survivor();
  opening();exploration();
  const local=fresh(0);local.pick('group');local.pick('switch');
  story(local,a.events.find(x=>x.on==='finish'&&x.at===entry&&x.needs.length===2));
  check(!local.s.battle);
  const second=fresh(0);story(second,a.events.find(x=>x.on==='finish'&&x.at!==entry));
  check(second.s.play.rolls.length===2&&!second.s.battle);
  battle('victory');battle('withdraw');battle('defeat');
  console.log('PASS desktop opening',dm.revision,JSON.stringify(counts));
  console.log('PASS two leads, personal audiences, transfer, interruption, return, three local conclusions, initiative HP and slots, tactical victory, withdrawal, survivor and terminal defeat. No onward grant.');
}catch(error){
  console.error('FAIL session',error.stack.split('\n').slice(1).map(l=>l.match(/session40.cjs:(\d+)/)?.[1]).filter(Boolean).join(','));
  process.exitCode=1;
}
