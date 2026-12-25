// A verified House departure is immutable. The active expedition uses a
// separate projection. Never call creator defaults, prepare(), rest() or
// advance() here, including during replay of a one-survivor departure.
const HouseParty75=(()=>{
 'use strict';
 const copy=v=>JSON.parse(JSON.stringify(v));
 const count=n=>Number.isSafeInteger(n)&&n>=0;
 function check(ok){if(!ok)throw Error('Invalid Death House departure')}
 
})();
if(typeof module!=='undefined')module.exports=HouseParty75;
