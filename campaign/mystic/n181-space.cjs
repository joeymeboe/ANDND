'use strict';
const {check,fields,integer}=require('../rules-expansion/record.cjs');
const {point,pos,same,vacant}=require('./n147-footprint.cjs');
const G=require('../spell-world/geometry.cjs');
function move(s,o,layout,view,limit,straight){
  const v=s.units[o.target],room=layout.rooms.find(r=>r.id===v.place);
  check(o.pathApproved===true&&Array.isArray(o.path)&&integer(o.path.length,1,limit/5));
  const graph=G.graph({cells:room.cells.map(c=>c.position),links:room.links??[]});
  const points=[],delta=(a,b)=>[b.q-a.q,b.r-a.r,(b.z??0)-(a.z??0)];
  let from=v.position,dir;
  for(const c of o.path){
    fields(c,['q','r'],['z']);
    check(point(c)&&view.empty.some(p=>same(p,c))&&!points.some(p=>same(p,c)));
    const edge=graph.edge(from,c);
    check(edge?.walk&&edge.feet===5&&G.distance(from,c)===5);
    const d=delta(from,c);
    if(straight){
      if(dir)check(dir.every((n,i)=>d[i]===n));
      check(!d[2]||v.airborne===true||v.underwater===true);dir=d;
    }else check(!d[2]);
    points.push(pos(c));from=c;
  }
  return points;
}
function hand(s,o,layout,view,spec,limit){
  const v=s.units[o.target];
  check(view.objects.includes(o.target)&&v.kind==='object'&&v.simple===true&&!v.wornBy&&!v.heldBy&&!v.carriedBy&&
    !v.locked&&!v.trapped&&!v.concealed&&!v.hidden&&!v.suspended&&integer(v.weightHundredths,0,spec.maxLb*100));
  // Only a reviewed, harmless vertical lift. The floor below stays
  // reserved. Neither geometry nor a lift authorizes a trap or impact.
  if(o.operation==='lift'){
    check(v.loose===true&&v.harmlessFall===true&&o.fallApproved===true&&o.pathApproved===true&&
      o.grounded===undefined&&Array.isArray(o.path)&&integer(o.path.length,1,limit/5));
    const room=layout.rooms.find(r=>r.id===v.place);
    const graph=G.graph({cells:room.cells.map(c=>c.position),links:room.links??[]});
    const landing=pos(v.position),path=[];
    let from=landing;
    for(const c of o.path){
      fields(c,['q','r','z']);
      check(point(c)&&c.q===from.q&&c.r===from.r&&c.z===(from.z??0)+1&&
        view.empty.some(p=>same(p,c))&&graph.edge(from,c)?.spread&&graph.edge(c,from)?.spread);
      path.push(pos(c));from=c;
    }
    return {choice:{operation:'lift',path,landing},apply(){
      v.position=path.at(-1);v.suspended=true;return {lifted:true};
    }};
  }
  check(o.fallApproved===undefined);
  if(o.operation==='move'){
    check(v.loose===true&&o.grounded===true);
    const path=move(s,o,layout,view,limit,false);
    return {choice:{operation:'move',path},apply(){
      v.position=path.at(-1);return {moved:path};
    }};
  }
  check(['open','close'].includes(o.operation)&&o.path===undefined&&o.pathApproved===undefined&&o.grounded===undefined&&
    v.empty===true&&typeof v.open==='boolean'&&v.open!==(o.operation==='open')&&!v.passage);
  return {choice:{operation:o.operation},apply(){v.open=!v.open;return {open:v.open}}};
}
function fall(s,row){
  const v=s.units[row.target];
  check(v.suspended===true&&v.place===row.place&&same(v.position,row.top)&&vacant(s,row.place,row.landing));
  v.position=row.landing;delete v.suspended;
}
function light(s,k,row,layout,placement){
  const u=s.units[k],center=s.units[row.owner],room=layout.rooms.find(r=>r.id===u.place);
  if(!room||center.place!==u.place||!point(center.position))return [];
  const seen=placement.footprint(s,k,10000);
  if(!seen||!seen.cells.some(c=>same(c,center.position))||
    (k!==row.owner&&!seen.creatures.includes(row.owner)))return [];
  const graph=G.graph({cells:room.cells.map(c=>c.position),links:room.links??[]});
  const bright=new Set(graph.burst(center.position,row.bright).map(G.key));
  return graph.burst(center.position,row.bright+row.dimBeyond)
    .filter(c=>seen.cells.some(p=>same(p,c))).map(c=>({position:pos(c),light:bright.has(G.key(c))?'bright':'dim',color:row.color}));
}
module.exports={move,hand,light,fall};
