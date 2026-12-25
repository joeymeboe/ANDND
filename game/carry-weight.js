// All loads and limits here are hundredths of a pound. The creator has
// already counted coins and full packs including their measured contents.
const CarryWeight=(()=>{
 'use strict';
 function measure(load,base,mode='standard',unknown=false){
   if(!Number.isSafeInteger(load)||load<0||!Number.isSafeInteger(base)||base<=0||
     !['standard','increased','unlimited'].includes(mode))throw Error('Invalid carry calculation.');
   const limit=mode==='unlimited'?null:base*(mode==='increased'?2:1);
   if(limit!==null&&!Number.isSafeInteger(limit))throw Error('Invalid capacity.');
   return {mode,load,base,limit,unknown:!!unknown,over:limit!==null&&load>limit};
 }
 function incomplete(rows){
   return rows.some(i=>i.weightHundredths===null||i.contents&&incomplete(i.contents));
 }
 function creation(sheet,values={}){
   return measure(sheet.profile.loadHundredths,sheet.actor.scores.str*1500,values.carry,
     incomplete(sheet.actor.inventory));
 }
 function format(row){
   const load=(row.unknown?'At least ':'')+row.load/100+' lb';
   const cap=row.limit===null?'Unlimited':row.limit/100+' lb'+(row.mode==='increased'?' (2×)':'');
   return load+' / '+cap+(row.unknown?' · Unweighed items':'')+
     (row.over?' · Over capacity by '+(row.unknown?'at least ':'')+(row.load-row.limit)/100+' lb':'');
 }
 function permits(before,after){
   return !after.over||after.load<=before.load;
 }
 return Object.freeze({measure,creation,format,permits,incomplete});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=CarryWeight;
