'use strict';
// Offline only. Never load a session, roll, or infer a recipient from a feature.
// Source records describe acquisition. Only the separate action list can supply
// a candidate, and only after a witnessed, committed result.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {strict:assert}=require('node:assert');
const paths={
  catalog:'evidence/production/mystic/v1/catalog.ndjson',
  mystic:'evidence/production/mystic/v1/review.csv',
  classes:'evidence/production/death-house/class-coverage43.json',
  grants:'campaign/dm-spell-grants.json', board:'game/creator-combat43.js',
  room:'campaign/dm-house-battle43.cjs', field:'campaign/session-powers43.cjs',
  signals:'campaign/session-signals43.cjs', senses:'campaign/session-senses43.cjs',
  choices:'game/house-choices43.js', origins:'game/creator-origins.js',
  level:'game/creator-growth43.js', deck:'game/tarocchi-deck44.js',
  cards:'game/tarocchi-combat44.js', pack:'campaign/session-cards44.cjs',
  poker:'game/poker44.js', expansion:'game/expanded-classes44.js',
  pugilist:'game/pugilist44.js', spells:'game/spell-data.js',
  tactics:'game/tactics.js', casting:'game/creator-casting43.js',
  projection:'campaign/dm-house-board43.cjs', subjects:'campaign/dm-house-subjects43.cjs'
};
const text=k=>fs.readFileSync(path.join(__dirname,'..',paths[k]),'utf8');
const inputs=()=>Object.fromEntries(Object.entries(paths).map(([k,p])=>
  [p,crypto.createHash('sha256').update(text(k)).digest('hex')]));
function catalog(){
  const rows=text('catalog').trim().split('\n').map(JSON.parse);
  assert.equal(rows.length,253);
  return rows;
}
function captured(src,re){
  const m=src.match(re);
  assert(m,'Missing reviewed source list '+re);
  return m[1];
}
const ids=s=>[...s.matchAll(/'([a-z0-9-]+)'/g)].map(x=>x[1]);
const spellIds=src=>new Set([
  ...[...src.matchAll(/\bid:\s*'([a-z0-9-]+)'/g)].map(m=>m[1]),
  ...[...src.matchAll(/\['([a-z0-9-]+)',\d,'(?:ally|enemy|instant|cell)'/g)].map(m=>m[1]),
  ...ids(captured(src,/const PlayableSpells43=([\s\S]+?);/))
]);
function checked(rows){
  const seen=new Set();
  for(const {source,revision,origin,id,mode} of rows){
    const key=JSON.stringify([source,revision,origin,id,mode]);
    assert(!seen.has(key),'Duplicate origin '+key);
    seen.add(key);
  }
  return rows;
}
function reconcile(sources,rows,available){
  // These are menu IDs in the action readers, read independently of the
  // classifications below. Newly offered routes must enter the review.
  const board=new Set(rows.filter(x=>x.source===paths.board).map(x=>x.id));
  const actions=captured(sources.board,/function actions\(b,a,add,spent,bonus\)\{([\s\S]+?)function range/);
  const expected=[...actions.matchAll(/\badd\('([a-z-]+)'/g)].flatMap(([,k])=>
    k.endsWith('-')?[k+'1',k+'2']:[k]);
  const named=src=>[...src.matchAll(/'([a-z-]+)':/g)].map(x=>x[1]);
  expected.push(...named(captured(sources.board,/const maneuvers=\{([^}]+)\}/)),
    ...named(captured(sources.board,/const techniques=\{([^}]+)\}/)).flatMap(k=>[k,k+'-3']),
    ...ids(captured(sources.board,/const attackChoice=k=>\[([^\]]+)\]/)),
    ...ids(captured(sources.board,/const clericChoice=k=>\[([^\]]+)\]/)));
  for(const id of expected)assert(board.has(id),'Unclassified tactical option '+id);
  const field=new Set(rows.filter(x=>x.source===paths.field).map(x=>x.id));
  for(const [,id] of sources.field.matchAll(/case '([a-z0-9-]+)':/g))
    assert(field.has(id)||available.has(id),'Unclassified personal action '+id);
  const hands=rows.filter(x=>x.source===paths.board&&x.amount);
  assert.equal(hands.length,15);
  assert.equal(new Set(hands.map(x=>x.id)).size,15);
  const breath=rows.filter(x=>x.id==='breath-weapon');
  assert.equal(breath.length,10);
  assert.equal(breath.filter(x=>x.shape==='line'&&x.kind==='beam').length,5);
  assert.equal(breath.filter(x=>x.shape==='cone'&&x.kind==='spray').length,5);
  assert.equal(rows.filter(x=>x.origin==='card'&&x.mode==='modifier'&&x.source===paths.cards).length,6);
}
function inventory(spells=require('./magic-spells.cjs')){
  const rows=[],revision='2014.creator2.44';
  const sources=Object.fromEntries(Object.keys(paths).filter(k=>!['catalog','classes','grants','mystic'].includes(k))
    .map(k=>[k,text(k)]));
  const available=spellIds(sources.spells);
  assert.equal(available.size,69,'Reconcile House spell policy');
  const add=(s,id,mode,status,disposition,reason,extra={})=>{
    rows.push({id,mode,status,disposition,reason,source:paths[s],revision,
      kind:null,material:null,origin:'class',phase:null,...extra});
  };
  const visual=(s,id,mode,kind,material,reason,extra={})=>
    add(s,id,mode,'playable','shared',reason,{kind,material,phase:'cast',...extra});
  const quiet=(s,id,mode,why,extra={})=>add(s,id,mode,'playable','imperceptible',why,extra);
  const mundane=(s,list,mode,why,extra={})=>{
    for(const id of list.split(' '))add(s,id,mode,'playable','outside',why,extra);
  };
  // A spell-only feature inherits the exact spell binding, including silence.
  // A row with delegatedTo must never produce a second feature cue.
  function delegate(s,id,mode,spell,extra={}){
    const variant=['prestidigitation','druidcraft','thaumaturgy'].includes(spell)?'flame':undefined;
    const recipe=variant?spells.select(spell,{mode:variant}):spells.lookup(spell);
    const status=available.has(spell)?'playable':'held';
    const silent=!recipe&&status==='playable';
    add(s,id,mode,status,status==='held'?'unresolved':silent?'imperceptible':'shared',
      status==='held'?'Unavailable in character selection.':
      'Only the delegated spell can emit a cue after resolution.',
      {origin:'class',delegatedTo:spell,phase:recipe?'cast':null,...recipe,...extra});
  }
  const known=catalog();
  assert(sources.board.includes("const hands=n=>n===1?'lay-on-hands'"));
  assert(sources.field.includes("offer('lay-on-hands',t,"));
  // The reader supports Paladins through level three, five points per level.
  for(let amount=1;amount<=15;amount++){
    const reason='One paid heal for the chosen amount and actual recipient.';
    visual('field','lay-on-hands','amount-'+amount,'heal','radiant',reason,{amount,phase:'hit'});
    visual('board',amount===1?'lay-on-hands':'lay-on-hands-'+amount,'ally','heal','radiant',reason,
      {amount,phase:'hit'});
  }
  for(const s of ['field','board']){
    visual(s,'preserve-life','heal','heal','radiant','Only recipients in the resolved healing list.',{phase:'hit'});
    visual(s,'bardic-inspiration','grant','aura','psychic','Only the disclosed inspiration status. No words or rolls.',{phase:'hold'});
    visual(s,'dark-ones-blessing','defeat','ward','shadow','Only the disclosed recipient status, never the source of defeat.',{phase:'hold'});
    quiet(s,'tides-of-chaos','advantage','Roll modifiers and reservations have no visible path.');
  }
  visual('board','radiance-of-the-dawn','instant','burst','radiant','One witnessed burst, including a public saved result.');
  visual('board','sacred-weapon','activate','aura','radiant','Show only the disclosed glowing weapon.',{phase:'hold'});
  visual('board','divine-smite','confirmed-hit','burst','radiant','Only on the paid hit, separate from the physical strike.',
    {phase:'hit',disposition:'composite'});
  visual('board','warding-flare','reaction','burst','radiant','Current tactical target fails flare eligibility.',{status:'fixture'});
  for(const id of ['fey-charm','fey-frighten'])
    visual('board',id,'cube','glyph','psychic','Fixture target only. No eligible current opponent.',
      {status:'fixture',disposition:'variant'});
  for(const type of ['lightning','thunder'])
    visual('board','wrath-of-the-storm',type,'burst',type,
      'One final type after the reaction and optional maximization. Respect silence.',
      {phase:'hit',disposition:'variant'});
  for(const id of ['wrath-type','destructive-wrath'])
    quiet('board',id,'pending','Changes the same Wrath resolution. No separate cast.');
  for(const id of ['guided-strike','vow-of-enmity'])
    visual('board',id,'bonus','glyph','radiant','Channel Divinity only. No inferred strike outcome.');
  quiet('board','inspiration','bonus','Spending inspiration conveys no additional witnessed geometry.');
  for(const [id,material] of [['water-whip','water'],['fist-of-unbroken-air','air']]){
    for(const ki of [2,3])visual('board',id+(ki===3?'-3':''),'enemy','wave',
      material,'Resolved discipline only. Ki count changes damage, never displacement.',{ki,phase:'hit'});
  }
  for(const s of ['room','pugilist'])
    visual(s,'pug-dread','activate','aura','shadow','Manifest only. No repeated effect on later unarmed attacks.',{phase:'hold'});
  visual('field','blessing-of-the-trickster','grant','ward','shadow','Only a visible personal status.',{phase:'hold'});
  quiet('senses','divine-sense','feature','No public indication of a detected subject.');
  quiet('signals','awakened-mind','signal','Private recipient and content.');
  for(const id of ['create-slot-1','create-slot-2','convert-slot-1','convert-slot-2'])
    visual('board',id,'resource','glyph','force','Witnessed conversion only. No other balance information.');
  for(const id of ['tides-hold','tides-attack','tides-save'])
    quiet('board',id,'resource','A resource or intention changes without a separate public result.');
  for(const id of ['hold-inspiration','use-inspiration','hold-tides','next-blackjack','class-boost'])
    quiet('field',id,'reservation','Private check or reservation.');
  for(const id of ['end-concentration','end-focus'])
    quiet(id==='end-focus'?'tactics':'field',id,'release','Remove the existing spell instance. No new cast.',{phase:'end'});
  for(const [id,spell] of [['armor-of-shadows','mage-armor'],['fiendish-vigor','false-life']]){
    delegate('field',id,'invocation',spell);
    delegate('casting',id,'invocation',spell);
  }
  delegate('senses','eldritch-sight','invocation','detect-magic');
  for(const spell of ids(captured(sources.pugilist,/out\.bonusCantrips\.push\(([^)]+)\)/)))
    delegate('pugilist','black-magic',spell,spell);
  // Do not infer an extra power from a passive modifier to an ordinary cast.
  for(const id of ['disciple-of-life','agonizing-blast','eldritch-spear','sculpt-spells'])
    quiet(id==='disciple-of-life'?'field':id==='eldritch-spear'?'tactics':'casting',id,'modify',
      'Modifies a spell without a second manifestation.');

  // Physical actions and controls are negative controls for the same readers.
  mundane('field','second-wind ring-persona send-berry','personal','Physical action, persona or transfer.');
  mundane('signals','thieves-cant druidic','signal','Shared language.');
  mundane('room','wind surge strike unarmed first-aid dodge break withdraw end master-help master-help-action',
    'combat','No independent magical result.');
  mundane('board','rage end-rage reckless-attack eagle-dash martial-arts war-priest cunning-dash cunning-disengage '+
    'flurry-of-blows flurry-topple flurry-disrupt patient-defense step-of-the-wind step-disengage '+
    'precision-attack lunging-attack trip-attack goading-attack distracting-strike',
    'combat','Attack, movement or defense only.');
  mundane('tactics','strike plain-strike wind surge protection dash dodge disengage stabilize withdraw pick-up end',
    'combat','Ordinary tactical result.');
  mundane('pugilist','pug-three pug-retry pug-keep-ones pug-reroll-ones','follow-up','Hand already manifested.');
  mundane('tactics','relentless-endurance','reaction','Survival trait.',{origin:'race'});
  quiet('tactics','transfer-mark','move','No second eligible opponent or public mark disclosure.',{status:'fixture'});
  delegate('tactics','sustain-witch-bolt','pulse','witch-bolt',{phase:'hit'});
  mundane('tactics','quick-dash','follow-up','Movement under an existing effect.');

  // Every ancestry maps to one reviewed mode. Shape is resolved by the
  // creator and never inferred from the damage type (fire can be either).
  const ancestry=known.find(x=>x.kind==='race'&&x.id==='Dragonborn').choices[0].options;
  const lineageList=captured(sources.origins,/line=\[([^\]]+)\]\.includes\(lineage\)/);
  const lines=[...lineageList.matchAll(/'([A-Z][a-z]+)'/g)].map(m=>m[1]);
  for(const [name,label] of Object.entries(ancestry)){
    const damage=label.split(' · ')[1],line=lines.includes(name);
    assert(sources.origins.includes(name+":'"+damage+"'"));
    visual('board','breath-weapon',name.toLowerCase(),line?'beam':'spray',damage==='cold'?'ice':damage,
      'Reviewed elemental breath shape. Only approved targets and no assumed damage.',
      {origin:'race',disposition:'variant',shape:line?'line':'cone'});
  }
  for(const row of known.filter(x=>x.kind==='race'&&x.route!=='held')){
    for(const g of row.grants.filter(g=>g.type==='spell')){
      const choices=g.id?[g.id]:Object.keys(row.choices.find(c=>c.id===g.pick).options);
      for(const spell of choices){
        const extra={origin:'race'};
        if(row.id==='Drow'||spell==='darkness')Object.assign(extra,
          {status:'held',disposition:'unresolved',kind:null,material:null,phase:null,reason:'No current innate cast path.'});
        delegate('origins',row.id,spell,spell,extra);
      }
    }
  }
  visual('room','potion','drink','heal','radiant','Consume the held item and resolve healing.',{origin:'item',phase:'hit'});
  visual('field','eat-berry','eat','heal','nature','Spend one berry. Giving one to a companion is not healing.',
    {origin:'item',phase:'hit'});
  visual('tactics','potion','drink','heal','radiant','House board enters with zero potions.',
    {origin:'item',phase:'hit',status:'fixture'});
  delegate('tactics','magic-missile','opponent','magic-missile',
    {origin:'creature',status:'fixture',reason:'Requires a separately approved casting opponent.'});
  // Do not project templates, story keys, identities or concealed attacks.
  quiet('room','opponent','secondary','No distinct witnessed casting event in the local physical attack reducer.',
    {origin:'creature'});
  mundane('tactics','slam bite','combat','Ordinary creature attack.',{origin:'creature'});
  delegate('room','armor-of-agathys','retaliation','armor-of-agathys',
    {kind:'burst',material:'ice',phase:'hit',disposition:'composite'});

  const cardMap=[['pack','utility','field'],['pack','combat','room'],['cards','portable','board']];
  for(const [s,k,reader] of cardMap){
    const set=ids(captured(sources[s],new RegExp('const '+k+'=new Set\\(\\[([^\\]]+)\\]')));
    for(const spell of set)delegate(s,'kitty',reader+'-'+spell,spell,{origin:'card',
      ...(['fireball','fly'].includes(spell)?
        {status:'fixture',reason:'Third-rank card requires advancement past the current House limit.'}:{})});
  }
  for(const hand of [...sources.deck.matchAll(/case '([a-z-]+)':/g)].map(m=>m[1])
    .filter(id=>['two-pair','three-of-a-kind','straight','flush','full-house','four-of-a-kind','straight-flush'].includes(id))){
    if(hand==='flush'){
      visual('poker',hand,'haste','aura','air','Only the approved extra effect on a resolved spell.',
        {origin:'card',phase:'hold',disposition:'composite'});
      quiet('poker',hand,'slow','No additional witnessed appearance is established.',{origin:'card'});
    }else quiet('cards',hand,'modifier','Only resolved spell outcomes can produce cues.',{origin:'card'});
  }
  for(const hand of ids(captured(sources.room,/const hands=\{([^}]+)\}/)))
    quiet('room',hand,'modifier','Use only the actual spell recipients.',{origin:'card'});
  for(const id of ['cards-store','cards-pass','cards-select','cards-cancel'])
    quiet('pack',id,'control','Payment, storage or navigation only.',{origin:'card'});
  for(const id of ['card-clear','card-release','card-pass','card-store'])
    quiet('cards',id,'control','Card control only. A release still requires a separate cast.',{origin:'card'});
  for(const spell of ids(captured(sources.room,/const localSpells=\[([^\]]+)\]/)))
    delegate('room',spell,'attack',spell);
  delegate('room','missile','attack','magic-missile');
  delegate('room','shield','reaction','shield');
  for(const id of ['arcane-recovery','natural-recovery'])
    add('choices',id,'rest','held','unresolved','No approved rest interval.');
  reconcile(sources,rows,available);
  return checked(rows);
}
// Count source definitions, feature grants and unadmitted preview options
// independently. These rows can never enter the active reader allowlist.
function previews(){
  const records=catalog(),out=[];
  const result=(k,origin,id,mode,revision,status,reason,extra={})=>
    out.push({source:paths[k],origin,id,mode,revision,status,reason,
      disposition:status==='held'?'unresolved':'outside',kind:null,material:null,phase:null,...extra});
  const active=new Set();
  for(const x of records){
    const preview=x.route!=='held';
    result('catalog',x.kind,x.id,'source',x.revision,preview?'fixture':'held',
      preview?'Character reconstruction only. No stand-alone cast.':'Disabled or lacking an approved acquisition path.',
      {route:x.route,spellRefs:x.refs.length});
    for(const g of x.grants){
      if(g.id&&x.kind==='class'&&x.id.startsWith('mystic'))
        result('catalog','mystic-grant',x.id,g.id,x.revision,'held','No live Mystic class reader.');
      for(const id of g.inactive||[])active.add(id);
      if(x.kind==='race'&&g.type==='trait')
        result('catalog','trait',x.id,g.id,x.revision,'fixture','Acquisition data. Only the matching action can be shown.');
      for(const id of g.features||[])
        result('catalog','feature',x.id,g.level+'-'+id,x.revision,'fixture',
          'Example class grant. Check the current reader separately.');
    }
  }
  const disabled=captured(text('choices'),/const inactive=new Set\(\(([\s\S]+?)\)\.split/);
  const disabledIds=[...disabled.matchAll(/'([^']+)'/g)].map(m=>m[1]).join('').trim().split(/\s+/);
  assert.deepEqual(new Set(disabledIds),active,'Check the live exclusion list against the creator preview');
  for(const id of disabledIds)
    result('choices','class',id,'inactive','2014.creator2.44','held','Explicitly inactive in the House reader.');
  const index=JSON.parse(text('classes'));
  assert.deepEqual(index.effects.filter(x=>x.action).map(x=>x.id).sort(),index.actions.slice().sort());
  for(const row of index.effects)
    result('classes','class',row.id,row.action?'action':'passive',index.revision,
      row.status==='missing'?'held':'fixture','Historical level-one coverage only.',{review:row.status});
  const grants=JSON.parse(text('grants'));
  for(const g of grants.groups.filter(x=>x.kind==='item'))
    result('grants','item',g.id,'source',String(grants.revision),'held',
      'No actual item use authorized by this reference. A confirmed delegated cast uses the spell binding.',
      {spellRefs:g.routes.reduce((n,r)=>n+(r.spells?.length||0),0)});
  const mystic=records.find(x=>x.id==='mystic'),powers=mystic.data.psiPowers;
  // All fields in this particular reviewed CSV are quoted, including empty
  // fields. Compare against the independent IDs in the typed preview catalog.
  const expected=new Set([...powers.talents.map(t=>t.id),...powers.disciplines.flatMap(d=>
    [d.id+'/focus',...d.modes.map(m=>d.id+'/'+m.id)]),...records.filter(x=>x.parent==='mystic').map(x=>x.id)]);
  for(const line of text('mystic').trim().split(/\r?\n/).slice(1)){
    const cols=[...line.matchAll(/(?:^|,)"((?:[^"]|"")*)"(?=,|$)/g)].map(m=>m[1]);
    assert.equal(cols.length,16);
    const id=cols[15],review=cols[11],mode=cols[2].toLowerCase();
    assert(expected.delete(id),'Unexpected Mystic option '+id);
    result('mystic','mystic',id,mode,mystic.revision,'held',
      review==='Above cap'?'Outside the level cap.':review==='Held'?'Unresolved power requirements.':
        'No authorized live timing, recipient and effect integration.',{review});
  }
  assert.equal(expected.size,0);
  return checked(out);
}
module.exports=Object.freeze({inventory,previews,inputs});
