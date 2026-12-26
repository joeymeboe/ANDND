'use strict';
// Run from the project root. All checkpoints use disposable test characters.
const assert=require('node:assert/strict'),path=require('node:path');
const camp=id=>require(path.resolve('campaign/'+id+'.cjs'));
const C=camp('game-runtime').Characters,K=C.house43.creator,B=camp('dm-house-battle43');
const W=camp('shared-world/index').catalog(),E=camp('dm-house-events43');
const source=camp('character-build/mystic/expansion/elements').find(v=>v.id==='exp-mastery-of-life-and-death');
const drain='exp-energy-drain',repeat='exp-repeat-energy-drain';
const negative='exp-energy-burst-negative',positive='exp-energy-burst-positive';
const sap=source.modes.find(v=>v.id===drain),blast=source.modes.find(v=>v.id==='exp-energy-burst');
assert.equal(sap.effect.save,'con');
assert.equal(sap.effect.repeat.cost,0);
assert.deepEqual(blast.effect.choose.negative.ordinary,{save:'con',damage:{type:'necrotic',sides:6,count:6},onSave:'half'});
const draft=K.party(K.adjust({...K.defaults('mystic'),origin:'Elf',picks:{
  'mystic-order':['faceless'],'mystic-disciplines':[source.id]}}),K.adjust({...K.defaults('paladin'),origin:'Elf'}));
const f=require(path.resolve('tools/architecture_audit/code/journey54.cjs')).fixture({partyBuild:draft,seed:2});
f.train();f.reach('mine-den-patrol-charge');
const base=f.state.play,foe=W.profiles[base.fight.id];
assert.equal(base.actor,'hero');
assert.equal(base.sheets.hero.level,5);
const make=()=>structuredClone(base);
function choices(s){
  const out=[];
  B.options(s,foe,(_,c)=>{if(c.action==='mystic')out.push(c)});
  return out;
}
function advance(s,c){
  assert(c);
  const rows=[];
  B.advance(s,s.fight,foe,c,rows,()=>{});
  return rows.map(r=>r.line).join('\n');
}
const cast=(s,mode,cost,key=0)=>choices(s).find(c=>c.mode===mode&&c.cost===cost&&c.key===key);
function rosters(){
  // Keep the same legal line of sight. Vary only the target profile.
  const house=camp('combat-space').read().x.profiles.profiles;
  const targets=Object.entries(W.encounters).flatMap(([id,r])=>r.members??[W.profiles[id]]);
  const kinds=new Map();
  for(const p of targets){
    assert(Number.isInteger(p.scores.con)&&p.scores.con>=1&&p.scores.con<=30);
    kinds.set(JSON.stringify([p.label,p.scores.con,p.conSave]),p);
  }
  for(const [id,p] of [...Object.entries(house),...Array.from(kinds.values(),v=>[null,v])]){
    const s=make(),g=s.fight;
    if(id)g.groups=[{start:0,count:1,id,slot:id,profile:p,field:g.field}];
    else g.profiles[0]=p;
    const rows=choices(s).filter(c=>c.key===0);
    assert.deepEqual(rows.filter(c=>c.mode===drain).map(c=>c.cost),sap.costs);
    assert(rows.some(c=>c.mode===negative));
    const line=advance(s,rows.find(c=>c.mode===drain));
    assert.match(line,/CON -?\d+ vs DC/);
    if(!id)assert(line.includes('CON '+(16+Math.floor((p.scores.con-10)/2))+' vs DC'));
  }
  console.log('PASS '+Object.keys(house).length+' House profiles and '+targets.length+' registered creature entries across '+kinds.size+' distinct field profiles');
}
function field(){
  const s=make(),first=cast(s,drain,1);
  assert.match(advance(s,first),/CON 16 vs DC 15[\s\S]*saved · 0 necrotic/);
  assert.deepEqual(s.fight.hp,base.fight.hp);
  assert.equal(s.sheets.hero.resources.psi,26);
  s.fight.used=false;s.sheets.hero.resources.psi=0;
  const recast=cast(s,repeat,0);
  const unknown=structuredClone(s);
  delete unknown.fight.profiles[0].scores.con;
  assert(!cast(unknown,repeat,0));
  assert.match(advance(s,recast),/CON \d+ vs DC 15/);
  assert.equal(s.sheets.hero.resources.psi,0);
  const before=make();
  delete before.fight.profiles[0].scores.con;
  assert(!cast(before,drain,1));
  assert(!cast(before,negative,5));
  assert(cast(before,positive,5));
  const prior=structuredClone(before);assert.throws(()=>advance(before,first));assert.deepEqual(before,prior);
  const adjacent=make();
  delete adjacent.fight.profiles[2].scores.con;
  assert(cast(adjacent,drain,1));assert(!cast(adjacent,negative,5));assert(cast(adjacent,positive,5));
  // Three targets in the same burst. The first uses CON 30, the second
  // uses CON 10, the last has an explicit +10 save over CON 10.
  const mixed=make(),g=mixed.fight;
  for(const i of [0,2,4])g.profiles[i].hp=g.hp[i]=100;
  g.profiles[0].scores.con=30;g.profiles[4].conSave=10;
  const probe=structuredClone(mixed);
  const raw=Array.from({length:6},()=>E.die(probe,6)).reduce((a,b)=>a+b,0);
  const lines=advance(mixed,cast(mixed,negative,5));
  assert.deepEqual(Array.from(lines.matchAll(/CON (\d+) vs DC/g),m=>+m[1]),[16,9,15]);
  assert.deepEqual([0,2,4].map(i=>100-g.hp[i]),[Math.floor(raw/2),raw,Math.floor(raw/2)]);
  assert.equal(mixed.sheets.hero.resources.psi,22);
  console.log('PASS direct, repeat, withheld direct or area, preserved healing, mixed saves and half damage');
}
function queue(){
  const {dm,input:{campaign,seed,play}}=f,S=camp('offline/sync/engine'),generation='1'.repeat(64);
  const current=S.bind(dm,generation),old=dm.withPriorCon(r=>S.bind(r,generation));
  const base=n=>({operation:n.toString(16).padStart(32,'0'),width:390,play});
  let cp=current.entry(null,{...base(1),op:'new',seed,campaign,draft}).next;
  const select=(prior,choice,advance)=>({...base(prior.revision+2),op:'choose',choice,
    stamp:current.inspect(prior).stamp,routine:0,...(advance?{advance}:{})});
  for(const [n,choice] of f.commands.entries())
    cp=current.entry(cp,select(cp,choice,f.state.play.history[n].advance)).next;
  assert.equal(cp.snapshot.head,dm.head(f.state));
  const cold=camp('dm-house43').open();
  for(const mode of [drain,negative,positive]){
    const action=f.offers().find(v=>v.target?.mode===mode&&v.target.key===0);
    const pending=current.entry(cp,select(cp,action.id)).next;
    const confirm=select(pending,current.inspect(pending).view.actions.find(v=>v.verb==='confirm').id);
    const legacy=old.entry(pending,confirm).next;
    const live=current.entry(pending,confirm).next;
    assert.deepEqual(current.entry(pending,confirm,legacy.digest).next,legacy);
    for(const v of [legacy,live])assert.deepEqual(cold.restore(structuredClone(v.snapshot.state),v.snapshot.head),v.snapshot.state);
    if(mode===positive){assert.deepEqual(live,legacy);continue}
    assert.equal(live.snapshot.state.play.history.at(-1).rosterCon,1);
    assert.notEqual(live.digest,legacy.digest);
    assert.deepEqual(current.entry(pending,confirm,'a'.repeat(64)).next,live);
    assert.throws(()=>current.entry(pending,{...confirm,rosterCon:1}));
    const bad=structuredClone(live.snapshot.state);
    delete bad.play.history.at(-1).rosterCon;
    assert.throws(()=>cold.restore(bad,live.snapshot.head));
  }
  console.log('PASS old and current cold restore, exact queue replay, forged command and history refusal, unchanged healing');
}
function board(){
  const dm=camp('dm-house43').open(),rooms=camp('dm-house-sources43').sources().rules.rooms;
  let state=dm.start({play:'c'.repeat(32),seed:1,partyBuild:draft});
  const act=fn=>{const {id}=dm.scene(state).actions.find(fn);state=dm.choose(state,{id,head:dm.head(state)})};
  act(a=>a.verb==='follow');
  for(const name of ['Portico','Foyer','Main hall','Upper hall','Third-floor landing']){
    act(a=>a.verb==='go'&&rooms[a.destination].name===name);act(a=>a.verb==='confirm');
  }
  act(a=>a.target?.mode===drain&&a.target.cost===1);act(a=>a.verb==='confirm');
  const b=state.play.fight.board;
  const face=b.rolls.find(r=>r.actorId==='guardian'&&r.kind==='con').value;
  assert(b.log.some(v=>v.includes('CON '+(face+1)+' vs DC 13')));
  assert(!state.play.history.some(c=>c.rosterCon));
  console.log('PASS armor +1 Constitution save with no new history marker');
}
rosters();field();queue();board();
