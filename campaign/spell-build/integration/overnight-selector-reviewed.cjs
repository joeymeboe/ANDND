'use strict';
// N2.3 field branches. Kept local to the desktop, checked against the
// evidence inventory in the focused test. IDs never imply permission.
const previous=Object.freeze(`
  acid-splash aganazzars-scorcher air-bubble animal-friendship armor-of-agathys arms-of-hadar
  bane bestow-curse blade-ward blindness-deafness blink branding-smite
  burning-hands catnap cause-fear chaos-bolt charm-person chill-touch
  chromatic-orb color-spray command compelled-duel comprehend-languages create-bonfire
  crown-of-stars dancing-lights destructive-wave detect-evil-and-good detect-poison-and-disease disguise-self
  dissonant-whispers divine-favor druidcraft earth-tremor eldritch-blast elemental-bane
  enemies-abound enhance-ability ensnaring-strike entangle expeditious-retreat eyebite
  faerie-fire false-life finger-of-death fire-shield flame-blade flesh-to-stone
  fog-cloud friends frostbite gaseous-form grease guardian-of-nature
  guiding-bolt gust hail-of-thorns haste heroism hex
  hunters-mark hypnotic-pattern ice-knife infestation inflict-wounds invisibility
  jims-magic-missile jump kinetic-jaunt longstrider mage-armor mage-hand
  magic-missile melfs-acid-arrow mental-prison message mind-sliver mind-spike
  minor-illusion ottos-irresistible-dance pass-without-trace poison-spray prestidigitation primal-savagery
  produce-flame raulothims-psychic-lance ray-of-frost ray-of-sickness sacred-flame sanctuary
  searing-smite shadow-blade shocking-grasp silent-image sleep slow
  snillocs-snowball-swarm speak-with-animals spider-climb spirit-shroud sword-burst tashas-hideous-laughter
  tashas-mind-whip thaumaturgy thorn-whip thunderclap thunderous-smite thunderwave
  toll-the-dead tongues true-strike unseen-servant vicious-mockery witch-bolt
  word-of-radiance wrathful-smite
`.trim().split(/\s+/));
const added=Object.freeze(`
  alter-self cloud-of-daggers locate-object ray-of-enfeeblement shatter
  find-traps protection-from-poison sickening-radiance
  vampiric-touch life-transference harm stinking-cloud sleet-storm cloudkill
  frost-fingers spray-of-cards rimes-binding-ice web darkness silence flaming-sphere
  tidal-wave fast-friends incite-greed wall-of-water wall-of-sand evards-black-tentacles
  wall-of-fire insect-plague dawn blade-barrier fear
  wind-wall moonbeam spike-growth beast-sense aura-of-vitality summon-beast
  summon-fey summon-undead summon-shadowspawn summon-fiend summon-aberration
  summon-construct summon-elemental summon-draconic-spirit summon-celestial spirit-of-death
  sapping-sting lightning-lure light magic-stone shillelagh spare-the-dying
  create-or-destroy-water purify-food-and-drink tensers-floating-disk protection-from-evil-and-good
`.trim().split(/\s+/));
module.exports=Object.freeze({previous,added});
