'use strict';
const {check,keyOf,token}=require('./validate.cjs');
const {coverage}=require('./spells.cjs');
const totals=()=>({template:0,native:0,custom:0,held:0});
const empty=()=>Object.create(null);
function group(table,field,route){
  const counts=table[field]??=totals();
  counts[route]++;
}
function audit({rows,gaps}){
  const routes=totals(),kinds=empty(),holdReasons=empty(),sources=empty();
  const limits=[],held=[],restricted=[];
  const spells=coverage(rows);
  for(const r of rows){
    const {kind,route,source,data}=r,k=keyOf(r);
    const branch=kinds[kind]??={total:0,routes:totals(),byRevision:empty(),byLevel:empty(),
      byBook:empty(),children:0,partial:0};
    branch.total++;
    if(r.parent!==null)branch.children++;
    routes[route]++;
    branch.routes[route]++;
    group(branch.byRevision,r.revision,route);
    group(branch.byBook,data.book??source.locator,route);
    const digest=sources[source.locator]??=source.digest;
    check(digest===source.digest,'conflicting source pins at '+source.locator);
    if(route==='held')held.push(k);
    else if(r.holds.length){branch.partial++;restricted.push(k)}
    for(const reason of r.holds)(holdReasons[reason]??=[]).push(k);
    if(data.levels||data.heldLevels||data.minLevel)
      limits.push({...k,levels:data.levels??null,heldLevels:data.heldLevels??[],minLevel:data.minLevel??null});
    // A level is only a possible preview. An unavailable level remains held
    // even for records which have a working adapter at other levels.
    for(let level=1;level<=20;level++){
      const unavailable=data.levels&&!data.levels.includes(level)||
        data.heldLevels?.includes(level)||level<(data.minLevel??1);
      group(branch.byLevel,level,unavailable?'held':route);
    }
    if(data.replacement){
      check(rows.some(t=>token(t)===token({...k,revision:data.replacement})),'missing prior revision '+r.id);
    }
  }
  return {total:rows.length,routes,kinds,spells,sources,gaps,held,restricted,limits,holdReasons};
}
module.exports={audit};
