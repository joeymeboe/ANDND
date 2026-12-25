'use strict';
// Desktop only. A caller must first authorize the entire slice for one observer.
// Neither the register nor a list of visited cells is a drawing instruction.
const {inSquares,unitsPerSquare:U}=require('../../placement/coordinates.cjs');
const check=ok=>{if(!ok)throw new RangeError('Room shell unavailable')};
const finite=Number.isFinite;
const list=(a,max,min=0)=>Array.isArray(a)&&a.length>=min&&a.length<=max;
function keys(o,names){
  check(o&&Object.getPrototypeOf(o)===Object.prototype&&
    Object.keys(o).every(k=>names.includes(k))&&names.every(k=>Object.hasOwn(o,k)));
}
function xy(p){
  check(list(p,2,2)&&p.every(x=>finite(x)&&Math.abs(x)<=512*U));
  return inSquares([...p,0]).slice(0,2);
}
function segment(pair){
  check(list(pair,2,2));
  const [[x,y],[u,v]]=pair.map(xy);
  check((x===u)!==(y===v));
  const len=Math.abs(u-x)+Math.abs(v-y),dx=Math.sign(u-x),dy=Math.sign(v-y);
  return {x,y,u,v,dx,dy,len,nx:-dy,ny:dx};
}
function id(pair){return pair.flat().join(',')}

function floor(loops){
  check(list(loops,64,1));
  const outline=new Map(),vertices=new Set(),ys=new Set();
  for(const loop of loops){
    check(list(loop,1024,4));
    for(const [i,p] of loop.entries()){
      const pair=[p,loop[(i+1)%loop.length]],s=segment(pair);
      check(p.every(Number.isSafeInteger)&&!vertices.has(p.join(',')));
      vertices.add(p.join(','));ys.add(s.y);outline.set(id(pair),s);
    }
  }
  // Clockwise outer rings and reversed holes, split at every change in span.
  // Never fill the bounding box or extrude a cut face into an unseen cell.
  const edges=[...outline.values()],cuts=[...ys].sort((a,b)=>a-b),bands=[];
  check(edges.length<=2048);
  let area=0;
  for(let i=1;i<cuts.length;i++){
    const y0=cuts[i-1],y1=cuts[i];
    const sides=edges.filter(s=>s.dy&&Math.min(s.y,s.v)<=y0&&Math.max(s.y,s.v)>=y1)
      .sort((a,b)=>a.x-b.x);
    check(sides.length%2===0);
    for(let j=0;j<sides.length;j+=2){
      const a=sides[j],b=sides[j+1];
      check(a.dy===-1&&b.dy===1&&b.x>a.x&&(j===0||a.x>sides[j-1].x));
      bands.push({x0:a.x,x1:b.x,y0,y1});
      area+=(b.x-a.x)*(y1-y0);
    }
  }
  check(area>0&&area<=1024&&bands.length<=4096);
  const contains=([x,y])=>bands.some(b=>x>=b.x0&&x<=b.x1&&y>=b.y0&&y<=b.y1);
  // Horizontal runs cannot overlap, backtrack or cross a vertical edge.
  for(const h of edges.filter(s=>s.dx)){
    const a=Math.min(h.x,h.u),b=Math.max(h.x,h.u);
    for(const t of edges){
      if(t.dy)check(t.x<=a||t.x>=b||h.y<Math.min(t.y,t.v)||h.y>Math.max(t.y,t.v));
      else if(h!==t&&t.y===h.y)check(Math.max(t.x,t.u)<=a||Math.min(t.x,t.u)>=b);
    }
    const x=(a+b)*.5;
    check(contains([x,h.y+.001*h.ny])&&!contains([x,h.y-.001*h.ny]));
  }
  return {outline,edges,bands,contains};
}

function read(input,palette){
  const fields=['version','loops','walls','partitions','openings','lights','pieces'];
  const finish=Object.hasOwn(input,'finish')?input.finish:null;
  if(Object.hasOwn(input,'finish')){
    check(finish==='stone'||finish==='earth');fields.push('finish');
  }
  const bearing=Object.hasOwn(input,'bearing')?input.bearing:'south';
  if(Object.hasOwn(input,'bearing')){
    check(['north','east','west','northwest','northeast','southwest','southeast'].includes(bearing));fields.push('bearing');
  }
  keys(input,fields);
  const {version,loops,walls,partitions,openings,lights,pieces}=input;
  check(version===1&&list(walls,2048)&&list(partitions,256)&&list(openings,64)&&
    list(lights,32)&&list(pieces,512));
  const {outline,edges,bands,contains}=floor(loops);
  const approved=new Map();
  for(const edge of walls){
    segment(edge);
    const k=id(edge);
    check(outline.has(k)&&!approved.has(k));
    approved.set(k,outline.get(k));
  }
  for(const edge of partitions){
    const s=segment(edge),k=id(edge);
    check(!approved.has(k)&&!approved.has(id([...edge].reverse())));
    for(let i=0;i<s.len;i+=.1){
      const x=s.x+s.dx*(i+.05),y=s.y+s.dy*(i+.05);
      for(const d of [-.001,.001])check(contains([x+s.nx*d,y+s.ny*d]));
    }
    approved.set(k,{...s,partition:true});
  }
  for(const o of openings){
    keys(o,['edge','center','span']);
    segment(o.edge);
    const wall=approved.get(id(o.edge)),[x,y]=xy(o.center);
    check(wall&&!wall.cut&&finite(o.span)&&o.span>=1);
    const {x:a,y:b,dx,dy,len}=wall,at=(x-a)*dx+(y-b)*dy,r=o.span/(2*U);
    check(Math.abs((x-a)*dy-(y-b)*dx)<1e-7&&at>=r&&at+r<=len+1e-7);
    wall.cut=[at-r,Math.min(len,at+r)];
  }
  function point(p){
    const v=inSquares(p);
    check(contains(v)&&v[2]>=0&&v[2]<=1.8);
    return v;
  }
  const lamps=lights.map(l=>{
    keys(l,['at','tone','radius']);
    check(['amber','moon'].includes(l.tone)&&finite(l.radius)&&l.radius>0&&l.radius<=100);
    return {at:point(l.at),warm:l.tone==='amber',radius:l.radius/U};
  });
  const faces=[],contacts=[];
  for(const p of pieces){
    keys(p,['faces']);
    check(list(p.faces,50000,1)&&p.faces.length+faces.length<=150000);
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(const f of p.faces){
      keys(f,['points','material']);
      check(list(f.points,3,3)&&typeof f.material==='string'&&Object.hasOwn(palette,f.material));
      const points=f.points.map(point);
      faces.push({points,material:f.material,kind:'piece'});
      for(const [x,y,z] of points)if(z<.005){
        left=Math.min(x,left);right=Math.max(x,right);
        top=Math.min(y,top);bottom=Math.max(y,bottom);
      }
    }
    // Elevated pieces do not cast spurious floor contact shadows.
    if(right>left&&bottom>top)contacts.push({left,right,top,bottom});
  }
  return {stone:finish==='stone',earth:finish==='earth',bearing,edges,bands,contains,walls:[...approved.values()],lamps,faces,contacts};
}
module.exports={read,check};
