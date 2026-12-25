'use strict';
// Host-owned roster templates and placement. The caster supplies attack and
// DC for this origin. Reconstruct and compare before each paid admission.
// TCE pp. 109–111, FTD p. 21 and BMT p. 50, legacy printings only.
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const {build,member,group}=require('./spell-rulings/summons.cjs');
const {check,stamp,choice}=require('./spell-rulings/host.cjs');
const {inTime}=require('./spell-engine/conditions.cjs');
function spirit(rule){
  const {id,level,source,page,type,species,forms,material,feet=90}=rule;
  const copper=level*10000;
  function request(rank,form){
    check(Number.isSafeInteger(rank)&&rank>=level&&rank<=7&&forms.includes(form));
    return {id,source,spellPage:page,species,rank,form,material,copper,order:'after-caster',default:'dodge'};
  }
  function sheet(grant,e){
    const {rank,form}=e;
    const row=request(rank,form);
    check(e.approved===true&&stamp(e.receipt)&&grant.id===id&&grant.rank===rank&&grant.mode==='slot'&&
      Number.isSafeInteger(grant.attack)&&grant.dc===8+grant.attack&&grant.dc>0);
    const {ac,hp,speed,width=1,initiative,immune=[],resist=[],conditionImmunities=[],...extra}=rule.body(rank,form);
    const data={reviewed:true,allowed:[id],source,page,spellPage:row.spellPage,type,
      rank,form,species,receipt:e.receipt,ac,hp,speed,width,initiative,attack:grant.attack,dc:grant.dc,
      traits:{darkvision:60,immune,resist,conditionImmunities,multi:Math.floor(rank/2),...extra}};
    return {...data,pin:createHash('sha256').update(JSON.stringify(data)).digest('hex')};
  }
  const def={id,level,source,page,spirit:species,material,copper,feet,
    branches(o){request(o.rank,o.form);return [{count:1}]},
    extra(s,o){
      const profile=choice(s.summonSheets,o.profile);
      const grant=s.casters[o.actor]?.grants.find(g=>g.id===id&&g.rank===o.rank&&g.mode==='slot'&&
        g.attack===profile.attack&&g.dc===profile.dc);
      check(grant&&o.rosterApproved===true&&profile.receipt===o.receipt&&equal(profile,
        sheet(grant,{rank:o.rank,form:o.form,approved:true,receipt:o.receipt})));
      const extra={profile:o.profile,variant:o.form,receipt:profile.receipt};
      if(type==='dragon'){
        check(profile.traits.resist.includes(o.shared));
        extra.shared=o.shared;
      }else check(!Object.hasOwn(o,'shared'));
      return extra;
    }
  };
  function handler(lookup){
    const base=build(def).handler(lookup);
    function finish(before,after,scene,result,draw){
      const s=base.finish(before,after,scene,result,draw);
      const g=s.summons?.[s.last.local?.group];
      check(g?.spell===id&&g.members.length===1);
      const body=s.units[g.members[0]],profile=choice(s.summonSheets,g.profile);
      check(body.pin===profile.pin);
      Object.assign(body,structuredClone(profile.traits));
      return s;
    }
    return Object.freeze({...base,finish});
  }
  function attacks(s,e){
    const g=group(s,e),body=member(s,g,e.target);
    check(g.spell===id&&body.form===g.variant&&body.hp>0);
    return {count:body.multi,attack:body.spellAttack,dc:body.spellDC,
      ...structuredClone(body.strike)};
  }
  return Object.freeze({id,level,request,sheet,handler,attacks,forms:Object.freeze(forms.slice())});
}
function resist(s,actor){
  const kinds=new Set();
  for(const g of Object.values(s.summons??{})){
    if(g.spell!=='summon-draconic-spirit'||g.caster!==actor||!g.shared||s.clock>=g.until)continue;
    const u=s.units[g.members[0]];
    if(u?.hp>0&&!u.dead&&s.effects.some(e=>e.spell===g.spell&&e.instance===g.instance&&
      e.caster===actor&&!e.suppressed&&e.concentration&&inTime(s,e)))kinds.add(g.shared);
  }
  return [...kinds];
}
module.exports={spirit,resist};
