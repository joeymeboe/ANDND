'use strict';
// Offline inventory only. Never load a House instance, private layout or save.
// A playable row identifies an ordinary choice AND resolver in the paired
// level 1–3 reader. It grants no action, visibility, scene, slot or target.
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const check=(ok,id)=>{if(!ok)throw Error('Review spell reader '+id)};
const words=s=>s.trim().split(/\s+/);
const filename=file=>path.join(__dirname,'..',file);
const read=file=>fs.readFileSync(filename(file),'utf8');
const game=id=>'game/'+id+'.js';
const host=id=>'campaign/'+id+'.cjs';
const board=host('dm-house-board43'),room=host('dm-house-battle43'),powers=host('session-powers43');
const senses=host('session-senses43'),signals=host('session-signals43'),cards=host('session-cards44');
const tactics=game('tactics'),casting=game('creator-casting43');
const release=game('house-choices43'),paired=host('spell-house');
const quoted=(src,exp)=>{
  const group=src.match(exp)?.[1];
  check(group,'missing table '+exp);
  const ids=[...group.matchAll(/'([a-z0-9-]+)'/g)].map(m=>m[1]);
  check(ids.length&&ids.length===new Set(ids).size,'duplicate or empty table '+exp);
  return ids;
};
function inputs(){
  // Pure, checked-in classic scripts. No engine, I/O or runtime injected.
  const src=['spell-data','pugilist44','expanded-classes44','creator-classes']
    .map(id=>read(game(id))).join('\n;');
  const data=vm.runInNewContext(src+`
    ;({book:[...SpellData,...SpellData43],ids:PlayableSpells43,rituals:PlayableRituals43,
       initial:CreatorClasses,deck:ExpandedClasses44.spells})`,{}, {timeout:1000});
  const {cantrips,spells,domains,patrons,ritualSpells}=data.initial;
  const growth=read(game('creator-spells43')).match(/const first=\{([\s\S]+?)const label=/)?.[1];
  check(growth,'growth lists');
  // Restrict extraction to the spell table declarations. Skip subclass keys.
  const extra=[...growth.matchAll(/'([a-z0-9 -]+)'(?!:)/g)].flatMap(m=>words(m[1]));
  const editor=new Set([...Object.values(cantrips),...Object.values(spells),...Object.values(domains),
    ...Object.values(patrons),ritualSpells,...data.deck,extra].flat());
  const policy=read(release),practice=read(game('spell-practice'));
  // Keep feat-dependent entries distinct from the prepared spell catalog.
  // Do not count a definition or a feat grant as a verified player command.
  const wood=practice.includes('[...SpellData,...SpellData43,...wood(profile)]');
  const innate=wood?Array.from((practice.match(/const woodSpells=\[([\s\S]+?)\]\.map/)?.[1]??'')
    .matchAll(/\['([a-z-]+)','/g),m=>m[1]):[];
  if(wood)check(practice.includes("p.features?.includes('feat-xge-wood-elf-magic')")&&
    practice.includes('woodSpells.filter(s=>p.innate?.includes(s.id))')&&
    innate.join(' ')==='gust infestation primal-savagery frostbite','feat filters');
  check(policy.includes('new Set(PlayableSpells43)')&&policy.includes('new Set(PlayableRituals43)')&&
    (wood||practice.includes('[...SpellData,...SpellData43]')),'new character filters');
  check(data.ids.every(id=>editor.has(id))&&data.book.length===new Set(data.book.map(x=>x.id)).size,
    'creator access');
  return {...data,editor,innate};
}
function inventory(){
  const {book,ids,rituals,editor,innate}=inputs();
  const measured=host('spell-build/admission');
  const single=quoted(read(measured),/const single=new Set\(\[([^\]]+)\]/);
  const rows=[],keys=new Set();
  function add(id,source,mode,reason,opts={}){
    const row={id,source,mode,status:'playable',reason,choice:{},event:'cast',...opts};
    const key=[id,source,mode].join('|');
    check(!keys.has(key)&&(source===measured?single.includes(id):editor.has(id)||source===game('spell-practice')&&innate.includes(id)),key);
    keys.add(key);rows.push(row);
  }
  // The release filters prepared, cantrip and level choices. A known but
  // filtered editor entry is neither a menu nor proof of an effect.
  for(const id of editor)if(!ids.includes(id))add(id,release,'editor/filtered',
    'Editor or automatic grant only. No ordinary paired spell command.',{status:'held',event:'none'});

  for(const id of innate)add(id,game('spell-practice'),'feat/wood-elf-magic',
    'Restricted feat choice. Requires separate command and resolution evidence.',{status:'held',event:'none'});
  const tactical=read(tactics),advanced=read(casting),project=read(board);
  check(tactical.includes('SpellPractice.catalog(a.profile)')&&project.includes('t.preview(b,intent.aim)')&&
    tactical.includes('while(p.affected.length<count)p.affected.push(list.at(-1))'),'board dispatch');
  // Independently reviewed resolver families. Any new tactical row needs a
  // real payment/commit path before it can enter this set.
  const reviewed=words(`jims-magic-missile fire-bolt light ray-of-frost magic-missile shield feather-fall invisibility
    misty-step scorching-ray bless shield-of-faith expeditious-retreat spare-the-dying cure-wounds
    healing-word acid-splash blade-ward chill-touch eldritch-blast poison-spray produce-flame
    frostbite gust primal-savagery sword-burst word-of-radiance toll-the-dead
    sacred-flame shillelagh shocking-grasp thorn-whip true-strike vicious-mockery divine-favor thunderous-smite hail-of-thorns searing-smite ensnaring-strike
    dissonant-whispers armor-of-agathys bane faerie-fire false-life longstrider sanctuary mage-armor
    heroism guiding-bolt chromatic-orb frost-fingers tashas-caustic-brew silvery-barbs compelled-duel zephyr-strike grease entangle absorb-elements hellish-rebuke hex hunters-mark inflict-wounds ray-of-sickness
    green-flame-blade mind-sliver booming-blade thunderclap infestation lightning-lure chaos-bolt ice-knife aganazzars-scorcher snillocs-snowball-swarm
    arms-of-hadar burning-hands thunderwave witch-bolt barkskin blur melfs-acid-arrow shatter`);
  check(reviewed.every(id=>book.some(r=>r.id===id)),'missing board definition');
  for(const {id,level,mode,action} of book){
    const opts={op:'board',action:id};
    if(level>2||id==='mage-hand'){
      add(id,board,'board/unavailable',level>2?'Rank 3 is above the current House slot cap.':
        'No loose object target on this board. The separate field action requires a reviewed subject.',
        {...opts,status:'held',event:'none'});
      continue;
    }
    check(reviewed.includes(id)&&(tactical.includes(id)||advanced.includes(id)),id);
    const cast=(m,reason,choice={},more={})=>add(id,board,'board/'+m,reason,{...opts,choice,...more});
    const direct='Single confirmed tactical intent. Check current rank, target eligibility and the committed result.';
    if(id==='jims-magic-missile'){
      cast('royalty','Wizard, one visible target, one gold and three attacks. Kept one cancels all.',{},{slot:1,count:3});
    }else if(id==='grease'||id==='entangle'){
      cast('ground',id==='grease'?'Ground square. Dexterity on cast, entry and turn end.':'Ground square. Initial Strength saves and action to escape.');
    }else if(id==='chromatic-orb'){
      for(const element of quoted(project,/for\(const element of \[([^\]]+)\]/))
        cast('element-'+element,'Owned diamond, explicit element and eligible target. Respect immunity and silence.',{element});
    }else if(id==='hex'){
      for(const ability of quoted(project,/for\(const ability of \[([^\]]+)\]/))
        cast('mark-'+ability,'Explicit ability choice and confirmed hostile mark.');
    }else if(id==='chaos-bolt'){
      for(const chaosOrder of ['low','high'])cast('single-'+chaosOrder,'Sorcerer, lone sentinel, declared damage order and no hops.',{chaosOrder});
    }else if(id==='green-flame-blade'){
      cast('strike','One priced melee attack without a leap.');
      cast('leap','Two explicit, distinct recipients. Only the primary is attacked. The jump requires a hit.',{},{count:2});
    }else if(id==='mind-sliver'){
      cast('save','Failed INT save arms one d4 penalty before damage. Psychic immunity prevents only damage.');
    }else if(id==='booming-blade'){
      cast('melee','Priced melee weapon. On hit the first voluntary step before the next caster turn can discharge thunder.');
    }else if(id==='thunderclap'){
      cast('near','Every other creature in 5 ft. Shared thunder roll, individual CON saves, including allies.');
    }else if(id==='infestation'){
      cast('scatter','A failed CON save permits one random cardinal step even if poison damage is prevented.');
    }else if(id==='lightning-lure'){
      for(const pull of [0,5,10])cast('pull-'+pull,'Measured straight pull. Damage only on a failed save ending within 5 ft.',{pull});
    }else if(id==='thorn-whip'){
      for(const n of [0,5,10])cast('pull-'+n,'Preview checks the requested distance. Never move an actor from the cue.');
    }else if(id==='magic-missile'||id==='scorching-ray'){
      for(let slot=level;slot<=2;slot++){
        const count=3+slot-level;
        cast('slot-'+slot+'-'+(id==='magic-missile'?'darts':'rays')+'-'+count,
          'One nominated recipient. The preview fills remaining lanes. Keep only witnessed resolutions.',
          {},{count,slot});
      }
      cast('split','The wider tactical engine accepts split targets. This House projector nominates one.',
        {},{status:'fixture'});
    }else if(action==='Reaction'){
      cast('reaction',id==='silvery-barbs'?'Visible sentinel slam on its turn. Companion may intervene if defender has no Barbs or Shield. Optional visible recipient.':'Only accept an actual matching pending reaction and a paid confirmation.',
        {},{event:'reaction',action:'react',pending:id});
    }else{
      const target=mode||(['light','expeditious-retreat'].includes(id)?'instant':
        ['invisibility','bless','shield-of-faith'].includes(id)?'ally':id==='misty-step'?'cell':'enemy');
      const choice=id==='produce-flame'?{mode:'throw'}:id==='witch-bolt'?{mode:'initial'}:{};
      const gate=id==='dissonant-whispers'?'A hearing target and supported retreat. No contested movement.':
        ['vicious-mockery','poison-spray','ray-of-sickness'].includes(id)?'Only a nonimmune eligible target.':direct;
      const scoped={'frost-fingers':'Measured sentinel board. Adjacent cardinal aim, 15 ft cone. CON for half.',
        'tashas-caustic-brew':'Measured 30 ft line. DEX negates. Acid at turn start, action to scrape.',
        'compelled-duel':'Only a visible foe inside a measured 30 ft envelope. WIS save, ally interference ends the effect.',
        'zephyr-strike':'Avoid opportunity attacks. Explicit, single-use weapon attack boost.',
        'searing-smite':'Next melee weapon hit adds fire. CON each turn to end or douse with an action.',
        'ensnaring-strike':'Next weapon hit. STR save or restrained with recurring piercing. Action for a STR check.',
        'thunderous-smite':'Self, next melee weapon hit. STR resists push and prone. Release before room combat.',
        'hail-of-thorns':'Self, next ranged weapon hit. Shared 5 ft burst includes allies. Release before room combat.',
        'ice-knife':'One visible enemy. Hit or miss, burst includes everyone within 5 ft.',
        'aganazzars-scorcher':'Aim at an adjacent cardinal square. Affects a 30 ft line.',
        'snillocs-snowball-swarm':'Visible square with a 5 ft radius.',
        gust:'Medium sentinel, level squares, aligned push only.',
        'word-of-radiance':'Single visible enemy within 5 ft, with a material focus.',
        'sword-burst':'Affects all other creatures within 5 ft, including allies.'};
      cast(target,scoped[id]||gate,choice);
    }
    if(['bless','longstrider','heroism','invisibility'].includes(id)){
      const slot=id==='bless'?1:id==='invisibility'?3:2;
      cast('both',slot===3?'The paired option requires an unavailable rank 3 slot.':
        'Requires two present recipients and a qualifying slot.',{},{minSlot:slot,status:slot===3?'held':'playable'});
    }
  }
  const follow=(id,source,mode,action,reason,choice={},status='playable')=>
    add(id,source,'board/'+mode,reason,{op:'board',action,choice,event:'follow',status});
  follow('witch-bolt',tactics,'sustain','sustain-witch-bolt','A confirmed action on a live tether.',{mode:'sustain'});
  follow('expeditious-retreat',tactics,'dash','quick-dash','Movement choice during existing focus. Never replay the cast.');
  for(const id of ['hex','hunters-mark'])follow(id,tactics,'transfer','transfer-mark',
    'Requires a second eligible foe after the first falls. A single-opponent board cannot supply this.',{},'fixture');
  follow('melfs-acid-arrow',casting,'miss','miss','Half initial damage only. No delayed effect on a miss.',{mode:'miss'});
  follow('melfs-acid-arrow',casting,'delayed','end','Only a new, witnessed end-turn resolution.',{mode:'delayed'});
  follow('armor-of-agathys',tactics,'retaliate','melee','Confirmed melee contact with its ice pool remaining.',{mode:'retaliate'});
  follow('sanctuary',casting,'ward','save','Separate observed ward outcome on an eligible attack.');
  add('shield',tactics,'board/missile-shield','Enemy missile requires a witnessed caster and a real interrupt.',
    {event:'reaction',op:'board',action:'react',pending:'missile-shield',status:'fixture'});
  add('magic-missile',tactics,'board/enemy','Enemy template only. No such enrollment assumed in the current House.',
    {event:'cast',op:'board',action:'auto',count:3,status:'fixture'});

  const combat=read(room);
  for(const id of quoted(combat,/const localSpells=\[([^\]]+)\]/))
    add(id,room,'room/target','Known cantrip against one visible opponent. Read the confirmed attack or save.',
      {op:'battle',action:id});
  const direct=host('session-room-attacks');
  for(const id of quoted(read(direct),/const ids=Object.freeze\(\[([^\]]+)\]/))
    add(id,direct,'room/measured','Measured clear lane, one opponent, roll and payment in the room reader.',
      {op:'battle',action:id});
  for(const id of quoted(read(direct),/const classIds=Object.freeze\(\[([^\]]+)\]\)/))
    add(id,direct,'room/measured-class','Learned class cantrip, clear lane and a free hand. Toll the Dead requires a measured Wisdom save.',
      {op:'battle',action:id});
  add('magic-missile',room,'room/missile','Slot 1. The local resolver groups three darts against one recipient.',
    {op:'battle',action:'missile',count:3,slot:1});
  add('magic-missile',room,'room/missile-2','Slot 2. Four darts against one recipient.',
    {op:'battle',action:'missile',count:4,slot:2});
  add('lesser-restoration',host('session-restoration43'),'room/condition',
    'End one actual case of poisoning or paralysis on a living recipient within reach.',
    {op:'battle',action:'lesser-restoration',minSlot:2});
  check(read(room).includes('images.options(s,p,choice)')&&read(room).includes('images.divert(s,p,i,k,rows,strike)'),
    'mirror-image hooks');
  add('mirror-image',host('session-images43'),'room/illusion',
    'Only existing prepared grants in measured room encounters with verified perception. First eligible at the ending.',
    {op:'battle',action:'mirror-image',minSlot:2,status:ids.includes('mirror-image')?'playable':'held'});
  add('silvery-barbs',room,'room/reaction','Visible measured hit on the caster. Self or supported adjacent ally.',
    {op:'battle',action:'silvery-barbs',event:'reaction'});
  add('hellish-rebuke',room,'room/reaction','Measured visible attacker, after damage. Prepared Warlock only.',
    {op:'battle',action:'hellish-rebuke',event:'reaction'});
  add('shield',room,'room/reaction','Accepted defensive response only.',{op:'battle',action:'shield',event:'reaction'});
  add('armor-of-agathys',room,'room/retaliate','Only confirmed cold retaliation while the ice pool remains.',
    {op:'battle',action:'melee',event:'follow',choice:{mode:'retaliate'}});
  add('sanctuary',room,'room/ward','Observed ward save before a targeted attack. No second cue on reaction resume.',
    {op:'battle',action:'save',event:'follow'});

  function field(id,modes,reason,choice={},opts={}){
    for(const mode of words(modes))add(id,powers,'field/'+mode,reason,{op:'ability',action:id,choice,...opts});
  }
  for(const id of words('prestidigitation druidcraft'))
    field(id,'torch candle','Ignite one owned supply only.',{mode:'flame'});
  field('thaumaturgy','blue green violet','Recolor the caster’s own active flame.',{mode:'flame'});
  field('thaumaturgy','end','Restore the existing ordinary flame.',{mode:'flame',phase:'end'},{event:'end'});
  add('control-flames',host('personal-flames11'),'field/extinguish',
    'Extinguish the caster’s visible torch or candle. Save only remaining fuel.',
    {op:'ability',action:'control-flames',choice:{flame:'out'}});
  for(const method of ['slot','ritual'])
    add('comprehend-languages',senses,'field/'+method,'Hear a willing nearby companion speak a literal, unfamiliar language.',
      {op:'ability',action:'comprehend-languages',choice:{method},event:'private'});
  add('disguise-self',senses,'field/slot','Fixed traveler appearance. An adjacent observer can investigate or touch the projected outline.',
    {op:'ability',action:'disguise-self',choice:{method:'slot'},event:'private'});
  for(const method of ['slot','ritual'])
    add('illusory-script',senses,'field/'+method,'Write one fixed note for the chosen audience. Spend one purchased dose.',
      {op:'ability',action:'illusory-script',choice:{method},event:'private'});
  for(const method of ['slot','ritual'])
    add('ceremony',senses,'field/'+method,'Bless Water only. Use one vial, drain one full skin and spend one silver dose.',
      {op:'ability',action:'ceremony',choice:{method},event:'private'});
  add('silent-image',senses,'field/slot','One painted shade, stationary. Only the witnessed companion can inspect it.',
    {op:'ability',action:'silent-image',choice:{method:'slot'},event:'private'});
  add('protection-from-evil-and-good',senses,'field/slot','Self only. One holy water and one slot. Only attested spirit sources.',
    {op:'ability',action:'protection-from-evil-and-good',choice:{method:'slot'},event:'private'});
  add('dancing-lights',senses,'field/combined','Fixed dim glow only in fully covered measured rooms.',
    {op:'ability',action:'dancing-lights',choice:{method:'combined'}});
  add('minor-illusion',senses,'field/chime','Only an adjacent companion hears this soft sound. No visual cue.',
    {op:'ability',action:'minor-illusion',choice:{method:'chime'},event:'none'});
  field('light','card','Paid personal illumination.');
  add('light',host('dm-house-rooms43'),'field/magic','Only the magic source, never mundane illumination.',
    {op:'illuminate',action:'magic'});
  field('produce-flame','illuminate','Personal light only.',{mode:'illuminate'});
  field('create-or-destroy-water','create destroy','One personal waterskin. No scene change.');
  field('goodberry','create','The successful creation action.',{mode:'create'});
  field('goodberry','consume','Confirmed consumption and healing, not transfer.',{mode:'consume'},
    {action:'eat-berry',event:'follow'});
  for(const id of words('false-life armor-of-agathys'))field(id,'self','One eligible temporary HP pool.');
  for(const id of words('cure-wounds healing-word mage-armor longstrider sanctuary jump guidance resistance'))
    field(id,'recipient','Acting caster or approved nearby companion. Keep each witnessed recipient distinct.');
  field('longstrider','both','Two eligible recipients at rank 2.',{},{minSlot:2});
  field('darkvision','recipient','A nearby recipient gains sight in ordinary darkness. Smoke still blocks vision.',{},{minSlot:2});
  field('prayer-of-healing','recipient both','One shared roll for the chosen nearby wounded party members after 10 minutes.',{},{minSlot:2});
  field('aid','recipient both','Eight hours of increased current and maximum HP for each selected recipient.',{},{minSlot:2});
  for(const id of words('false-life mage-armor'))field(id,'invocation','Self only with the actual invocation grant.');
  for(const [id,methods] of Object.entries({
    'detect-magic':'slot invocation inspect card', 'detect-evil-and-good':'slot inspect',
    'detect-poison-and-disease':'slot inspect', identify:'slot card','mage-hand':'cast move'
  }))for(const method of [...words(methods),...(rituals.includes(id)?['ritual']:[])]){
    add(id,senses,'field/'+method,id==='mage-hand'?'One explicitly exposed, reachable and approved object.':
      id==='identify'?'Only active personal spells. Check pearl and uninterrupted time.':
      'Observer-specific sensory permission. Do not reveal the subject or finding.',
      {op:'ability',action:id,event:id==='mage-hand'?method==='move'?'follow':'cast':'private'});
  }
  for(const signal of words('together healing agree later heard moment'))
    add('message',signals,'field/'+signal,'Private adjacent signal or voluntary same-round reply. No public arc.',
      {op:'ability',action:['together','healing'].includes(signal)?'message':'message-reply',event:'private'});

  // Separate storage/funding from the eventual eligible cast. Poker and
  // other ordinary price alternatives use the same confirmed result rows.
  const cardReader=read(cards);
  for(const kind of ['utility','combat']){
    for(const id of quoted(cardReader,new RegExp('const '+kind+'=new Set\\(\\[([^\\]]+)\\]'))){
      const local=kind==='combat';
      add(id,cards,(local?'room':'field')+'/stored',
        'Only the eventual activation can qualify. Storage, passing and payment selection are silent.',
        {op:local?'battle':'ability',action:local?'activate-kitty':id,event:'delegated',
          choice:id==='produce-flame'?{mode:'illuminate'}:id==='prestidigitation'?{mode:'flame'}:{}});
    }
  }
  for(const id of ['ray-of-frost','magic-missile'])add(id,room,'room/poker-confirm',
    'Use the resolved ordered cast or pair and actual card rank. Partial selections are silent.',
    {op:'battle',action:'poker-confirm',event:'delegated'});
  for(const slot of [1,2])add('magic-missile',room,'room/card-'+slot,
    'Paid card on one eligible target.',{op:'battle',action:'missile',slot,count:2+slot});
  for(const id of ids)check(rows.some(r=>r.id===id),id);
  for(const row of rows)if(row.status==='playable')check(ids.includes(row.id),'unreleased '+row.id);
  for(const id of rituals)check(rows.some(r=>r.id===id&&r.mode==='field/ritual'),id);

  // These opt-in readers share the choice protocol but the desktop session
  // does not replace the regular resolver with them.
  const isolated=read(paired),common=quoted(isolated,/const available=new Set\(\[([^\]]+)\]/);
  for(const id of common)for(const scene of ['field','room'])add(id,paired,scene+'/opt-in',
    'Isolated paired adapter. Requires a host permit, approved subjects and affordable caster grants.',
    {status:'fixture'});
  add('fire-bolt',paired,'room/opt-in','Isolated combat adapter needs a visible measured foe.',{status:'fixture'});
  const arm=host('spell-house-field');
  for(const id of quoted(read(arm),/const ids=\[([^\]]+)\]/))add(id,arm,'field/return',
    'Opt-in field return only. Normal session still owns the cast.',{status:'fixture'});
  for(const id of single){
    // The high-rank policies exist as authoring options, outside the live cap.
    const status=id==='fire-bolt'?'fixture':'held';
    add(id,measured,'adapter/measured',status==='fixture'?'One measured earned cast has journal evidence.':
      'No individual earned journal proof through this policy. A possible chooser is not a cast.',{status});
  }
  const key=r=>[r.id,r.source,r.mode].join('|');
  return rows.sort((a,b)=>key(a)<key(b)?-1:key(a)>key(b)?1:0);
}
module.exports=Object.freeze({inventory});
