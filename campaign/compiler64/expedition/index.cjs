'use strict';
const {pin}=require('../verify.cjs');
const adjacent=([x,y])=>[[x-1,y],[x+1,y],[x,y-1],[x,y+1]];
// Validate a glyph-compiled room graph, including return landings, tactical
// starts and interactions. Run offline for each pack before bundling.
function verify(pack,{handlers,gates,lines,required={}}={}){
  const {start,areas,encounters}=pack,seen=new Set(),queue=[start];
  const assert=(ok,why)=>{if(!ok)throw Error(why)};
  assert(areas[start]?.spawn.length===2,'Start pair');
  for(const id of queue){
    if(seen.has(id))continue;
    seen.add(id);
    const {grid,props,spawn,positions,line}=areas[id];
    assert(line>0&&(!lines||lines[line-1]?.trim()),id+' citation');
    assert(grid.every(r=>r.length===grid[0].length&&/^[.# ]+$/.test(r)),id+' mask');
    const at=([x,y])=>grid[y]?.[x], floor=new Set(),starts=[...spawn,...positions];
    assert(new Set(starts.map(String)).size===starts.length,id+' overlapping starts');
    const components=Object.values(pack.components||{}).filter(c=>c.area===id);
    const extra=components.reduce((n,c)=>n+(c.extra||0),0);
    assert(positions.length>=(encounters[id]?.[1]||0)+extra,id+' tactical starts');
    const row=grid.findIndex(r=>r.includes('.')),walk=[[grid[row].indexOf('.'),row]];
    for(const xy of walk){
      if(floor.has(String(xy)))continue;
      floor.add(String(xy));
      walk.push(...adjacent(xy).filter(a=>at(a)==='.'));
    }
    assert(floor.size===grid.join('').split('.').length-1&&starts.every(a=>floor.has(String(a))),id+' disconnected');
    assert(new Set(props.map(p=>p.id)).size===props.length&&new Set(props.map(p=>String(p.at))).size===props.length,id+' overlap');
    for(const p of props){
      assert(at(p.at)==='#'&&adjacent(p.at).some(a=>floor.has(String(a))),id+' unreachable '+p.id);
      if(p.gate&&gates)assert(gates.includes(p.gate),id+' unknown gate');
      if(p.to){
        assert(areas[p.to]?.props.filter(b=>b.to===id&&b.gate===p.gate).length===1,id+' reverse '+p.to);
        queue.push(p.to);
      }else if(handlers)assert(handlers.includes(p.base),id+' unbound '+p.base);
    }
    for(const key of required[id]||[])assert(props.some(p=>p.id===key),id+' missing '+key);
  }
  for(const c of Object.values(pack.components||{})){
    assert(areas[c.area]?.props.some(p=>p.base===c.base),c.kind+' missing anchor');
    assert(c.line>0&&(!lines||lines[c.line-1]?.trim()),c.kind+' citation');
    switch(c.kind){
      case 'measure':assert(c.capacities.length===2&&c.capacities.every(n=>Number.isInteger(n)&&n>0)&&
        c.goal>0&&c.goal<=Math.max(...c.capacities)&&areas[c.area].props.some(p=>p.gate===c.opens),'measure');break;
      case 'recipe':assert(c.tools.length&&c.cost>0&&c.seconds>0&&Object.keys(c.products).length,'recipe');break;
      case 'ignition':assert(c.damage.length===2&&c.damage.every(n=>n>0)&&c.trapDie>1&&c.dc>0,'ignition');break;
      case 'disturb':assert(encounters[c.area]&&Number.isInteger(c.extra)&&c.extra>=0,'encounter');break;
      case 'cache':assert(c.die>0&&c.count>0,'cache');break;
      default:throw Error('Unsupported component '+c.kind);
    }
  }
  assert([...Object.keys(areas),...Object.keys(required),...Object.keys(encounters)].every(id=>seen.has(id)),'unreachable area');
  return {revision:pin(pack),areas:seen.size,props:Object.values(areas).reduce((n,a)=>n+a.props.length,0)};
}
module.exports={verify};
