"""Offline reader handoff test. Feed the reviewed derived definition on stdin.
The child inherits stdin directly. Only public source is copied to disk.
"""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory


CHECK = r"""
'use strict';
const assert=require('node:assert/strict');
const {Area:A,AreaStore:V,AreaPlay:P,Characters:C,Square:S,DMTactics:T}=
  require('./campaign/game-runtime.cjs');
const {floodgate}=require('./campaign/autoplay-linked.cjs');
const {open}=require('./campaign/dm-decisions.cjs');
const host=require('./campaign/production-rules.cjs').createRules(C);
const clone=structuredClone;
const seed=10804;
let stage='admission',denied=0;
const refuse=f=>{assert.throws(f);denied++};
function disk(rows=['','']){
  const copies=[];
  const drive={read:i=>rows[i],write(i,before,text){
    assert.deepEqual(rows,before);
    rows[i]=text;copies.push(rows.slice());return true;
  }};
  return {vault:V.open(drive),copies};
}
function save(slot){
  const d=disk(),v=d.vault;
  v.commit(V.add(v.data,clone(slot)));
  return d;
}
function copyFrom(rows){
  const d=disk(rows.slice());
  assert(!d.vault.recovered);
  V.inspect(d.vault.current,true);
  return d.vault;
}
function randomPair(seed){
  // Independent 32-bit arithmetic for the reader's counter and permutation.
  const mod=n=>BigInt.asUintN(32,n),dice=[];
  let counter=BigInt(seed);
  while(dice.length<2){
    counter=mod(counter+0x9e3779b9n);
    let z=mod((counter^(counter>>16n))*0x21f0aaadn);
    z=mod((z^(z>>15n))*0x735a2d97n);
    z^=z>>15n;
    if(z<4294967280n)dice.push({face:1+Number(z%20n),state:Number(counter)});
  }
  return dice;
}
function returnParty(map,draft){
  let board=S.create(map,seed,draft.cls,draft);
  const step=c=>{board=S.step(map,board,c)};
  const tactic=intent=>step({kind:'tactic',actorId:board.battle.pending?.actorId||board.battle.active,intent});
  const act=action=>tactic({kind:'act',aim:{action}});
  step({kind:'wait'});step({kind:'engage'});
  for(let i=0;i<70&&board.battle;i++){
    if(board.battle.pending)tactic({kind:'react',accept:true});
    else if(!T.owner(board))tactic({kind:'auto'});
    else if(board.actors.hero.fatigue)act('withdraw');
    else{
      if(!board.actors.hero.deep)act('dig');
      if(board.battle.units.hero.prone)act('stand');
      act('dodge');act('end');
    }
  }
  assert.equal(board.outcome,'withdrawal');
  step({kind:'join'});
  assert.equal(board.actors.hero.fatigue,1);
  return board;
}
try{
  const pack=A.parse(require('node:fs').readFileSync(0,'utf8'),65536,8);
  assert.equal(pack.format,'andnd-class-2');
  const draft=C.defaults(pack.id,pack);
  const {digest,...base}=floodgate();
  const area=A.read(A.pack({...base,heroes:{classes:[draft.cls],
    packs:[{id:pack.id,revision:pack.revision,digest:A.hash(A.canonical(pack))}]}}));
  const play=P.create(area,{play:'42'.repeat(12),seed,rng:2,partyBuild:draft});
  const map=area.encounter.map;
  stage='observed return';
  const board=returnParty(map,draft);
  const slot=p=>({area,board,play:p,draft:''});
  const option=P.options(area,play).find(o=>o.verb==='check');
  const event=area.events.find(o=>o.id===option.id);
  const action={verb:'check',id:option.id};
  const request=(s,x)=>P.request(area,s,x);
  const decide=(p,x,ctx)=>P.step(area,p,request(p,x),ctx);
  const confirm={verb:'confirm'};
  const [one,two]=randomPair(play.random);
  const original=A.canonical(slot(play));
  stage='legacy receipts';
  // Absence of board context recreates the historical one-die format.
  const prior=decide(play,action),old=decide(prior,confirm);
  assert(!Object.hasOwn(old.rolls[0],'second'));
  assert.equal(old.rolls[0].value,one.face);
  assert.equal(old.random,one.state);
  for(const p of [prior,old]){
    assert(!p.history.some(h=>Object.hasOwn(h,'checkAt')));
    const d=save(slot(p)),restored=copyFrom(d.copies.at(-1));
    assert.deepEqual(restored.current,slot(p));
    assert.deepEqual(V.fork(restored.current).play.rolls,p.rolls);
  }
  const command=request(prior,confirm);
  for(const result of [null,{roll:old.rolls[0],digest:A.hash(A.canonical(old))}]){
    const staged={...slot(prior),reserved:{command,result}};
    const d=save(staged),v=copyFrom(d.copies.at(-1));
    const receipt=v.resumeDraw();
    assert.deepEqual(v.current,slot(old));
    assert.deepEqual(v.send(command),receipt);
    assert.equal(v.resumeDraw(),null);
  }
  console.log('PASS old single-die receipts, old pending preview, both stages of prior draw reservation, fork and duplicate delivery.');
  stage='current confirmations';
  const pending=decide(play,action,board),done=decide(pending,confirm,board);
  assert.equal(pending.random,play.random);
  assert.equal(pending.history.at(-1).checkAt,board.revision);
  assert.match(pending.pending.label,/Exhaustion/);
  const roll=done.rolls[0];
  assert.equal(roll.value,one.face);
  assert.equal(roll.second,two.face);
  assert.equal(roll.chosen,Math.min(one.face,two.face));
  assert.equal(done.random,two.state);
  assert.equal(done.history.at(-1).checkAt,board.revision);
  const result=host.reader(board.actors.hero,event,roll);
  assert.equal(result.selected,roll.chosen);
  assert.equal(result.success,done.known.hero.includes(event.fact));
  const cancelled=decide(pending,{verb:'cancel'},board);
  assert.equal(cancelled.random,play.random);
  assert.equal(cancelled.rolls.length,0);
  const upgraded=copyFrom(save(slot(prior)).copies.at(-1));
  upgraded.send(command);
  assert.deepEqual(upgraded.current.play.rolls,done.rolls);
  assert.equal(upgraded.current.play.random,two.state);
  V.inspect(clone(upgraded.current),true);
  const channel=open({mode:'story',read:()=>slot(play),text:'Inspect the room'});
  const {mode,nonce,version,choices}=channel.packet;
  const index=choices.find(c=>c.label===option.label).index;
  const proposal=channel.review(JSON.stringify({mode,nonce,version,index}));
  assert.equal(proposal.preview.cost,pending.pending.label);
  const d=save(slot(play)),v=d.vault;
  v.send(proposal.confirm());
  refuse(()=>proposal.confirm());
  assert.deepEqual(v.current.play.pending,pending.pending);
  const cmd=request(v.current.play,confirm);
  const receipt=v.send(cmd);
  assert.deepEqual(v.current.play.rolls,done.rolls);
  assert.equal(v.current.play.random,two.state);
  assert.deepEqual(v.current.play.known,done.known);
  assert.equal(d.copies.length,5);
  for(const [i,rows] of d.copies.entries()){
    if(!i)continue;
    const latest=rows.filter(Boolean).map(s=>JSON.parse(s)).sort((a,b)=>b.generation-a.generation)[0];
    assert.equal(latest.payload.version,3);
    const local=copyFrom(rows);
    if(i===1)local.send(cmd);
    else if(i<4){
      assert.equal(local.current.reserved.checkAt,board.revision);
      assert.equal(!!local.current.reserved.result,i===3);
      assert.deepEqual(local.resumeDraw(),receipt);
    }
    assert.deepEqual(local.current,v.current);
    assert.deepEqual(local.send(cmd),receipt);
    assert.deepEqual(local.current,v.current);
  }
  console.log('PASS unreserved old preview uses current rules on fresh confirmation. New preview, cancel, typed review, both draw interruptions and committed restart match two independent dice and next random state.');
  stage='boundary and actor refusals';
  const after=S.step(map,board,{kind:'select',actorId:'ally'});
  const later=V.advanceBoard(slot(done),after);
  V.inspect(clone(later),true);
  assert.deepEqual(V.fork(later).play.rolls,done.rolls);
  const actor=decide(play,{verb:'switch'},board);
  const other=decide(decide(actor,action,board),confirm,board);
  assert.equal(other.rolls[0].actor,'ally');
  assert(!Object.hasOwn(other.rolls[0],'second'));
  for(const change of [
    b=>b.board.actors.hero.fatigue=0,b=>b.board.actors.hero.fatigue=2,
    b=>b.play.history[0].checkAt=1,b=>b.play.history.at(-1).checkAt=0,
    b=>b.play.history.at(-1).checkAt=board.revision+1,b=>delete b.play.history.at(-1).checkAt,
    b=>b.play.rolls[0].second=0,b=>b.play.rolls[0].chosen=21,b=>b.play.random^=1
  ]){
    const copy=clone(slot(done));change(copy);
    refuse(()=>V.inspect(copy,true));
  }
  for(const bad of [{fatigue:0},{checkAt:1},{version:3},{second:20}])
    refuse(()=>decide(pending,{...confirm,...bad},board));
  const stale=clone(copyFrom(d.copies[2]).current);
  stale.reserved.checkAt++;
  refuse(()=>V.inspect(stale,true));
  assert.equal(A.canonical(slot(play)),original);
  console.log('PASS historical board boundary after later selection, unaffected companion and',denied,'refusals including forged fatigue, board revision, die, actor context and command fields.');
  if(process.argv[1]==='--dm-only'){
    stage='local offer consistency';
    const offer=b=>open({mode:'story',read:()=>b,text:'Inspect the room'});
    const finish=(base,ctx)=>decide(base,confirm,ctx);
    const transfer=state=>decide(decide(state,{verb:'handoff',writer:'chat'},board),
      {verb:'handoff',writer:'app'},board);
    for(const state of [old,done,cancelled,finish(prior,board),finish(transfer(pending),board),finish(transfer(prior))]){
      const b=slot(state),before=A.canonical(b);
      assert(offer(b).packet.choices.length>0);
      assert.equal(A.canonical(b),before);
    }
    const invalid=[];
    for(const state of [old,finish(transfer(prior))]){
      const mixed=clone(slot(state));
      mixed.play.history[0]=clone(pending.history[0]);
      invalid.push(mixed);
    }
    const corrupt=clone(copyFrom(d.copies[2]).current);
    delete corrupt.reserved.checkAt;
    invalid.push(corrupt);
    stage='local offer, review and dispatch';
    for(const mode of ['story','board']){
      let current=slot(play);
      const issue=()=>open({mode,read:()=>current,text:'Inspect the room'});
      const issued=issue();
      const {nonce,version,choices}=issued.packet;
      const index=mode==='story'?choices.find(c=>c.label===option.label).index:0;
      const raw=JSON.stringify({mode,nonce,version,index});
      for(const changed of invalid){
        current=slot(play);
        const pending=issued.review(raw);
        current=changed;
        const before=A.canonical(current);
        assert.throws(issue,/unavailable/);
        assert.throws(()=>issued.review(raw),/unavailable/);
        assert.throws(()=>pending.confirm(),/unavailable/);
        assert.equal(A.canonical(current),before);
        current=slot(play);
        assert.throws(()=>pending.confirm(),/unavailable/);
      }
    }
    console.log('PASS DM proposals refused all three mixed recovery cases in story and board at issue, review and dispatch. Failed dispatch stayed closed. Six valid, upgraded, cancelled and transferred histories admitted.');
    process.exit(0);
  }
  stage='reservation marker removal';
  let faults=0;
  function expectRejection(name,fn){
    try{fn()}catch(e){
      assert.match(e.message,/boundary/i);
      return;
    }
    console.log('FAIL',name);
    faults++;
  }
  const corrupt=clone(copyFrom(d.copies[2]).current);
  delete corrupt.reserved.checkAt;
  expectRejection('a newly reserved check can be downgraded despite the stamped preview',
    ()=>copyFrom(save(corrupt).copies.at(-1)).resumeDraw());
  const mixed=clone(slot(old));
  mixed.play.history[0]=pending.history[0];
  expectRejection('a one-die confirmation can replace the stamped preview outcome',
    ()=>V.inspect(mixed,true));
  const transfer=decide(decide(pending,{verb:'handoff',writer:'chat'},board),
    {verb:'handoff',writer:'app'},board);
  assert.deepEqual(decide(transfer,confirm,board).rolls.map(r=>r.chosen),[roll.chosen]);
  expectRejection('an intervening writer handoff can conceal the stripped boundary',
    ()=>decide(transfer,confirm));
  if(faults)process.exitCode=1;
  else console.log('PASS stripped reservation, mixed old and new confirmation and intervening writer transfer refused. Valid transfer kept two dice.');
}catch{
  console.error('FAIL isolated reader check during '+stage);
  process.exitCode=1;
}
"""


def main():
    parser = ArgumentParser()
    parser.add_argument("--candidate", action="store_true", help="Apply the proposed change to the temporary copy only")
    parser.add_argument("--dm-only", action="store_true", help="Check the local offer boundary separately")
    args = parser.parse_args()
    candidate = args.candidate
    root = Path(__file__).resolve().parents[1]
    files = [
        "game/ferry.json", "campaign/autoplay-linked.cjs", "campaign/autoplay.cjs",
        "campaign/game-runtime.cjs", "campaign/lockhouse-map.json", "campaign/lockhouse-story.json",
        "campaign/dm-decisions.cjs", "campaign/production-rules.cjs",
        *(f"campaign/rules-expansion/{name}.cjs" for name in ["index", "modifiers", "record", "grants"]),
        *(f"game/{name}.js" for name in [
            "spell-data", "spell-practice", "dm-rules", "player-content", "characters",
            "tactics-map", "tactics", "square-map", "square", "area", "area-dm", "dm-narrator",
            "area-play", "dm-tactics", "area-store", "dm-link",
        ]),
    ]
    with TemporaryDirectory() as tmp:
        hashes = {}
        for item in files:
            contents = (root / item).read_bytes()
            hashes[item] = sha256(contents).hexdigest()
            target = Path(tmp) / item
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_bytes(contents)
        if candidate:
            patch = root / "evidence/production/10/reader-fatigue.patch"
            run(["patch", "--batch", "--forward", "--fuzz=0", "-p1", "-i", patch],
                cwd=tmp, check=True, capture_output=True, timeout=10)
            print("Temporary candidate only. SHA-256", sha256(patch.read_bytes()).hexdigest())
        else:
            print("Current writer in a temporary source copy.")
        child = run(["node", "-e", CHECK, "--", *(["--dm-only"] if args.dm_only else [])], cwd=tmp, capture_output=True, text=True, timeout=90)
        if child.stdout and not child.stderr:
            print(child.stdout, end="")
        if child.returncode or child.stderr or child.stdout.count("PASS ") != 4:
            if child.stderr.startswith("FAIL isolated reader check during ") and len(child.stderr) < 100:
                raise SystemExit(child.stderr.strip())
            raise SystemExit("FAIL isolated reader test")
        for name, digest in hashes.items():
            if sha256((root / name).read_bytes()).hexdigest() != digest:
                raise SystemExit("FAIL public source changed while running")
        for name in ["game/area-play.js", "game/area-store.js", "campaign/dm-decisions.cjs"]:
            print("SHA-256", name, hashes[name])


if __name__ == "__main__":
    main()
