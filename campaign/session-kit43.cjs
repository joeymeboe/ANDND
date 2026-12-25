'use strict';
const {check}=require('./rules-expansion/record.cjs');
// The house debits supplies by type, not by container. Show a single total
// for loose items and pack contents, without inferring a container order.
// Found supplies have a different owner ledger and are never included here.
const types=['torch','candle','oil','water','holy-water','lead-based-ink'];
function waterskins(rows){
  return rows.reduce((count,item)=>count+item.quantity*(item.type==='water'?
    1:item.contents?.find(c=>c.type==='water')?.quantity||0),0);
}
function account(rows,equipment){
  const supplies=[],loose=new Set();
  let spent=0;
  if(!equipment)return {supplies,loose,spent};
  for(const type of equipment['silver-25']!==undefined?[...types,'silver-25','vial']:types){
    let initial=0,unit;
    for(const row of rows){
      const part=row.type===type?row:row.contents?.find(i=>i.type===type);
      if(!part)continue;
      if(part===row)loose.add(row.id);
      if(unit)check(part.weightHundredths===unit.weightHundredths);
      unit=part;
      initial+=row.quantity*(part===row?1:part.quantity);
    }
    if(!unit)continue;
    const count=equipment[type];
    check(Number.isSafeInteger(count)&&count>=0&&count<=initial);
    supplies.push(unit.name+' × '+count+' / '+initial);
    // Preserve the empty container. Four pints per skin, rounded to a
    // pound each under the 2014 equipment convention.
    // https://rpg.stackexchange.com/questions/98657/
    spent+=(initial-count)*(type==='water'?400:unit.weightHundredths??0);
  }
  return {supplies,loose,spent};
}
module.exports={account,waterskins};
