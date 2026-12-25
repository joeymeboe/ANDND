'use strict';
const {p}=require('./scenes.cjs');
function grid(rows){
  const cells=rows.flat(),links=[];
  function connect(a,b,walk=true,spread=true){
    for(const [from,to] of [[a,b],[b,a]])links.push({from,to,walk,spread,feet:5});
  }
  for(const row of rows)for(let i=1;i<row.length;i++)connect(row[i-1],row[i]);
  return {cells,links,connect};
}
const rail=(n,r=0,z=0,q=0)=>Array.from({length:n},(_,i)=>p(q+i,r,z));
module.exports={grid,rail,p};
