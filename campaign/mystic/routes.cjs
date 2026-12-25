'use strict';
// N17.1. Narrow adjudications over the existing v1 source, never an edit to
// the learning inventory. Keys are the original review IDs, including the
// one spell dependency which has since acquired a registered handler.
const M=require('../character-build/mystic/index.cjs');
const decisions={
  'shadow-beasts':'Two measured, visible, unoccupied cells and combat initiative. Summon and dismissal only. Native monster turns still required.',
  'exp-a-new-face':'One paid activation, separate reviewed Disguise Self actions until completed long rest.',
  'exp-hibernate':'Only a host-approved allied native short rest. One receipt per recipient until that recipient completes a long rest.',
  'exp-vitality-transfer':'Willing, positive exact integer exchange only. Fractional and zero outcomes stay held.',
  'exp-turn-the-tables':'Pending plain hit or failed save with named attacker only. No anonymous save, resolved hit or modified roll.',
  'exp-penitence':'Single marked damage source. Simultaneous, self or recursively marked feedback stays held.',
  'exp-provoke':'Only the unambiguous one-point tier, resolved against a named creature. Higher prices held.',
  'exp-regrowth':'Only while acid and fire are excluded by witnessed history. Any ambiguity at a healing tick holds that event.',
  'exp-energy-drain':'One paid tier. Repeat only the original tier and creature under the same active concentration, without a fresh purchase or duration.',
  'exp-bestow-luck':'One temporary 2014 feat, no existing Lucky or stacking. Pending plain d20 only. Opposed luck and advantage are held.',
  'exp-toxic-spines':'Poisoned-condition immunity required. Delayed poison damage still resolved independently.',
  'exp-breath-of-the-bronze-dragon':'One isolated creature, certified absence of secondary targets. No bounce selection or invented radius.',
  'exp-elegy':'Level 5 only with a supported five-point result. No lower-limit exemption or speculative mappings.'
};
function review(){
  const rows=M.powers.tiers.filter(t=>t.levels[4].length&&(t.holds.length||t.mode==='exp-a-new-face'));
  return rows.map(t=>({id:t.power+'/'+t.mode,levels:t.levels,prior:t.holds.length?t.holds:['Unbound spell dependency disguise-self'],
    status:decisions[t.mode]?'bounded':'held',decision:decisions[t.mode]??null}));
}
const results={
  'mend-wounds':'psionic-restoration','corrosive-touch':'corrosive-metabolism',
  'exp-soul-harvest':'exp-soul-reaper','exp-exaltation':'exp-mantle-of-pride'
};
function nested(mode,level){
  if(!Object.hasOwn(results,mode))return null;
  const id=results[mode];
  if(!id||level!==5)return null;
  const item=M.powers.disciplines.find(d=>d.id===id).modes.find(m=>m.id===mode);
  if(!item.costs.includes(5)||item.holds.length||item.concentration)return null;
  return {id,mode,cost:5,timing:'bonus',kind:'grant',info:require('../character-build/mystic/ua-powers/index.cjs').scale(item,5,level)};
}
module.exports={review,nested,bounded:mode=>Object.hasOwn(decisions,mode)};
