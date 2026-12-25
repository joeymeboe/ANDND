// Source-checked player training, owned supplies and host receipts. All
// play state is synthetic. The supplied class stays in memory.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict');
const training=require('../campaign/player-training.cjs'),M=require('../campaign/player-migration.cjs');
const {Area:A,AreaStore:V,Square:S}=require('../campaign/game-runtime.cjs');
const {floodgate}=require('../campaign/autoplay-linked.cjs');
const read=f=>fs.readFileSync(f,'utf8');
const sources='renderer navigation spell-data spell-practice dm-rules player-content characters area party-ledger party combat wolf-rules wolf-duel tactics-map tactics explore bell-save bell-quest';
const {Q,C,L,P,E}=vm.runInNewContext(sources.split(' ').map(n=>read('game/'+n+'.js')).join('\n;\n')+
  '\n;({Q:BellQuest,C:Characters,L:PartyLedger,P:Party,E:Explore})',{TextEncoder});
function run(){
  const pack=JSON.parse(read('private/player-content/Pugilist-3.5.json'));
  const spec={id:'bell',revision:1,level:5,classes:[pack.id],capacity:2,packs:[M.pin(pack)]};
  const base=C.defaults(pack.id,pack);
  const draft=kit=>({...base,kit});
  function save(kit,level=5,tired=0,seed=87){
    const actor=L.actor(spec,draft(kit),pack);
    let s=E.upgrade(P.upgrade(P.attach(Q.create({story:3},null,seed),actor)));
    if(level===6)s=Q.step(s,{kind:'advance',actorId:'hero',run:s.run,revision:s.revision});
    s.actors.hero.fatigue=tired;
    return M.snapshot(spec,s);
  }
  let authorized=0,declined=0,restored=0;
  const no=fn=>{a.throws(fn);declined++};
  const decision=(tool='thieves',ability='dex')=>({id:'test',ability,tool,dc:12});
  const commands=faces=>['prepare','roll','confirm'].map((verb,revision)=>({actor:'hero',
    decision:'test',request:'cmd'+revision,revision,verb,...(revision===1?{faces}:revision===2?{bonus:{}}:{})}));
  function settle(provider,q,bonus,tired=false){
    const journal=provider.session(q),start=journal.start(),cmd=commands(tired?[13,7]:[13]);
    const rolled=cmd.slice(0,2).reduce(journal.send,start);
    a.equal(rolled.pending.plan.tool,q.tool);
    const cp=journal.checkpoint(rolled);
    const fresh=provider.session(q),next=fresh.restore(cp.text,cp.head);restored++;
    const end=fresh.send(next,cmd[2]),out=end.entries.at(-1).result;
    a.deepEqual(fresh.send(end,cmd[2]),end);
    a.equal(out.selected,tired?7:13);
    a.equal(out.modifier,bonus);
    a.equal(out.success,out.selected+bonus>=12);
    a.equal(out.mode,tired?'disadvantage':'normal');
    authorized++;return cp;
  }
  const tools=['thieves','carpenter','dice'];
  const keys=[];
  for(const supplies of ['explorer','dungeon'])for(const carried of tools)for(const trained of tools){
    const kit=supplies==='explorer'&&carried==='thieves'&&trained==='thieves'?'unarmed':
      ['unarmed',supplies,carried,trained].join('-');
    keys.push(kit);
    for(const level of [5,6]){
      const before=save(kit,level),bytes=JSON.stringify(before),p=training.bell(before);
      a.deepEqual(p.gear,{armor:'light',proficient:true,ac:14,owned:carried,trained});
      for(const tool of tools){
        if(tool!==carried||tool!==trained){no(()=>p.session(decision(tool)));continue}
        const expected={str:7,dex:5,con:5,int:2,wis:4,cha:3};
        for(const [ability,bonus] of Object.entries(expected))settle(p,decision(tool,ability),bonus);
      }
      a.equal(JSON.stringify(before),bytes);
    }
  }
  a.deepEqual(keys.sort(),Object.keys(C.study.kitChoices).sort());
  const first=save('unarmed'),review=training.bell(first),request=decision();
  const cp=settle(review,request,5);
  settle(training.bell(save('unarmed',5,1)),request,5,true);
  for(const diff of [save('unarmed',6),save('unarmed',5,1),save('unarmed',5,0,94),
    save('unarmed-dungeon-thieves-thieves'),{...first,campaign:{...spec,revision:2}}])
      no(()=>training.bell(diff).session(request).restore(cp.text,cp.head));
  no(()=>training.bell({...first,campaign:{...spec,packs:[]}}));
  no(()=>training.bell(save('unarmed',5,6)));
  no(()=>review.session({...request,tool:'other'}));
  no(()=>review.session({...request,traits:{tools:['thieves']}}));
  no(()=>review.session({...request,dc:31}));
  no(()=>review.session({...request,ability:'other'}));
  const damaged=JSON.parse(first.token),state=JSON.parse(damaged.body);
  for(const delta of [{owner:'ally'},{equipped:true},{name:'Other'}]){
    const s=structuredClone(state);
    Object.assign(s.actors.hero.inventory[2],delta);
    no(()=>M.snapshot(spec,s));
  }
  const {digest,...body}=A.copy(floodgate());
  const area=A.read(A.pack({...body,heroes:{classes:[pack.id],packs:spec.packs}}));
  const selected=A.copy(draft('unarmed-dungeon-dice-dice'));
  const slot=V.fresh(area,selected);
  no(()=>training.adventure(slot));
  slot.board=S.create(area.encounter.map,slot.play.seed,pack.id,selected);
  const frozen=A.canonical(slot),owner=training.adventure(slot);
  settle(owner,decision('dice','int'),2);
  no(()=>owner.session(request));
  no(()=>training.adventure({...slot,draft:'pending'}));
  const switched={...slot,board:S.step(area.encounter.map,slot.board,{kind:'select',actorId:'ally'})};
  no(()=>training.adventure(switched));
  const changed=A.copy(slot);changed.board.actors.hero.inventory[2].owner='ally';
  no(()=>training.adventure(changed));
  a.equal(A.canonical(slot),frozen);
  console.log('PASS 18 kits at levels 5 and 6. Light armor, owned set and training cross-checked. Six abilities, exhaustion, an authorized adventure and Bell Lane.');
  console.log('PASS',authorized,'approved rolls,',restored,'pending receipt restores and',declined,'refusals including mismatched equipment, permission, actor and history. No live saves.');
}
try{run()}catch(e){
  console.error('Training check failed',e.name,e.stack?.split('\n').filter(s=>s.includes('production-tools31.cjs')).slice(0,3));
  process.exitCode=1;
}
