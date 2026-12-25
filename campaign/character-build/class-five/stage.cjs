'use strict';
// Offline proposal only. Validate original independent inputs before emitting
// any new bytes. The coordinator reviews the two proposed reader pin deltas.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {children}=require('../classes/sources.cjs');
const {library}=require('../spells.cjs');
const P=require('../../../game/spell-progression.js');
const root=path.resolve(__dirname,'../../..'),dir=path.join(root,'evidence/production/spells/overnight/class-five');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const edits=new Map();
function change(file,key,text){
  const src=edits.get(file)??read(file);
  assert.equal(src.split(key).length,2,'Review '+file+' '+key.slice(0,48));
  edits.set(file,src.replace(key,()=>text));
}
function build(){
  const paths={
    barbarian:['path-of-the-totem-warrior'],bard:['college-of-lore'],
    cleric:['life','knowledge','nature','light','war','trickery','tempest'],druid:['circle-of-the-land'],
    fighter:['champion','battle-master','eldritch-knight'],monk:['way-of-the-open-hand','way-of-the-four-elements'],
    paladin:['oath-of-devotion','oath-of-vengeance'],ranger:['hunter'],rogue:['assassin'],
    sorcerer:['wild-magic','draconic-bloodline'],warlock:['archfey','fiend','great-old-one'],wizard:['school-of-evocation']
  };
  const spells={},progression={},bonus={};
  const phb=library.entries.filter(r=>r.source==='phb'&&r.level<=3);
  for(const [cls,ids] of Object.entries(paths)){
    for(const id of ids)assert.equal(children.get(id).parent,cls);
    const k=cls==='fighter'?'eldritch-knight':ids[0];
    if(!P.progression(cls,4,k).ability)continue;
    progression[cls]=[4,5].map(level=>{
      const {slots,pactRank,pactCount,maxLearnedRank:rank}=P.progression(cls,level,k);
      if(pactCount)slots[pactRank-1]=pactCount;
      return {rank,slots:slots.slice(0,3)};
    });
    if(cls!=='fighter')spells[cls]=Array.from({length:progression[cls][1].rank+1},(_,rank)=>
      phb.filter(r=>r.level===rank&&r.classes.includes(cls)).map(r=>r.id));
  }
  for(const g of require('../../dm-spell-grants.json').groups){
    if(g.kind!=='subclass'||g.source!=='phb'||!['cleric','druid','warlock','paladin'].includes(g.class))continue;
    for(const r of g.routes){
      if(r.min>5||r.access!==(g.class==='warlock'?'expanded-choice':'always-prepared'))continue;
      const id=r.option??(g.class==='paladin'?'oath-of-':'')+g.id.slice(('subclass-phb-'+g.class+'-').length);
      if(g.class!=='druid'&&!paths[g.class].includes(id))continue;
      for(const spell of r.spells)assert(library.lookup(spell));
      (bonus[id]??=[]).push({min:r.min,spells:r.spells});
    }
  }
  const rituals=phb.filter(r=>r.tags.includes('ritual')).map(r=>r.id);
  const school=spells.wizard[1].filter(id=>['evocation','abjuration'].includes(library.lookup(id).school));
  const data={paths,spells,progression,bonus,rituals,school};
  const game='game/creator-growth43.js',policy='game/house-choices43.js';
  const adv=read('game/advancement44.js');
  const slice=(start,end)=>adv.slice(adv.indexOf(start),adv.indexOf(end));
  const names=slice('  const names=', '  function path(');
  const improve=slice('  function improve(', '  function resolve(');
  assert(names.includes('Charisma')&&improve.includes('growth-asi-'));
  const maker=require('./resolve.cjs').toString();
  const code=names+improve+'  const five=('+maker+')('+JSON.stringify(data)+',improve);\n';
  change(game,'  function resolve(a,p,level,picks){',code+'  function resolve(a,p,level,picks){');
  change(game,'    const expanded=expansion?.supported(a,level);',`    const expanded=expansion?.supported(a,level);
    const core=expansion&&five.supports(a.cls,a.subclass,level);`);
  change(game,'(expanded||[2,3].includes(level))','(core||expanded||[2,3].includes(level))');
  change(game,'const extra=expanded?', 'const extra=core?five.resolve(prior,level,picks,p):expanded?');
  change(game,'    if(scores)expansion.equipment(row);',`    if(scores){
      expansion.equipment(row);
      if(five.supports(cls,a.subclass,level))five.finish(row);
    }`);
  change(game,'    if(t.kiSpells',`    if(five.supports(cls,subclass,level)&&['cleric','druid'].includes(cls)&&defer){
      p.rituals=prepared.filter(id=>five.ritual(id));
      p.actions=union(priorActions,t.actions||[],prepared,cantrips,p.rituals.map(k=>'ritual-'+k));
    }
    if(t.kiSpells`);
  change(game,'next.slots[step.level===3?1:0]-=spent;', 'next.slots[q.maxSlots.findIndex(n=>n>0)]-=spent;');
  change(game,'Object.freeze({options,apply,rebuild})','Object.freeze({options,apply,rebuild,coreFive:five.supports})');
  change(policy,'  const inactive=new Set((',`  const inactive=new Set(('slow-fall stunning-strike destroy-undead-cr-half wild-shape-cr-half-swim bardic-inspiration-d8 '+`);
  const index='campaign/character-build/classes/index.cjs';
  change(index,'    (n<=3||Advancement44.supported','    (n<=3||G.coreFive?.(cls,parent?id:null,n)||Advancement44.supported');
  change(index,"if(cls==='rogue'&&!parent)data.onlyMastermind","if(cls==='rogue'&&!parent&&!G.coreFive)data.onlyMastermind");
  change(policy,'inactive:id=>inactive.has(id)',"inactive:(id,path)=>inactive.has(id)||path==='assassin'&&id==='uncanny-dodge'");
  for(const file of [index,'campaign/character-build/classes/reader.cjs']){
    const current=file===index?'actor':'a';
    change(file,'!H.inactive(id)',`!H.inactive(id,${current}.subclass)`);
    change(file,'features.filter(H.inactive)',`features.filter(id=>H.inactive(id,${current}.subclass))`);
  }
  // Preserve the archived set and validate both changed files together.
  // Never fall back to an unreviewed mixture of game script revisions.
  const sources='campaign/character-build/classes/sources.cjs';
  const frozen=read('campaign/character-build/classes/reader10.sha256');
  for(const file of [game,policy])assert(frozen.includes(hash(read(file))+'  '+file));
  const anchor="for(const file of ['campaign/game-runtime.cjs'";
  change(sources,anchor,`// N44 alternate growth and menu policy, paired under the same core rules.
const fivePins=[
  ['${game}','${hash(edits.get(game))}'],
  ['${policy}','${hash(edits.get(policy))}']
];
if(fivePins.every(([file,pin])=>digest(file)===pin))
  for(const [file,pin] of fivePins)support.set(file,pin);
${anchor}`);
  let patch='';const hashes={};
  for(const [file,src] of edits){
    const base=path.join(root,file),dest=path.join(dir,'stage',file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,src);
    const out=spawnSync('diff',['-u','--label','a/'+file,'--label','b/'+file,base,dest],{encoding:'utf8'});
    assert.equal(out.status,1,file);patch+=out.stdout;
    hashes[file]={before:hash(read(file)),after:hash(src)};
  }
  fs.writeFileSync(path.join(dir,'integration.patch'),patch);
  fs.writeFileSync(path.join(dir,'paths.json'),JSON.stringify(hashes,null,2)+'\n');
}
if(require.main===module)build();
