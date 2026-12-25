// Run a quest from an imported class in a disposable dual-generation store.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict');
const files='renderer navigation spell-data spell-practice dm-rules player-content characters area party-ledger party combat wolf-rules wolf-duel tactics-map tactics explore bell-save bell-quest';
const program=new vm.Script(files.split(' ').map(n=>fs.readFileSync('game/'+n+'.js','utf8')).join('\n;\n')+
  '\n;({C:Characters,L:PartyLedger,Q:BellQuest,S:BellSave,E:Explore,P:Party,T:Tactics,M:TacticsMap,K:PlayerContent})');
const fresh=()=>program.runInNewContext({TextEncoder});
let stage='start';
function test(){
  const {C,L,Q,S,E,P,T,M,K}=fresh();
  const pack=K.read(fs.readFileSync('private/player-content/Pugilist-3.5.json','utf8'));
  const draft={...C.defaults(pack.id,pack),kit:'unarmed-dungeon-dice-carpenter',scores:C.options(pack.id).scores[3]};
  const rows=new Map(),storage={getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v)};
  L.saveDraft(draft,pack,false,storage);
  const selected=fresh().L.loadDraft(storage),actor=C.create(selected.draft);
  let s=E.upgrade(P.upgrade(P.attach(Q.create(null,null,87),actor)));
  S.save(storage,null,s);
  let commits=0,reloads=0;
  function reload(){
    const restored=fresh().S.load(storage).state;
    a.equal(JSON.stringify(restored),JSON.stringify(s));
    a.equal(restored.actors.hero.kit,actor.kit);
    a.equal(JSON.stringify(restored.actors.hero.scores),JSON.stringify(actor.scores));
    s=restored;reloads++;
  }
  function send(kind,fields={}){
    stage=kind;
    const cmd={kind,run:s.run,revision:s.revision,...fields};
    const next=Q.step(s,cmd);
    S.save(storage,S.load(storage),next);
    a.equal(Q.step(next,cmd),next);s=next;commits++;
  }
  function explore(kind,fields={}){
    send('explore',{actorId:'hero',area:s.world.place,intent:{kind,...fields}});
    if(s.world.walk)explore('arrive');
  }
  const act=(action,fields={})=>({kind:'act',aim:{action,...fields}});
  const choose=require('./choose-turn.cjs')(T,M,act);
  const tactic=intent=>send('tactic',{actorId:T.owner(s.battle),intent});
  function spend(){
    for(let i=0;s.battle&&(s.battle.active!=='hero'||s.battle.pending)&&i<20;i++){
      if(s.battle.pending&&s.battle.pending.kind!=='tie')tactic({kind:'react',accept:false});
      else tactic(choose(s.battle));
    }
    const points=s.actors.hero.moxie;
    tactic({kind:'aim',aim:{action:'brace'}});reload();
    a.equal(s.actors.hero.moxie,points);
    tactic({kind:'confirm'});reload();
    a.equal(s.actors.hero.moxie,points-1);
    a(s.actors.hero.tempHp>0);
  }
  reload();
  send('talk');send('accept');send('choice');
  explore('trail',{route:'gate',choice:'safe'});explore('engage');
  spend();
  for(let i=0;s.battle&&i<100;i++)tactic(choose(s.battle));
  a.equal(s.result,'victory');send('ack');
  explore('tower');explore('home');send('talk');send('report');send('leave');
  const five=s.actors.hero;
  send('advance',{actorId:'hero'});reload();
  const six=s.actors.hero;
  a.equal(six.level,6);a.equal(six.moxie,five.moxie+1);
  a.equal(six.hp-five.hp,8);a.equal(C.profile(six).ac,15);a(C.profile(six).magical);
  a.throws(()=>Q.step(s,{kind:'advance',run:s.run,revision:s.revision,actorId:'hero'}));
  send('longRest');reload();a.equal(s.actors.hero.moxie,4);
  explore('patrol');explore('engage');spend();
  tactic(act('withdraw'));send('ack');send('shortRest');
  if(s.camp.healing)send('endRest');
  reload();a.equal(s.actors.hero.moxie,4);a.equal(s.actors.hero.level,6);
  console.log('PASS imported split improvement and distinct carried and trained tools. Class activation at both eligible levels, victory, one award, patrol, withdrawal, long and short rest.');
  console.log('PASS',commits,'commands,',reloads,'cold restores and one refused duplicate award. No real saves touched.');
}
try{test()}catch(e){
  console.error('Class route failed',stage,e.stack?.split('\n').filter(s=>s.includes('production-class-route31.cjs')).slice(0,3));
  process.exitCode=1;
}
