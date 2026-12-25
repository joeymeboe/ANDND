// All IDs are inert 2014 table entries. No active play, network or credentials.
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8');
const {bell}=require('../campaign/player-training.cjs');
const {snapshot}=require('../campaign/player-migration.cjs');
const files='renderer navigation spell-data spell-practice dm-rules player-content characters area party-ledger party combat wolf-rules wolf-duel tactics-map tactics explore bell-save bell-quest';
const run=new vm.Script(files.split(' ').map(n=>read('game/'+n+'.js')).join('\n;\n')+
  '\n;({C:Characters,L:PartyLedger,Q:BellQuest,S:BellSave,E:Explore,P:Party,R:DMRules})');
const runtime=()=>run.runInNewContext({TextEncoder});
const copy=x=>JSON.parse(JSON.stringify(x));
const eq=(x,y)=>a.deepEqual(copy(x),copy(y));
function test(){
  const {C,L,Q,S,E,P,R}=runtime(),pack=JSON.parse(read('private/player-content/Pugilist-3.5.json'));
  const spec={id:'bell',revision:1,level:5,capacity:2,classes:[pack.id],packs:[L.pin(pack)]};
  const d=C.defaults(pack.id,pack),{kitId,resolveKit,toolTypes,starters}=C.study;
  const tools='thieves alchemist brewer calligrapher carpenter cartographer cobbler cook glassblower jeweler leatherworker mason painter potter smith tinker weaver woodcarver dice dragonchess cards ante'.split(' ');
  const gear='leather club dagger greatclub handaxe javelin hammer mace quarterstaff sickle spear crossbow dart shortbow sling'.split(' ');
  eq(Object.keys(toolTypes),tools);eq(Object.keys(starters),gear);
  let denied=0,checks=0;
  const no=f=>{a.throws(f);denied++};
  const all=new Set();
  for(const pack of ['explorer','dungeon'])for(const tool of tools)for(const training of tools)
    for(const item of gear){
      const id=kitId(pack,tool,training,item);
      eq(resolveKit(id),{pack,tool,training,item});
      all.add(id);
    }
  a.equal(all.size,14520);
  eq(Object.keys(C.study.kitChoices).filter(k=>all.has(k)),Object.keys(C.options(pack.id).kits));
  for(const kit of ['unarmed-explorer-thieves-thieves','leather-dungeon-cards-cards','unarmed-dungeon-mason-wand',
    'unarmed-dungeon-cards-dice-extra','__proto__','unarmed-dungeon-thieves-constructor','unarmed-dungeon',''])
    no(()=>C.create({...d,kit}));
  const start=(kit,exhaustion=0,story=0)=>{
    const actor=L.actor(spec,{...d,kit},pack);
    const initial=E.upgrade(P.upgrade(P.attach(Q.create({story},null,87),actor)));
    initial.actors.hero.fatigue=exhaustion;
    return S.validate(initial);
  };
  const command=(s,intent)=>({kind:'explore',actorId:intent.actorId??'hero',run:s.run,
    revision:s.revision,area:s.world.place,intent});
  const intent=(tool,ability='dex',dc=13)=>({kind:'tool',actorId:'hero',ability,dc,tool});
  const box=new Map(),disk={getItem:k=>box.get(k)??null,setItem:(k,v)=>box.set(k,v)};
  for(const [j,tool] of tools.entries()){
    const supplies=j%2?'explorer':'dungeon',item=gear[j%gear.length];
    const kit=kitId(supplies,tool,tool,item),mismatch=kitId(supplies,tool,tools[(j+1)%tools.length],item);
    let s=start(kit,j%2,3);
    const hero=s.actors.hero,p=C.profile(hero);
    eq(hero.inventory.map(i=>[i.owner,i.type,i.equipped]),[
      ['hero',item,item==='leather'],['hero','pack',false],['hero','tools',false]]);
    eq(L.worn(hero).map(i=>i.worn),[item==='leather',false,false]);
    eq([p.ac,p.attack,p.weapon,p.prepared,p.maxSlots],[14,7,'Unarmed',[],[0,0,0]]);
    eq(R.fromCharacter(C,hero).tools,[tool]);eq(R.fromCharacter(C,hero,{tools:[]}).tools,[]);
    eq(C.equip(hero,kit),hero);no(()=>C.equip(hero,mismatch));
    eq(bell(snapshot(spec,s)).gear,{armor:item==='leather'?'light':'none',proficient:true,ac:14,owned:tool,trained:tool});
    const other=start(mismatch);
    for(const t of [tool,tools[(j+1)%tools.length]])no(()=>Q.step(other,command(other,intent(t))));
    box.clear();
    L.saveDraft({...d,kit},pack,false,disk);eq(L.loadDraft(disk).draft,{...d,kit});
    S.save(disk,null,s);
    for(const ability of C.abilities){
      const before=copy(s),cmd=command(s,intent(tool,ability));
      a.equal(E.reason(s,cmd.intent),'');eq(s,before);
      const n=Q.step(s,cmd),r=n.world.toolCheck;
      eq(r.number,++checks-j*7);
      a.equal(r.tool,tool);a.equal(r.ability,ability);a.equal(r.dc,13);
      a.equal(r.faces.length,j%2?2:1);
      a.equal(r.bonus,Math.floor((hero.scores[ability]-10)/2)+3);
      a.equal(r.total,Math.min(...r.faces)+r.bonus);
      a.equal(Q.step(n,cmd),n);
      const w=copy(n.world);delete w.toolCheck;delete before.world.toolCheck;
      eq(w,before.world);
      eq([n.actors,n.seed,n.story,n.journal,n.camp],[s.actors,s.seed,s.story,s.journal,s.camp]);
      S.save(disk,S.load(disk),n);s=S.load(disk).state;eq(s,n);
    }
    const six=Q.step(s,{kind:'advance',actorId:'hero'});
    a.equal(six.actors.hero.level,6);eq(six.world.toolCheck,s.world.toolCheck);
    const again=Q.step(six,command(six,intent(tool,'wis',30)));checks++;
    a.equal(again.world.toolCheck.number,7);
    const done=Q.step(again,{kind:'longRest'});
    eq(done.world.toolCheck,again.world.toolCheck);
  }
  const s=start('unarmed'),cmd=command(s,intent('thieves'));
  for(const patch of [{actorId:'ally'},{faces:[20]},{helper:true},{ability:'other'},{dc:0},{dc:31},{dc:1.5},
    {tool:'cards'},{tool:'constructor'},{tool:null},{tool:'__proto__'},{bonus:8}])
    no(()=>Q.step(s,command(s,{...cmd.intent,...patch})));
  for(const patch of [{owner:'ally'},{name:'Other'},{equipped:true}]){
    const forged=copy(s);Object.assign(forged.actors.hero.inventory[2],patch);
    no(()=>Q.step(forged,cmd));
  }
  const settled=Q.step(s,cmd);
  for(const patch of [{total:99},{bonus:0},{faces:[0]},{tool:'cards'},{number:2},{dc:31},{actorId:'ally'},{story:1}]){
    const broken=copy(settled);Object.assign(broken.world.toolCheck,patch);no(()=>S.validate(broken));
  }
  no(()=>start('unarmed',6)); // full HP no longer legal at this exhaustion
  const six=copy(s);six.actors.hero.fatigue=6;six.hp=six.actors.hero.hp=19;
  no(()=>S.validate(six));no(()=>Q.step(six,command(six,cmd.intent)));
  const fresh=runtime();
  eq(fresh.S.validate(copy(settled)),settled);
  const route=Q.step(start('unarmed',0,1),{kind:'choice'});
  const board=Q.step(route,command(route,{kind:'trail',route:'gate',choice:'safe'}));
  const fight=Q.step(board,command(board,{kind:'engage'}));
  for(const busy of [route,board,fight])no(()=>Q.step(busy,command(busy,cmd.intent)));
  no(()=>L.actor({...spec,packs:[]},d,pack));
  const basic=E.upgrade(P.upgrade(P.attach(Q.create(null,null,87),C.create(C.defaults('fighter')))));
  no(()=>Q.step(basic,command(basic,cmd.intent)));
  console.log('PASS',all.size,'canonical build IDs including 18 old presets. Two supply packs, 22 carried and trained sets, 15 starting items. Fixed ownership, unarmed AC and no spell slots.');
  console.log('PASS',checks,'tool checks at 5 and 6. All six abilities, exhaustion, save, reload, advancement and long rest.',denied,'refusals. Original quest seed, clock, journal, supplies and route unchanged.');
}
try{test()}catch(e){
  console.error('Equipment check failed',e.name,e.stack?.split('\n').filter(s=>s.includes('production-tools32.cjs')).slice(0,4));
  process.exitCode=1;
}
