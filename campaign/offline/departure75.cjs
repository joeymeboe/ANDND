'use strict';
// A read-only projection from the verified journal. Keep seeds, command
// history, maps, encounters, private event rows and unresolved facts local.
const {Characters:C}=require('../game-runtime.cjs');
const {sources}=require('../dm-house-sources43.cjs');
const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]));
const traveler=['status','prepared','equipment','light','bound','rested','inspired','exhaustion','immune',
 'strain','drain','injured','spentGrant','emerged','jimPaid','blessedVials','fallen','psychicFocus',
 'barbsUntil','bardUse','blinded','script','classBoost','comprehendUntil','deafened','disguise','fate',
 'moonUntil','resonance','nextBlackjack','silenced','snuffedFlame','tidesReady','useInspiration'];
function profile(sheet){
 const result=C.profile(sheet);
 if((sheet.pugilist?.exhaustion??sheet.cardFatigue??0)<4)return result;
 // Exhaustion rounds down. Doubling the current maximum would lose the
 // odd point forever. Rebuild on a temporary sheet, preserving the wound.
 const rested=structuredClone(sheet);
 C.creator2.setFatigue(rested,0);
 return {...result,fullMaxHp:C.profile(rested).maxHp};
}
module.exports={profile};
