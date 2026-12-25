'use strict';
// The host calls this only after deciding what the current observer witnessed.
// This is a presentation dictionary. It neither enumerates a menu nor grants access.
// Each line is a reviewed default shape, palette, and one or more canonical IDs.
// A dash suppresses art until a perceptible mode is selected, or permanently for
// private perception, language and other results without a public visual.
const defaults = `
splash acid acid-splash
ward force blade-ward
burst thunder booming-blade thunderclap
glyph shadow chill-touch
field fire control-flames create-bonfire
aura radiant dancing-lights light
aura nature druidcraft
ray force eldritch-blast
missile fire fire-bolt
burst ice frostbite
arc fire green-flame-blade
wave air gust
spray nature infestation
arc lightning lightning-lure shocking-grasp
aura force mage-hand
aura earth magic-stone
heal force mending
glyph psychic minor-illusion
field earth mold-earth
spray poison poison-spray
aura acid primal-savagery
aura fire produce-flame
ray ice ray-of-frost
burst radiant sacred-flame word-of-radiance
wave force sapping-sting
field water shape-water
aura nature shillelagh
heal radiant spare-the-dying
burst force sword-burst
vines nature thorn-whip
- mode prestidigitation thaumaturgy
- private encode-thoughts friends guidance message mind-sliver resistance true-strike
- voice toll-the-dead vicious-mockery

- element absorb-elements chaos-bolt chromatic-orb
ward ice armor-of-agathys
vines shadow arms-of-hadar
glyph shadow bane
aura radiant bless divine-favor
spray fire burning-hands
missile earth catapult
spray radiant color-spray
splash water create-or-destroy-water
heal radiant cure-wounds healing-word
aura psychic disguise-self
wave earth earth-tremor
vines nature ensnaring-strike entangle snare
aura air expeditious-retreat feather-fall jump longstrider zephyr-strike
aura force faerie-fire
teleport force find-familiar
field air fog-cloud
field earth grease
spray ice frost-fingers
aura nature goodberry
ray radiant guiding-bolt
burst nature hail-of-thorns
burst fire hellish-rebuke searing-smite
missile ice ice-knife
glyph shadow inflict-wounds
missile force jims-magic-missile magic-missile
ward force mage-armor shield
burst force magnify-gravity
ward radiant protection-from-evil-and-good sanctuary shield-of-faith
ray poison ray-of-sickness
aura psychic silent-image
beam acid tashas-caustic-brew
aura force tensers-floating-disk
burst thunder thunderous-smite
wave thunder thunderwave
beam lightning witch-bolt
burst psychic wrathful-smite
- private alarm animal-friendship beast-bond cause-fear ceremony charm-person comprehend-languages detect-evil-and-good detect-magic detect-poison-and-disease distort-value false-life gift-of-alacrity heroism hex hunters-mark identify illusory-script purify-food-and-drink silvery-barbs sleep speak-with-animals tashas-hideous-laughter
- voice command compelled-duel dissonant-whispers
- invisible unseen-servant

beam fire aganazzars-scorcher
heal radiant aid lesser-restoration prayer-of-healing
ward air air-bubble warding-wind
aura nature alter-self enlarge-reduce spider-climb
ward nature barkskin protection-from-poison
aura air blur kinetic-jaunt levitate
burst radiant branding-smite
field force cloud-of-daggers
aura fire continual-flame flame-blade flaming-sphere heat-metal
missile earth cordon-of-arrows
glyph psychic crown-of-madness
field shadow darkness
- element dragons-breath
field air dust-devil
vines earth earthbind maximilians-earthen-grasp
teleport radiant find-steed
teleport force flock-of-familiars misty-step rope-trick vortex-warp wristpocket
wave air gust-of-wind
heal nature healing-spirit
aura force invisibility magic-weapon
glyph radiant jims-glowing-coin
burst thunder knock shatter
glyph force magic-mouth
missile acid melfs-acid-arrow
aura psychic mirror-image
beam radiant moonbeam
field psychic nathairs-mischief
burst fire pyrotechnics
ray shadow ray-of-enfeeblement
spray ice rimes-binding-ice
ray fire scorching-ray
aura shadow shadow-blade
glyph air skywrite
burst ice snillocs-snowball-swarm
field nature spike-growth
aura radiant spiritual-weapon
spray force spray-of-cards
teleport nature summon-beast
beam radiant warding-bond
vines nature web
burst nature wither-and-bloom
- private animal-messenger arcane-lock augury beast-sense blindness-deafness borrowed-knowledge calm-emotions darkvision detect-thoughts enhance-ability enthrall find-traps fortunes-favor gentle-repose gift-of-gab hold-person immovable-object locate-animals-or-plants locate-object mind-spike nystuls-magic-aura pass-without-trace phantasmal-force see-invisibility silence tashas-mind-whip warp-sense zone-of-truth
- voice suggestion

aura shadow animate-dead
aura fire ashardalons-stride flame-arrows
aura radiant aura-of-vitality beacon-of-hope crusaders-mantle daylight
burst radiant blinding-smite
teleport force blink thunder-step
arc lightning call-lightning lightning-arrow
teleport nature conjure-animals summon-fey
spray earth conjure-barrage
ward force counterspell leomunds-tiny-hut
aura water create-food-and-water water-breathing water-walk
glyph force dispel-magic tiny-servant
- element elemental-weapon protection-from-energy spirit-guardians spirit-shroud
burst earth erupting-earth
spray psychic fear
burst fire fireball
field earth galders-tower
aura air gaseous-form haste
glyph radiant glyph-of-warding linked-glyphs magic-circle
field shadow hunger-of-hadar
field psychic hypnotic-pattern
beam shadow life-transference vampiric-touch
beam lightning lightning-bolt
aura psychic major-image
heal radiant mass-healing-word revivify remove-curse
teleport earth meld-into-stone
missile fire melfs-minute-meteors
teleport shadow phantom-steed summon-lesser-demons summon-shadowspawn summon-undead
vines nature plant-growth
wave force pulse-wave
field ice sleet-storm
field poison stinking-cloud
wave water tidal-wave
wall earth wall-of-sand
wall water wall-of-water
wall air wind-wall
- private bestow-curse catnap enemies-abound fast-friends feign-death fly incite-greed intellect-fortress nondetection sending slow speak-with-dead speak-with-plants tongues
- invisible clairvoyance
- voice antagonize motivational-speech

aura radiant aura-of-life aura-of-purity guardian-of-faith
teleport force banishment conjure-minor-elementals dimension-door galders-speedy-courier leomunds-secret-chest summon-construct
burst shadow blight
teleport nature conjure-woodland-beings
field water control-water watery-sphere
ward radiant death-ward
- element elemental-bane fire-shield summon-elemental
vines shadow evards-black-tentacles
aura earth fabricate stone-shape
teleport radiant find-greater-steed
glyph force gate-seal
aura nature giant-insect guardian-of-nature polymorph
vines nature grasping-vine
burst force gravity-sinkhole
aura force greater-invisibility
field nature hallucinatory-terrain
burst ice ice-storm
ward force mordenkainens-private-sanctum otilukes-resilient-sphere
aura shadow shadow-of-moil
field radiant sickening-radiance
teleport shadow spirit-of-death summon-greater-demon
burst psychic staggering-smite
ward earth stoneskin
field air storm-sphere
teleport psychic summon-aberration
burst acid vitriolic-sphere
wall fire wall-of-fire
- private charm-monster compulsion confusion divination dominate-beast freedom-of-movement locate-creature phantasmal-killer raulothims-psychic-lance
- invisible arcane-eye mordenkainens-faithful-hound

aura force animate-objects bigbys-hand creation
ward nature antilife-shell
burst force banishing-smite
ward radiant circle-of-power dispel-evil-and-good
field poison cloudkill
spray ice cone-of-cold
- element conjure-elemental
burst earth conjure-volley
glyph poison contagion
field air control-winds
glyph force create-spelljamming-helm teleportation-circle
aura shadow danse-macabre
field radiant dawn
wave thunder destructive-wave
beam shadow enervation
teleport force far-step steel-wind-strike temporal-shunt
burst fire flame-strike immolation
heal radiant greater-restoration mass-cure-wounds raise-dead
aura radiant holy-weapon
teleport fire infernal-calling
field nature insect-plague
field water maelstrom
aura psychic mislead seeming
burst shadow negative-energy-flood
teleport earth passwall
glyph radiant planar-binding
heal nature reincarnate
teleport radiant summon-celestial
teleport nature summon-draconic-spirit tree-stride
field earth transmute-rock
wall force wall-of-force
wall radiant wall-of-light
wall earth wall-of-stone
vines nature wrath-of-nature
- private awaken commune commune-with-nature contact-other-plane dominate-person dream geas hallow hold-monster legend-lore modify-memory rarys-telepathic-bond skill-empowerment swift-quiver synaptic-static telekinesis
- invisible scrying

teleport force arcane-gate scatter
wall force blade-barrier
field earth bones-of-the-earth move-earth
arc lightning chain-lightning
burst shadow circle-of-death
teleport nature conjure-fey transport-via-plants
aura nature create-homunculus
teleport shadow create-undead summon-fiend
ray force disintegrate
teleport force drawmijs-instant-summons
field nature druid-grove
aura shadow eyebite
ward radiant fizbans-platinum-shield
aura earth flesh-to-stone investiture-of-stone
ward force globe-of-invulnerability
wave force gravity-fissure
field air guards-and-wards
burst shadow harm
heal radiant heal
aura radiant heroes-feast
aura fire investiture-of-flame
aura ice investiture-of-ice
aura air investiture-of-wind wind-walk
burst ice otilukes-freezing-sphere
teleport radiant planar-ally word-of-recall
ward nature primordial-ward
aura psychic programmed-illusion
glyph shadow soul-cage
beam radiant sunbeam
aura force tashas-otherworldly-guise tensers-transformation
wall ice wall-of-ice
wall nature wall-of-thorns
- private contingency find-the-path forbiddance magic-jar mental-prison ottos-irresistible-dance true-seeing
- voice mass-suggestion

teleport radiant conjure-celestial
aura force create-magen mordenkainens-sword
aura radiant crown-of-stars
aura fire delayed-blast-fireball
aura nature draconic-transformation
teleport force etherealness mordenkainens-magnificent-mansion plane-shift teleport
ray shadow finger-of-death
field fire fire-storm
ward force forcecage
field psychic mirage-arcane
spray radiant prismatic-spray
aura psychic project-image
heal radiant regenerate resurrection
field force reverse-gravity
aura ice simulacrum
glyph radiant symbol
field radiant temple-of-the-gods
field air whirlwind
- private dream-of-the-blue-veil power-word-pain sequester tether-essence
- voice divine-word
`;
const table=new Map();
for(const line of defaults.trim().split(/\n+/)){
  const [kind,material,...ids]=line.split(' ');
  const binding=kind==='-'?null:Object.freeze({kind,material});
  for(const id of ids){
    if(!id||table.has(id))throw Error('Conflicting spell visual '+id);
    table.set(id,{binding,reason:binding?null:material});
  }
}
function lookup(id){return table.get(id)?.binding??null;}

const variants = new Map();
function variant(ids, modes, kind, material){
  const binding = kind ? Object.freeze({kind,material}) : null;
  for(const id of ids.split(' '))for(const mode of modes.split(' ')){
    const key=id+'/'+mode;
    if(!table.has(id)||variants.has(key))throw Error('Conflicting variant '+key);
    variants.set(key,binding);
  }
}
// Follow-ups need separate host approval. A projectile miss never predicts a blast.
variant('ice-knife','burst','burst','ice');
variant('melfs-acid-arrow vitriolic-sphere','delayed','splash','acid');
variant('fireball delayed-blast-fireball','travel','missile','fire');
variant('delayed-blast-fireball melfs-minute-meteors','burst','burst','fire');
variant('melfs-minute-meteors','launch','missile','fire');
variant('fireball','burst','burst','fire');
variant('produce-flame','throw','missile','fire');
variant('produce-flame','illuminate','aura','fire');
variant('magic-stone','throw sling','missile','earth');
variant('storm-sphere','bolt','arc','lightning');
variant('thunder-step','burst','burst','thunder');
variant('wall-of-light crown-of-stars','ray','ray','radiant');
variant('crown-of-stars','mote','missile','radiant');
variant('aura-of-vitality','heal','heal','radiant');
variant('goodberry','consume','heal','nature');
variant('goodberry','create','aura','nature');
variant('melfs-acid-arrow','miss','splash','acid');
variant('booming-blade','voluntary-movement','burst','thunder');
variant('green-flame-blade','secondary','arc','fire');
variant('lightning-arrow','burst','burst','lightning');
variant('searing-smite heat-metal','repeat','burst','fire');
variant('web','burn','burst','fire');
variant('ice-storm','hail','burst','ice');
variant('tashas-caustic-brew','delayed','splash','acid');
variant('vampiric-touch life-transference enervation','heal','heal','shadow');
variant('armor-of-agathys','retaliate','burst','ice');
variant('spiritual-weapon','move-and-attack','arc','radiant');
variant('shape-water','freeze','field','ice');
variant('witch-bolt','initial sustain','beam','lightning');
variant('glyph-of-warding symbol','hidden',null);
variant('find-familiar','share-senses deliver-touch',null);
variant('minor-illusion','sound',null);
variant('prestidigitation druidcraft thaumaturgy','flame','aura','fire');
variant('prestidigitation','clean-or-soil','splash','water');
variant('prestidigitation','mark','glyph','force');
variant('prestidigitation','trinket-or-image','aura','force');
variant('thaumaturgy','eyes','aura','radiant');
variant('thaumaturgy','tremor','wave','earth');
variant('druidcraft','forecast','glyph','air');
variant('druidcraft','sensory',null);
variant('summon-beast','water','teleport','water');
variant('summon-beast','air','teleport','air');
variant('fire-shield','warm','ward','fire');
variant('fire-shield','chill','ward','ice');
variant('investiture-of-flame','line','beam','fire');
variant('investiture-of-ice','cone','spray','ice');
variant('investiture-of-wind','blast','wave','air');
variant('investiture-of-stone','tremor','wave','earth');
variant('draconic-transformation','breath','spray','force');
variant('wrath-of-nature','rocks','missile','earth');
variant('control-water','wave','wave','water');
variant('word-of-recall','designate',null);
variant('pyrotechnics','smoke','field','air');
variant('wither-and-bloom','heal','heal','nature');

const elemental=new Map();
function elements(ids,kind,types){
  for(const id of ids.split(' ')){
    elemental.set(id,types.split(' '));
    for(const type of elemental.get(id)){
      const palette=type==='cold'?'ice':type==='necrotic'?'shadow':type;
      variant(id,type,kind,palette);
    }
  }
}
const five='acid cold fire lightning thunder';
elements('chromatic-orb','missile',five+' poison');
elements('chaos-bolt','missile',five+' poison psychic force');
elements('dragons-breath','spray','acid cold fire lightning poison');
elements('absorb-elements protection-from-energy','ward',five);
elements('elemental-weapon','aura',five);
elements('glyph-of-warding elemental-bane','burst',five);
elements('spirit-shroud','aura','radiant necrotic cold');
elements('spirit-guardians','aura','radiant necrotic');
elements('fire-shield','ward','cold fire');
elements('conjure-elemental summon-elemental','teleport','air earth fire water');
elements('prismatic-spray','spray','acid cold fire lightning poison');
elements('destructive-wave','wave','radiant necrotic');

function select(id,choice={}){
  if(!table.has(id)||!choice||typeof choice!=='object'||Array.isArray(choice))return null;
  const {mode,element,phase}=choice;
  if(phase!=null&&!['cast','hit','miss','block','hold','end'].includes(phase))return null;
  if(mode!=null&&(typeof mode!=='string'||!/^[a-z0-9-]+$/.test(mode)))return null;
  if(element!=null){
    if(!elemental.get(id)?.includes(element))return null;
    if(mode!=null&&mode!==element)return null;
    return variants.get(id+'/'+element);
  }
  if(mode!=null)return variants.get(id+'/'+mode)??null;
  return lookup(id);
}
function index(){
  return [...table].map(([id,{binding,reason}])=>({
    id,binding,reason,
    variants:Object.fromEntries([...variants].filter(([k])=>k.startsWith(id+'/'))
      .map(([k,v])=>[k.slice(id.length+1),v]))
  }));
}
module.exports=Object.freeze({lookup,select,index});
