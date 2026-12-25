'use strict';
const {Square:S,AreaStore:V,Area:A,DMTactics:T}=require('./game-runtime.cjs');
const {check}=require('./rules-expansion/record.cjs');
const {forcedLimit}=require('./dm-capacity40.cjs');
function encounter(area){
  const {map,at,label}=area.encounter;
  // Square remembers one validated state per map. Keep the independent
  // verifier on its own identical, immutable map so the writer advancing
  // to N+1 does not evict the verifier's N. Square still compares the full
  // document and board, and rebuilds on an intervening branch or play.
  const auditMap=A.freeze(structuredClone(map));
  const auditArea=A.freeze({...area,encounter:{...area.encounter,map:auditMap}});
  check(A.canonical(auditArea)===A.canonical(area));
  throw Error('Retired encounter projection');
}
module.exports={encounter};
