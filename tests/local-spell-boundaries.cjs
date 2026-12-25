'use strict';
// Synthetic public observations. The fixture supplies the state of the mask,
// anatomy and senses. It does not commit a cast, authorize a target or move it.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const flags = [true, false];
const jobs = [];
function observe(id, seconds, brief, dimensions, read) {
  const h = require('../campaign/spell-levels/2/' + id + '.cjs');
  const rows = [], expected = [];
  const inputs = dimensions.reduce((all, xs) => all.flatMap(row => xs.map(x => [...row,x])), [[]]);
  for (const args of inputs) {
    for (const clock of [0, 5, 6, seconds-1, seconds, seconds+1]) {
      const effect = {spell:id, caster:'hero', target:'hero', instance:1, start:0,
        until:seconds, suppressed:clock < 6};
      const u = {hp:15, kind:'creature', mods:{dex:2}};
      const s = {clock, units:{hero:u}, effects:[effect]};
      rows.push([clock, ...args]);
      const result = read(h, s, effect, u, ...args);
      assert.notEqual(result, undefined, id);
      expected.push(result);
    }
  }
  assert.equal(new Set(rows.map(JSON.stringify)).size, rows.length);
  assert(new Set(expected.map(JSON.stringify)).size >= 2, id);
  jobs.push({id, brief:'Active only at 6 <= t < ' + seconds + ' seconds. ' + brief, rows, expected});
}

observe('air-bubble', 86400,
  '[t, same_form, original_connected, shares_air]. Return a boolean. Air requires active, the same form, original head still connected and queried head sharing that system.',
  [flags,flags,flags], (h,s,e,u,form,connected,shared) => {
    e.air = {form:'first', heads:['main'], systems:['lungs']};
    u.respiration = {form:form?'first':'changed',
      heads:{main:connected?'lungs':'new', other:shared?'lungs':'second'}};
    return h.freshAir(s,'hero','other');
  });
observe('borrowed-knowledge', 3600,
  '[t, proficiency, jack, trained, same_skill]. Return extra proficiency as an integer. Zero if inactive, trained or a different skill. Otherwise grant proficiency minus any jack contribution (floor of half proficiency if jack, zero otherwise).',
  [[3,2,5,6],flags,flags,flags], (h,s,e,u,p,jack,trained,same) => {
    u.profile = {trained:trained?['Stealth']:[], proficiency:p, jack};
    e.skill = same?'Stealth':'Perception';
    return h.bonus(s,'hero','Stealth');
  });
observe('earthbind', 60,
  '[t, normal_speed, descending]. Return [flight_speed, is_descending]. Active sets speed to zero and preserves descending. Otherwise restore normal speed and return false for descending.',
  [[30,0,65],flags], (h,s,e,u,speed,descending) => {
    e.descending = descending;
    return [h.flight(s,'hero',speed), h.descending(s,'hero')];
  });
observe('enhance-ability', 3600,
  '[t, ability, capacity, fall_feet, incapacitated]. Return [carrying_capacity, prevents_fall_damage]. Active str doubles capacity. Only active dex while not incapacitated protects a fall of at most 20 feet.',
  [['dex','str','wis'],[100,0],[20,21,5],flags], (h,s,e,u,ability,base,feet,unable) => {
    e.ability = ability;
    if (unable) u.conditions = [{kind:'incapacitated'}];
    return [h.capacity(s,'hero',base), h.preventsFallDamage(s,'hero',feet)];
  });
observe('kinetic-jaunt', 60,
  '[t, self_cast, concentrating]. Return [extra_speed, prevents_opportunity]. Only active self casts with concentration grant [10, true]. All other cases yield [0, false].',
  [flags,flags], (h,s,e,u,self,focus) => {
    e.caster = self?'hero':'ally';
    e.concentration = focus;
    const m = h.mobility(s,'hero');
    return [m.extra,m.preventsOpportunity];
  });
observe('magic-weapon', 3600,
  '[t, bonus, same_item, destroyed, already_magical]. Return [magical_boolean, attack_bonus, damage_bonus]. Active same intact item gets both bonuses equal to bonus and is magical. Otherwise keep already_magical with zero bonuses.',
  [[1,2,3],flags,flags,flags], (h,s,e,u,bonus,same,destroyed,magical) => {
    Object.assign(u,{kind:'object',type:'weapon',instance:same?'original':'other',destroyed,magical});
    Object.assign(e,{weapon:'original',bonus});
    const m = h.traits(s,'hero');
    return [m.magical,m.attack,m.damage];
  });
observe('mirror-image', 60,
  '[t, images, roll, relies_on_sight, sees_through]. Return null (Python None) when inactive, sight is not relied on or the observer sees through the illusion. Otherwise return a boolean, true if roll is at least 11, 8, 6 for 1, 2, 3 images respectively.',
  [[3,2,1],[6,5,7,8,10,11,20],flags,flags], (h,s,e,u,images,roll,reliesOnSight,seesThrough) => {
    Object.assign(e,{images,concentration:false});
    s.attackModifiers = {other:{hero:{illusion:{sees:true,reliesOnSight,seesThrough}}}};
    return h.redirect(s,'other','hero',()=>roll)?.redirected ?? null;
  });
observe('spider-climb', 3600,
  '[t, walking_speed, natural_climb, restrained]. Return [climb_speed, hands_free]. When active and unrestrained take the larger speed and set hands_free true. Otherwise use natural_climb and false.',
  [[30,0],[10,40,0],flags], (h,s,e,u,walk,climb,restrained) => {
    if (restrained) u.conditions = [{kind:'restrained'}];
    const m = h.mobility(s,'hero',walk,climb);
    return [m.speed,m.handsFree];
  });

assert.equal(new Set(jobs.map(j=>j.id)).size, 8);
if (process.argv[2] === '--pack') {
  process.stdout.write(JSON.stringify(jobs));
} else {
  const pins = Object.fromEntries(jobs.map(({id,rows,expected}) => [id,
    createHash('sha256').update(JSON.stringify([rows,expected])).digest('hex')]));
  if (process.argv[2] === '--pins') console.log(JSON.stringify(pins,null,2));
  else {
    assert.deepEqual(pins,require('./local-spell-boundaries.json'));
    console.log(jobs.length,'spells,',jobs.reduce((n,j)=>n+j.rows.length,0),'observations match');
  }
}
