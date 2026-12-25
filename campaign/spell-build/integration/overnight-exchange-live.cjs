'use strict';
// Reader 9 only. The current House incident grants the attack, the registered
// room can only restrict it. No external permission or campaign tables.
const {isDeepStrictEqual:eq}=require('node:util');
const {Characters:C,SpellPractice}=require('../../game-runtime.cjs');
const E=require('../../dm-house-events43.cjs');
const G=require('../../room-geometry43.cjs');
const T=require('../../dm-house-crossings43.cjs');
const source=require('../../dm-house-sources43.cjs');
const book=require('./overnight-exchange-book.cjs');
const Exchange=require('./overnight-exchange.cjs');
const has=(points,point)=>points.some(v=>eq(v,point));
const key=v=>v.join(',');
const id='guiding-bolt';
function bind(x,proximity,profiles){
  const geo=G.load(G.full);
  if(geo.edition!==x.rules.edition||proximity.edition!==geo.edition||
      proximity.full!==G.full||!eq(proximity,G.proximity())||!eq(x,source.sources()))
    throw Error('Unavailable room authority.');
  const pin=E.tag(['reader9',G.full,source.pins,proximity.inputs,book.pin]);
  function witness(h,p,i){
    const f=h.fight,k=h.actor,a=h.sheets[k],m=h.members[k];
    if(!f||f.board||f.reaction||f.used||f.bonus||f.slot!==f.id||h.cleared[f.slot]||
       h.npc['active.'+f.slot]||f.order[f.index]!==k||f.place!==m.place||!eq(f.party,T.here(h,f.place))||
       !Number.isInteger(i)||!(f.hp[i]>0)||!a.hp||a.cls!=='cleric'||!book.domains.includes(a.subclass)||
       !a.prepared.includes(id)||m.fallen||m.bound||m.emerged||m.light||!E.canSee(h,k)||
       !has(m.cells,m.position)||!m.seen.includes(m.place)||!m.visited.includes(m.place)||
       h.aid||h.world.smoke?.includes(m.place)||h.support||a.origin==='Halfling')return null;
    const fight=x.rules.fights[f.id],record=proximity.records[f.id],place=geo.places[f.place];
    if(!fight||!fight.at.includes(f.place)||!record||record.hold||record.source!==fight.source||
       !record.places.includes(f.place)||place?.status!=='measured'||place.hold||place.barriers.length||
       profiles[f.id]!==p||p.special!=='paralysis'||p.count!==f.hp.length||
       !f.hp.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=p.hp))return null;
    const {wisSave,...printed}=p;
    if(!eq(printed,x.profiles.profiles[f.id]))return null;
    const marks=record.marks.filter(v=>v.role==='printed-X');
    if(marks.length!==p.count||!marks.every(v=>v.place===f.place&&v.onSurface===true)||
       !eq(f.origins,marks.map(v=>v.at))||new Set(f.origins.map(key)).size!==p.count||
       f.party.some(w=>!h.members[w].position||has(f.origins,h.members[w].position)))return null;
    const from=m.position,to=f.origins[i];
    // Restrict the active opponent offer to one cardinal open edge. This is
    // the same printed attack aperture as the native touch choice. No other
    // cell can intervene. The foe itself imposes ranged disadvantage.
    const edge=(a,b)=>place.cells.some(c=>!c.solid&&eq(c.at,a)&&has(c.neighbors,b));
    if(!from||from[0]!==to[0]||Math.abs(from[1]-to[1])+Math.abs(from[2]-to[2])!==1||
       !edge(from,to)||!edge(to,from))return null;
    // Validated creator gear can only wear trained armor. A prepared
    // verbal/somatic spell needs a speaking, unrestrained caster with a
    // free hand. An occupied hand is never silently freed at confirmation.
    C.validate(a);
    const profile=C.profile(a),row=SpellPractice.get(id,profile),e=f.effects[k];
    if(row?.level!==1||row.range!=='120 ft'||profile.casting!=='wis'||profile.shield||
       profile.primary.twoHanded||a.picks['gear-grip']?.[0]==='two'||m.exhaustion||m.injured||
       e.surprised||e.poisoned||e.grab||e.frozen||e.haymaker||f.help?.[i]||
       a.inventory.some(t=>t.equipped&&['shield','wood-shield'].includes(t.type)))return null;
    return {actor:k,place:f.place,slot:f.slot,index:i,from,to,maxHp:p.hp,pin,
      reviewed:true,visible:true,clear:true,cover:0,freeHand:true,armorProficient:true,canSpeak:true,
      closeAttack:true};
  }
  const personal=require('./overnight-exchange-more.cjs').bind(geo);
  return Object.freeze({...Exchange.create(book,witness),personal});
}
module.exports=Object.freeze({bind});
