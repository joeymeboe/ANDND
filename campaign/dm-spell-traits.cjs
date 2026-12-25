'use strict';
// Rebuild from one trusted actor and selected origins, never a phone payload.
// Run at preview and commit. Restore any outstanding usage after rebuilding.
const L=require('./dm-spell-lists.cjs');
const A=require('./spell-access.cjs');
const lineage=require('./dm-spell-lineage.cjs');
const options=require('./dm-spell-lineage-options.cjs');
const multi=require('./dm-spell-multiverse.cjs');
const check=(v,why)=>{if(!v)throw Error('Trait access: '+why)};
const num=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
const token=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,45}$/.test(v);
const ancestors=['race-phb-elf-high','race-phb-gnome-forest',
  ...['air','earth','fire','water'].map(t=>'race-eepc-genasi-'+t)];
const style=['optionalfeature-tce-blessed-warrior','optionalfeature-tce-druidic-warrior'];
const tome='optionalfeature-phb-pact-of-the-tome';
const initiate='feat-phb-magic-initiate',ritual='feat-phb-ritual-caster',sniper='feat-phb-spell-sniper';
const noMaterial=new Map([[ancestors[2],'levitate'],[ancestors[3],'pass-without-trace']]);
function bind(lib,base,host){
  const {actor,edition,revision,mods,books=[],origins}=host;
  check(edition===lib.edition&&base.edition===edition&&revision===L.digest&&
    ['hero','ally'].includes(actor)&&base.actor===actor&&base.level===base.characterLevel,'owner');
  check(Array.isArray(books)&&books.every(token)&&Array.isArray(origins)&&mods,'policy');
  const p=structuredClone(base),keys=new Set(base.grants.map(g=>g.provider));
  let ancestry=[...keys].some(k=>k.startsWith('race-'));
  for(const o of origins){
    const k=o.group,g=L.get(k);
    check(!keys.has(k)&&o.actor===actor&&o.verified===true&&num(o.since,1,p.level),'acquisition');
    keys.add(k);
    check(g.source==='phb'||books.includes(g.source),'source');
    const permitted=id=>{
      const s=lib.lookup(id);
      check(s?.id===id&&L.hasSource(s,books),'spell source');
      return s;
    };
    function choose(t,ids){
      check(t&&o.since>=t.min&&Array.isArray(ids)&&t.count===ids.length&&new Set(ids).size===ids.length,
        'selection count');
      for(const id of ids){check(t.spells.includes(id),'selection');permitted(id)}
    }
    function grant(t,id,mode,rank,pool=null,extra={}){
      const s=permitted(id),stat=t.ability;
      check(t.spells.includes(id)&&num(rank,s.level,7)&&num(mods[stat],-5,10)&&
        (s.level===0)===(mode==='cantrip'),'stat or rank');
      const attack=p.proficiency+mods[stat];
      p.grants.push({provider:k,stat,attack,dc:attack+8,mode,pool,id,rank,...extra});
    }
    const cantrip=(t,id)=>grant(t,id,'cantrip',0);
    function daily(t,id,rank,reset='long'){
      const key=k+'-'+id;
      check(!Object.hasOwn(p.pools,key),'duplicate daily');
      p.pools[key]={max:1,remaining:1,reset,spell:id,rank};
      grant(t,id,'use',rank,key);
    }
    if(multi.supports(k)){
      check(!ancestry&&o.since===1,'ancestry');ancestry=true;
      multi.apply(g,o,p,{cantrip,daily,grant,permitted,choose});
      continue;
    }
    if(options.supports(k)){
      check(!ancestry&&o.since===1,'ancestry');ancestry=true;
      options.apply(g,o,p,{cantrip,daily,grant,permitted,choose,books});
      continue;
    }
    if(lineage.supports(k)){
      check(!ancestry&&o.since===1,'ancestry');
      ancestry=true;
      lineage.apply(g,o,p.level,{cantrip,daily,permitted});
      continue;
    }
    if(ancestors.includes(k)){
      check(!ancestry&&o.since===1,'ancestry');ancestry=true;
      if(k===ancestors[0]){
        choose(g.routes[0],o.picks);
        cantrip(g.routes[0],o.picks[0]);
      }else{
        check(o.picks===undefined,'fixed lineage');
        for(const t of g.routes)if(p.level>=t.min)for(const id of t.spells){
          const rank=t.castRank??permitted(id).level;
          if(rank)daily(t,id,rank);else cantrip(t,id);
        }
      }
      continue;
    }
    if(k===tome||style.includes(k)){
      const t=g.routes[0];
      check(g.class===p.cls,'feature class');
      choose(t,o.picks);
      if(k===tome&&!book(o,actor))continue;
      for(const id of o.picks)cantrip(t,id);
      continue;
    }
    check([initiate,ritual,sniper].includes(k)&&token(o.list),'feat');
    const rows=g.routes.filter(t=>t.option===o.list+'-spells');
    check(rows.length,'list');
    const [t]=rows;
    if(k===initiate){
      choose(t,o.picks);
      choose(rows[1],[o.first]);
      for(const id of o.picks)cantrip(t,id);
      daily(rows[1],o.first,1);
      // Known casters may use their matching list. A prepared caster
      // must obtain the normal prepared route through its own class.
      if(p.cls===o.list&&['bard','warlock','sorcerer'].includes(p.cls))
        for(const [key,b] of Object.entries(p.pools))if(b.spell===null&&b.rank>=1&&!p.grants.some(
          g=>g.provider==='class'&&g.id===o.first&&g.pool===key&&g.mode==='slot'))
          grant(rows[1],o.first,'slot',b.rank,key);
      continue;
    }
    choose(t,o.picks);
    if(k===sniper){
      check(o.priorCasting===true,'prior casting');
      const id=o.picks[0];
      check(!['magic-stone','produce-flame'].includes(id),'optional or delayed attacks held');
      cantrip(t,id);
      continue;
    }
    check(['int','wis'].some(stat=>num(o.scores?.[stat],13,30)&&
      Math.floor((o.scores[stat]-10)/2)===mods[stat]),'ability prerequisite');
    if(!book(o,actor))continue;
    for(const id of o.picks){
      const s=permitted(id);
      check(s.level===1&&s.tags.includes('ritual'),'initial book');
      grant(t,id,'ritual',1,null,{ritualBook:o.book.instance});
    }
  }
  return p;
}
function book(o,actor){
  check(o.book&&token(o.book.instance)&&o.book.actor===actor&&o.book.group===o.group&&
    typeof o.book.present==='boolean','book identity');
  if(!o.book.present)return false;
  if(o.group===ritual)check(o.book.inHand===true,'ritual book in hand');
  return true;
}
// Component preparation is separate from paid access. Verify the individual
// lineage before waiving materials. Keep speech and gestures unchanged.
function components(p,grant,spec){
  if(grant.provider==='race-mtf-dwarf-duergar')
    return require('./dm-spell-legacy-veil.cjs').components(p,grant,spec);
  const insignia=require('./dm-spell-insignia.cjs');
  if(insignia.supports(grant.provider))return insignia.components(p,grant,spec);
  const planar=require('./dm-spell-planar.cjs');
  if(planar.supports(grant.provider))return planar.components(p,grant,spec);
  if(['subclass-xge-barbarian-ancestral-guardian','subclass-tce-fighter-psi-warrior'].includes(grant.provider))
    return require('./dm-spell-paths.cjs').components(p,grant,spec);
  if(multi.supports(grant.provider))return multi.components(p,grant,spec);
  if(options.supports(grant.provider))return options.components(p,grant,spec);
  if(grant.provider==='feat-tce-telepathic'&&grant.mode==='use')
    return require('./dm-spell-additional-feats.cjs').components(p,grant,spec);
  if(grant.provider.startsWith('race-erlw-'))
    return require('./dm-spell-marks.cjs').components(p,grant,spec);
  if(grant.provider==='race-mtf-tiefling-mammon'&&grant.id==='arcane-lock')
    return lineage.components(p,grant,spec);
  if(noMaterial.get(grant.provider)!==grant.id||!noMaterial.has(grant.provider))return spec;
  const key=grant.provider+'-'+grant.id;
  check(grant.mode==='use'&&grant.rank===2&&grant.stat==='con'&&grant.pool===key&&
    p.pools[key]?.spell===grant.id&&p.pools[key].remaining===1&&
    A.funding(p,grant.id).some(g=>g.pool===key&&g.provider===grant.provider),'unfunded component exception');
  const out=structuredClone(spec);delete out.material;
  return out;
}
module.exports=Object.freeze({bind,components});
