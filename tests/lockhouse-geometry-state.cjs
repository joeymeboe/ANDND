// Replay real commands from a new public game. Never patch a saved outcome.
'use strict';
const assert=require('node:assert/strict');
const doc=require('../campaign/lockhouse-map.json');
const {Square:S}=require('../campaign/game-runtime.cjs');
const apply=(s,...commands)=>commands.reduce((state,c)=>S.step(doc,state,c),s);
const tactic=(actorId,aim)=>({kind:'tactic',actorId,intent:{kind:'act',aim}});
const missile=tactic('hero',{action:'magic-missile',slot:3,targets:['guardian']});
const pass=id=>({kind:'passage',id}),finish={kind:'finish'};
const fresh=S.create(doc,31,'wizard');
const quay=apply(fresh,{kind:'engage'},missile,tactic('hero',{action:'end'}),tactic('ally',{action:'end'}),
  {kind:'tactic',actorId:'guardian',intent:{kind:'auto'}},missile);
assert.equal(quay.outcome,'victory');
const works=apply(quay,pass('enter'),finish);
const carried=apply(works,{kind:'take'},finish);
assert.equal(carried.itemOwner,'hero');
const loft=apply(carried,pass('ascend'),finish);
assert.equal(loft.floor,'loft');
module.exports={doc,fresh,quay,works,carried,loft};
