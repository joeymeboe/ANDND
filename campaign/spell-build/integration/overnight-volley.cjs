'use strict';
// Optional host adapter. Settlement and pricing remain external, including
// non-refundable charges on an interrupted cast. No mutation on lookup.
const {isDeepStrictEqual:equal}=require('node:util');
const {check,stamp}=require('../../spell-rulings/host.cjs');
const id='jims-magic-missile';
function create(library,geometryFor,rank,approvedFor,royaltyFor){
  check(Number.isInteger(rank)&&rank>=2&&rank<=7&&typeof approvedFor==='function'&&typeof royaltyFor==='function');
  return require('./overnight-dispatch.cjs').create(library,geometryFor,[id],{approvedFor(s,k,name){
    if(name!==id||s.turn.active!==k)return [];
    const items=approvedFor(s,k,name);
    if(!Array.isArray(items)||items.length!==1)return [];
    const row=items[0]?.record;
    if(!row||row.actor!==k||row.spell!==id||row.rank!==rank||row.reviewed!==true||
      row.revision!==s.revision||row.stamp!==s.sceneStamp||row.place!==s.units[k].place||
      !Array.isArray(row.subjects)||row.subjects.length!==rank+2)return [];
    const proof=royaltyFor(s,k,name,rank),r=proof?.royalty;
    if(!r||proof.stamp!==s.sceneStamp||proof.revision!==s.revision||proof.place!==row.place||
      proof.context!==s.context||!equal(proof.subjects,row.subjects)||
      !stamp(r.receipt)||r.actor!==k||r.spell!==name||r.rank!==rank||r.settled!==true||r.reviewed!==true||
      !Number.isSafeInteger(r.copper)||r.copper<=0||s.missileReceipts?.includes(r.receipt)||!equal(row.royalty,r))return [];
    return items;
  }});
}
module.exports={create};
