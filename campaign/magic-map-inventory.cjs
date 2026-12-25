'use strict';
// Offline capability join. No spell catalog generation, game or saved state.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const map=require('./magic-map.cjs'),session=require('./magic-session.cjs');
const recipes=require('./magic-spells.cjs'),readers=require('./magic-spells-readers.cjs');
const draw=require('../game/magic-draw.js');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const previous='evidence/production/animation-engine/v1/chat3-inventory.ndjson';
const sessionFile='campaign/magic-session.cjs';
function inventory(){
  const origins=readers.inventory(),art=recipes.index();
  const pinned=read(previous).trim().split('\n').map(JSON.parse);
  const abilities=pinned.filter(r=>r.category==='ability');
  const live=new Set(origins.filter(r=>r.status==='playable').map(r=>r.id));
  const old=new Set(pinned.filter(r=>r.category==='spell'&&r.status==='playable').map(r=>r.id));
  const rows=[],seen=new Set(),totals={};
  function add(group,source,id,mode,binding,decision,reason){
    const k=JSON.stringify([group,source,id,mode]);
    assert(!seen.has(k),k);seen.add(k);
    assert(['held','silent','mapped','compact'].includes(decision)&&reason);
    if(binding)assert(draw.kinds.includes(binding.kind)&&draw.materials.includes(binding.material),k);
    if(['mapped','compact'].includes(decision))assert(binding,k);
    const count=totals[group]??={mapped:0,compact:0,silent:0,held:0};
    count[decision]++;
    rows.push({group,source,id,mode,kind:binding?.kind??null,material:binding?.material??null,decision,reason});
  }
  // An art entry is never an event. Keep this layer distinct from field,
  // encounter and status routes for the same spell.
  for(const r of art){
    for(const [mode,b] of [['default',r.binding],...Object.entries(r.variants)]){
      const silent=!b&&!['mode','element'].includes(r.reason);
      add('art','campaign/magic-spells.cjs',r.id,mode,b,
        silent?'silent':!b||!live.has(r.id)?'held':'compact',
        silent?'No public manifestation':!b?'Needs disclosed selection':!live.has(r.id)?
          'No ordinary reader':'Recipe alone carries no location');
    }
  }
  for(const r of origins){
    const b=session.binding(r.action==='eat-berry'?r.action:r.id,r.choice);
    const addSpell=(...args)=>add('reader',r.source,r.id,r.mode,b,...args);
    if(r.id==='chromatic-orb'&&r.mode==='room/measured'&&r.status==='playable'){
      addSpell('silent','No element selected. See measured-element rows for resolved choices');
      const source=read(r.source).match(/const elements=\[([^\]]+)\]\.filter\(casting.element\)/)[1];
      const supported=read('game/creator-casting43.js').match(/const element=value=>\[([^\]]+)\]\.includes\(value\)/)[1];
      const elements=text=>[...text.matchAll(/'([a-z]+)'/g)].map(m=>m[1]);
      const choices=elements(source).filter(e=>elements(supported).includes(e));
      assert(choices.length);
      for(const element of choices){
        add('measured-element',r.source,r.id,'room/'+element,session.binding(r.id,{element}),
          'compact','Resolved element, encounter has no furnished result frame');
      }
    }
    else if(r.status!=='playable')addSpell('held',r.status==='fixture'?'Fixture only':'No ordinary offer');
    else if(!b||r.event==='private'||r.event==='end')addSpell('silent','No independent public event');
    else if(!r.mode.startsWith('field/'))addSpell('compact','Encounter has no furnished result frame');
    else if(r.id==='mage-hand'||!map.supportsActor(b.kind))addSpell('compact','No measured object or surface authority');
    else addSpell('mapped','Confirmed owner role or witnessed personal recipient only');
  }
  // Keep prior approved ability origins rather than rerunning the old
  // generator pinned to 69 spells. Bind current host features separately.
  for(const r of abilities){
    const b=r.kind?{kind:r.kind,material:r.material}:null;
    const addPower=(...args)=>add('ability-reference',r.source,r.id,r.mode,b,...args);
    if(r.status!=='playable')addPower('held','Reviewed fixture or unavailable ability');
    else if(!b||r.delegatedTo)addPower('silent',r.delegatedTo?'Handled by spell reader':'No independent public cue');
    else if(r.source==='campaign/session-powers43.cjs'&&map.supportsActor(b.kind))
      addPower('mapped','Confirmed owner or personally witnessed party result only');
    else addPower('compact','No automatic field geometry for this route');
  }
  const src=read(sessionFile);
  const features=src.match(/for\(const row of \[([\s\S]+?)\]\)/)[1];
  for(const [,line] of features.matchAll(/'([^']+)'/g)){
    const [kind,material,...ids]=line.split(' ');
    for(const id of ids){
      const b=session.binding(id);assert.deepEqual(b,{kind,material});
      const field=['lay-on-hands','preserve-life','eat-berry','blessing-of-the-trickster',
        'bardic-inspiration','dark-ones-blessing','dread-hand'].includes(id);
      add('feature',sessionFile,id,'binding',b,field?'mapped':'compact',
        field?'Owner status or approved party recipient only':'No field recipient in this feature route');
    }
  }
  for(const id of ['missile','missile-shield','sustain-witch-bolt'])
    add('feature',sessionFile,id,'alias',session.binding(id),'compact','Encounter alias without furnished projection');
  const flags=src.match(/Object.entries\(\{guard:([\s\S]+?)\}\)\)if\(unit/)[1];
  for(const [,flag,id] of ('guard:'+flags).matchAll(/(\w+):'([a-z-]+)'/g)){
    const b=session.binding(id),shown=['aura','ward','glyph'].includes(b?.kind);
    add('status',sessionFile,id,'unit/'+flag,b,shown?'compact':'silent',
      shown?'Tactical status without furnished projection':'Filtered by hold');
  }
  for(const [,id] of src.matchAll(/\bhold\('([a-z-]+)'\)/g)){
    const b=session.binding(id),shown=['aura','ward','glyph'].includes(b?.kind);
    add('status',sessionFile,id,'hold',b,!shown?'silent':id==='haste'?'compact':'mapped',
      !shown?'Filtered by hold':id==='haste'?'Board Poker only':'Current owner status');
  }
  for(const mode of ['buffs','concentrations','blessings','unit.buffs']){
    for(const b of art.filter(r=>live.has(r.id)&&['aura','ward','glyph'].includes(r.binding?.kind))){
      const board=mode==='unit.buffs';
      add('status-policy',sessionFile,b.id,mode,b.binding,board?'compact':'mapped',
        board?'Tactical frame only':'Conditional on actual public hold, not proof this grant exists');
    }
  }
  for(const kind of draw.kinds){
    const actor=map.supportsActor(kind);
    add('renderer','game/magic-draw.js',kind,'owner',{kind,material:'force'},actor?'mapped':'compact',
      actor?'Owner cast only':'Requires explicit result geometry');
  }
  assert.equal(art.length,479);
  assert(origins.every(x=>art.some(r=>r.id===x.id)));
  const inputs=[previous,sessionFile,'campaign/magic-spells.cjs','campaign/magic-spells-readers.cjs',
    'game/spell-data.js','game/creator-casting43.js','campaign/session-room-attacks.cjs','game/magic-draw.js','game/room-travel.js','campaign/magic-map.cjs',
    'campaign/magic-map-personal.cjs','campaign/magic-map-inventory.cjs'];
  const pins=Object.fromEntries(inputs.map(p=>[p,createHash('sha256').update(read(p)).digest('hex')]));
  return {rows,summary:{totals,spells:art.length,readerIds:live.size,additional:[...live].filter(x=>!old.has(x)),
    retired:[...old].filter(x=>!live.has(x)),pins}};
}
module.exports={inventory};
