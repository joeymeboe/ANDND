// Exercise the owner's reviewed class in memory. No authored private
// adventure, original PDF, installed game or saved play is read or written.
'use strict';
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const a=require('node:assert/strict');
const {release}=require('./production-source-eligibility.cjs');
const {Area:A,AreaPlay:P,AreaStore:V,Characters:C,DMRules:R}=require('../campaign/game-runtime.cjs');
const {journey,memory,floodgate}=require('../campaign/autoplay-linked.cjs');
const read=f=>readFileSync(f,'utf8');
const clone=x=>JSON.parse(JSON.stringify(x));
const eq=(x,y)=>a.deepEqual(clone(x),clone(y));
function runtime(source){
  return vm.runInNewContext(source+'\n;({C:Characters,T:Tactics,P:Party,Q:BellQuest,S:BellSave,L:PartyLedger,E:Explore})',
    {window:{},game:{steps:[]},hero:{},paused:'',story:0,TextEncoder});
}
async function check(){
  const modules='renderer navigation spell-data spell-practice dm-rules player-content characters area party-ledger party combat wolf-rules wolf-duel tactics-map tactics explore bell-save bell-quest';
  const current=runtime(modules.split(' ').map(n=>read('game/'+n+'.js')).join('\n;\n'));
  const prior=runtime(release('0.30')),pack=JSON.parse(read('private/player-content/Pugilist-3.5.json'));
  const d=C.defaults('pugilist',pack),o=C.options(d.cls,d.background,d.custom);
  const pin=current.L.pin(pack),spec={id:'bell',revision:1,level:5,classes:[d.cls],capacity:2,packs:[pin]};
  let negatives=0;
  const deny=fn=>{a.throws(fn);negatives++};
  // Check both previous presets from the pinned release without a save rewrite.
  const legacy=prior.C.options(d.cls,d.background,pack);
  eq(legacy.scores,o.scores.slice(0,2));
  eq(prior.C.defaults(d.cls,pack),d);
  for(const scores of legacy.scores){
    const priorDraft={...d,scores},actor=prior.C.create(priorDraft);
    const rows=new Map(),storage={getItem:k=>rows.get(k)??null,setItem:(k,s)=>rows.set(k,s)};
    prior.L.saveDraft(priorDraft,pack,false,storage);
    const state=prior.E.upgrade(prior.P.upgrade(prior.P.attach(prior.Q.create(null,null,87),actor)));
    prior.S.save(storage,null,state);
    const bytes=[...rows];
    eq(current.L.loadDraft(storage).draft,priorDraft);eq(current.S.load(storage).state,state);
    eq([...rows],bytes);eq(C.create(priorDraft),actor);
    eq(C.profile(actor),prior.C.profile(actor));
    eq(C.levelUp(actor),prior.C.levelUp(actor));
    const initial=prior.T.create(state,'gate');
    eq(current.T.create(state,'gate'),initial);
    a.equal(initial.active,'hero');
    const aim={kind:'act',aim:{action:'brace'}};
    eq(current.T.step(initial,'hero',aim),prior.T.step(initial,'hero',aim));
  }
  console.log('PASS both 0.30 presets. Unchanged draft and save bytes, profiles, level award, battle entry and first paid action.');
  const baseline={str:16,dex:14,con:15,int:9,wis:13,cha:11};
  const seen=new Set();
  for(const scores of o.scores){
    const deltas=Object.keys(baseline).map(k=>scores[k]-baseline[k]);
    a(deltas.every(n=>[0,1,2].includes(n)));
    a.equal(deltas.reduce((x,y)=>x+y),2);
    seen.add(deltas.join(','));
    const actor=current.L.actor(spec,{...d,scores},pack);
    for(const x of [actor,C.levelUp(actor)]){
      const p=C.profile(x),con=Math.floor((scores.con-10)/2);
      a.equal(p.maxHp,3+x.level*(5+con));
      a.equal(p.ac,12+con);a.equal(p.attack,3+Math.floor((scores.str-10)/2));
      for(const k of Object.keys(baseline))a.equal(p.saves[k],Math.floor((scores[k]-10)/2)+(['str','con'].includes(k)?3:0));
      a.equal(p.skills.Intimidation,3+Math.floor((scores.cha-10)/2));
    }
  }
  a.equal(seen.size,21);a.equal(o.scores.length,21);
  let kits=0;
  for(const [bag,bagName] of Object.entries({explorer:'Explorer’s pack',dungeon:'Dungeoneer’s pack'})){
    const tools={thieves:'Thieves’ tools',carpenter:'Carpenter’s tools',dice:'Dice set'};
    for(const [tool,name] of Object.entries(tools))for(const training of Object.keys(tools)){
      const key=bag==='explorer'&&tool==='thieves'&&training==='thieves'?'unarmed':'unarmed-'+[bag,tool,training].join('-');
      const actor=C.create({...d,kit:key});
      eq(actor.inventory.map(i=>i.name),['Leather armor',bagName,name]);
      eq(current.L.worn(actor).map(x=>x.worn),[true,false,false]);
      eq(C.equip(actor,key),actor);
      eq(C.levelUp(actor).inventory,actor.inventory);
      const check={kind:'ability',ability:'dex',tool:training,dc:12},sheet=R.fromCharacter(C,actor);
      eq(sheet.tools,[training]);
      a.equal(R.resolve(sheet,check,[7]).modifier,5);
      const blocked=R.fromCharacter(C,actor,{tools:[]});
      eq(blocked.tools,[]);deny(()=>R.preview(blocked,check));
      if(training!==tool)deny(()=>R.preview(sheet,{...check,tool}));
      if(key!=='unarmed')deny(()=>C.equip(actor,'unarmed'));
      kits++;
    }
  }
  a.equal(kits,18);a.equal(Object.keys(o.kits).length,kits);
  for(const scores of [baseline,{...baseline,str:19},{...baseline,str:18,dex:15},{...baseline,int:8,con:18}])
    deny(()=>C.create({...d,scores}));
  for(const kit of ['unarmed-explorer-thieves-thieves','unarmed-dungeon-thieves-other','guard','unarmed '])
    deny(()=>C.create({...d,kit}));
  console.log('PASS all 21 score improvements and 18 starting combinations. Saves, skills, equipment, explicit campaign tool overrides and training matched.');
  const build={...d,kit:'unarmed-dungeon-dice-carpenter',scores:o.scores.find(s=>s.str===17&&s.con===16)};
  const authoring=clone(floodgate());delete authoring.digest;
  const edition=(revision,packs)=>A.read(A.pack({...authoring,revision,heroes:{classes:['pugilist'],packs}}));
  const allowed=edition(1,[pin]),disabled=edition(1,[]);
  a(P.canBuild(allowed,build));a(!P.canBuild(disabled,build));deny(()=>V.fresh(disabled,build));
  const slot=V.fresh(allowed,build),before=A.canonical(slot);
  slot.play=P.step(allowed,slot.play,P.request(allowed,slot.play,{verb:'talk',id:'ivo'}));
  const old=A.canonical(slot),next=V.upgrade(slot,edition(2,[pin]));
  a.notEqual(old,before);a.equal(A.canonical(slot),old);a.equal(next.area.revision,2);
  eq(next.play.partyBuild,build);
  // Receipt bodies bind the revised campaign's digest. Reconstruct the
  // exact request on the new revision before comparing its result.
  const start=P.create(next.area,{play:slot.play.play,seed:slot.play.seed,rng:2,partyBuild:build});
  eq(next.play,P.step(next.area,start,P.request(next.area,start,{verb:'talk',id:'ivo'})));
  deny(()=>V.upgrade(slot,edition(2,[])));deny(()=>V.revise(slot,JSON.stringify({...pack,revision:36})));
  const disk=memory(),vault=V.open(disk);
  vault.commit(V.add(vault.data,slot));
  const fork=V.fork(next);vault.commit(V.add(vault.data,fork));
  const recovered=V.open(disk);eq(recovered.current,fork);
  recovered.commit({...recovered.data,active:slot.play.play});
  a.equal(A.canonical(V.open(disk).current),old);
  const r=journey(7,{partyBuild:build,ending:'spillway',detour:true});r.reload();
  const s=r.slot;
  eq(s.board.heroBuild,build);eq(s.board.actors.hero.inventory,C.create(build).inventory);
  a.equal(s.play.ending,'spillway');a.equal(s.board.encounters,2);
  eq(await V.restore(await V.backup(s),undefined,[s.area]),s);
  console.log('PASS same-edition campaign upgrade, separate play and exact return, two encounters, ending, cold replay and password-free file recovery.');
  console.log('PASS',negatives,'refusals. No new class edition, extra permission or play created outside disposable storage.');
}
check().catch(e=>{
  console.error('Class check failed',e.stack?.split('\n').filter(s=>s.includes('production-training31.cjs')).slice(0,2));
  process.exitCode=1;
});
