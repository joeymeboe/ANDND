'use strict';
// Explicit field-only alternate casting routes for witnessed decisions.
// Ordinary (non-decision) ritual spells already use the measured reader.
const rituals=Object.freeze([
  'alarm','animal-messenger','augury','beast-sense','ceremony','commune','commune-with-nature',
  'comprehend-languages','contact-other-plane','detect-poison-and-disease','divination',
  'drawmijs-instant-summons','find-familiar','forbiddance','gentle-repose','identify','illusory-script',
  'leomunds-tiny-hut','locate-animals-or-plants','magic-mouth','meld-into-stone','phantom-steed',
  'purify-food-and-drink','rarys-telepathic-bond','silence','skywrite','speak-with-animals',
  'tensers-floating-disk','unseen-servant','wristpocket'
]);
const ids=Object.freeze([...rituals,'plant-growth']);
function mode(id){return rituals.includes(id)?'ritual':id==='plant-growth'?'slot':null}
function accepts(row,record){
  if(row.id==='plant-growth')return row.casting.length===2&&record.use==='enrichment'&&
    record.calendarReviewed===true&&Number.isSafeInteger(record.yearEnds)&&
    (record.exclude===undefined||Array.isArray(record.exclude)&&!record.exclude.length);
  return rituals.includes(row.id)&&row.tags.includes('ritual')&&row.casting.length===1;
}
module.exports=Object.freeze({ids,rituals,mode,accepts});
