'use strict';
const {measure,project,at,xy,key,edge,neighbors}=require('./measure.cjs');
const {createHash}=require('node:crypto');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const set=points=>new Set(points.map(key));
const points=plan=>plan.floors.flatMap(f=>f.rows.flatMap((r,y)=>[...r].flatMap((c,x)=>c==='.'?[[f.id,y,x]]:[])));

function travel(walkable,cuts,links,start,keys){
  const free=set(walkable),arcs=new Map();
  const add=(a,b,requires)=>{
    if(keys&&requires.some(token=>!keys.includes(token)))return;
    if(!arcs.has(key(a)))arcs.set(key(a),[]);
    arcs.get(key(a)).push(b);
  };
  for(const l of links){
    add(l.a,l.b,l.requires);
    if(!l.oneWay)add(l.b,l.a,l.reverseRequires);
  }
  const reached=new Map();
  if(free.has(key(start)))reached.set(key(start),start);
  for(const [k,p] of reached){
    const plain=neighbors(p).filter(n=>!cuts.has(edge(n,p)));
    for(const n of plain.concat(arcs.get(k)??[]))
      if(free.has(key(n)))reached.set(key(n),n);
  }
  return reached;
}
function reachable(result,keys=[],start=result.plan.entry){
  return [...travel(result.walkable,new Set(result.cuts),result.links,start,keys).values()];
}
function crop(sheet,cells){
  const w=sheet.rows[0].length,h=sheet.rows.length;
  const x=cells.map(c=>c[0]),y=cells.map(c=>c[1]);
  const rect=[Math.max(0,Math.min(...x)-1),Math.max(0,Math.min(...y)-1),
    Math.min(w,Math.max(...x)+2),Math.min(h,Math.max(...y)+2)];
  const [a,b,c,d]=rect,g=sheet.calibration.grid;
  return {rect,rows:sheet.rows.slice(b,d).map(r=>r.slice(a,c)),
    pixels:g?[[a,b],[a,d],[c,d],[c,b]].map(p=>project(g,p)):null};
}
function reconcile(source,options={}){
  const m=measure(source,options);
  const {plan,holds,sheets,links,props,cuts}=m;
  const changes=[],candidates=[],layers=options.layers??{};
  const reserved=set([plan.entry,...plan.sealed??[],...(plan.occupants??[]).map(o=>o.at),
    ...(plan.actions??[]).filter(a=>a.at).map(a=>a.at),...(plan.stairs??[]).map(s=>s.at),
    ...(plan.doors??[]).flatMap(d=>[d.a,d.b])]);
  for(const l of links){
    const gate=options.access?.[l.id];
    for(const field of ['requires','reverseRequires']){
      const req=gate?.[field]??[];
      l[field]=[...new Set([...l[field],...req])];
    }
  }
  const original=points(plan),initial=set(original);
  const blocked=props.filter(p=>p.solid).flatMap(p=>p.cells.map(c=>at(p.floor,c)));
  const known=set(blocked);
  for(const f of plan.floors){
    const floor=f.id,l=layers[floor]??{},sheet=sheets[floor],e=l.evidence;
    if(e&&(!e.coveragePct||!e.centerPct||!e.conflictPct))
      holds.push({floor,reason:'incomplete surface evidence'});
    const wall=set(sheet.wall),outside=set(sheet.void),paint=set(sheet.floor),support=set(l.support??[]);
    for(const {a,b} of l.observedDoors??[]){
      const k=edge(at(floor,a),at(floor,b));
      if(links.some(l=>edge(l.a,l.b)===k))continue;
      cuts.add(k);
      if(!holds.some(h=>h.floor===floor&&h.reason==='unconfirmed door'&&edge(...h.cells.map(p=>at(floor,p)))===k))
        holds.push({floor,reason:'unconfirmed door',cells:[a,b]});
    }
    for(const [y,row] of f.rows.entries())for(const [x,before] of [...row].entries()){
      const c=[x,y],cells=[c],p=at(floor,c),k=key(c);
      const hard=wall.has(k)||outside.has(k);
      const weak=e&&before==='.'&&!support.has(k)&&(
        (e.coveragePct?.[y]?.[x]<55&&e.centerPct?.[y]?.[x]<75&&e.conflictPct?.[y]?.[x]>=30)||
        (e.disputedCenter?.[y]?.[x]===true&&e.centerPct?.[y]?.[x]<60));
      if(hard&&paint.has(k)||wall.has(k)&&outside.has(k))
        holds.push({floor,cells,reason:'contradictory surface'});
      const after=hard||weak&&!paint.has(k)?'#':paint.has(k)?'.':before;
      if(before===after)continue;
      const reason=hard?'solid or void':after==='#'?'weak outline and material conflict':'measured gap';
      const edit={floor,cells,before,after,reason};
      candidates.push(edit);
      if(reserved.has(key(p))||known.has(key(p))||after==='.'&&cuts.size&&neighbors(p).some(n=>cuts.has(edge(p,n)))){
        holds.push({floor,cells,reason:'protected surface conflict'});continue;
      }
      if(after==='.'){
        // A new cell must not bridge components separated by a wall or a gate.
        const current=points(plan).filter(v=>!known.has(key(v))),free=set(current);
        const exits=neighbors(p).filter(n=>free.has(key(n)));
        if(!exits.length||exits.some(n=>!travel(current,cuts,[],exits[0],[]).has(key(n)))){
          holds.push({floor,cells,reason:'unsupported shortcut'});continue;
        }
      }
      if(!hard&&after==='#')holds.push({floor,cells,reason:'verify weak outline exclusion'});
      f.rows[y]=f.rows[y].slice(0,x)+after+f.rows[y].slice(x+1);
      changes.push(edit);
    }
  }
  const surface=points(plan),base=set(surface);
  for(const l of links)if(!base.has(key(l.a))||!base.has(key(l.b)))
    holds.push({reason:'link outside floor',id:l.id});
  // A withheld door remains a partition in the compiler input as well.
  if(plan.doors||Object.values(layers).some(l=>l.observedDoors)){
    const accepted=new Set(links.map(l=>edge(l.a,l.b)));
    plan.doors=(plan.doors??[]).filter(d=>accepted.has(edge(d.a,d.b)));
    const walls=[];
    for(const a of surface)for(const b of neighbors(a)){
      const k=edge(a,b);
      if(key(a)<key(b)&&base.has(key(b))&&cuts.has(k)&&!accepted.has(k))walls.push({a,b});
    }
    plan.walls=walls;
  }
  function evaluate(){
    const occupied=new Set(),solids=new Set(),errors=[];
    for(const p of props)for(const cell of p.cells){
      const k=key(at(p.floor,cell));
      if(!base.has(k)||occupied.has(k)||reserved.has(k)&&(p.solid||p.inventory))errors.push(p.id);
      occupied.add(k);
      if(p.solid!==false)solids.add(k);
    }
    const walkable=surface.filter(p=>!solids.has(key(p)));
    const reach=travel(walkable,cuts,links,plan.entry,null);
    const isolated=new Set();
    for(const s of plan.sealed??[])for(const k of travel(walkable,cuts,links,s,null).keys())isolated.add(k);
    const missing=walkable.filter(p=>reach.has(key(p))===isolated.has(key(p)));
    for(const p of props.filter(p=>p.solid)){
      const approach=p.cells.map(c=>at(p.floor,c)).some(a=>neighbors(a).some(b=>reach.has(key(b))&&!cuts.has(edge(a,b))));
      if(!approach)errors.push(p.id);
    }
    for(const r of options.protected??[]){
      const test=travel(walkable,cuts,links,r.start??plan.entry,r.keys??[]);
      if(test.has(key(r.at))!==r.allowed)errors.push('protected route');
    }
    return {walkable,errors,missing,valid:!errors.length&&!missing.length&&reach.size>0};
  }
  for(const p of props){
    if(!evaluate().valid&&p.alternatives?.length){
      const before=p.cells,choices=[];
      for(const cells of p.alternatives){
        if(!cells.length||cells.length!==before.length||!cells.every(([x,y],i)=>
          x-cells[0][0]===before[i][0]-before[0][0]&&y-cells[0][1]===before[i][1]-before[0][1]))continue;
        p.cells=cells;
        const valid=evaluate().valid;
        const score=Math.abs(cells[0][0]-before[0][0])+Math.abs(cells[0][1]-before[0][1]);
        const alt={floor:p.floor,id:p.id,before,cells,valid,score};
        candidates.push(alt);
        if(valid)choices.push(alt);
      }
      p.cells=before;
      const winners=choices.filter(c=>c.score===Math.min(...choices.map(o=>o.score)));
      if(winners.length===1){
        p.cells=winners[0].cells;
        changes.push({...winners[0],reason:'restore approach or route'});
      }else holds.push({floor:p.floor,id:p.id,reason:winners.length?'tied repairs':'no supported repair',
        cells:before,alternatives:winners.map(o=>o.cells)});
    }
    if(p.inventory){
      const item=plan.inventory.find(i=>i.id===p.id),[[x,y]]=p.cells;
      item.zone=[y,x,y,x];
      delete item.alternatives;
    }else if(p.solid)for(const [x,y] of p.cells){
      const f=plan.floors.find(f=>f.id===p.floor),r=f.rows[y];
      if(r?.[x]==='.')f.rows[y]=r.slice(0,x)+'#'+r.slice(x+1);
    }
  }
  const {walkable,errors,missing}=evaluate();
  for(const id of new Set(errors))holds.push({reason:'collision or route conflict',id});
  for(const f of plan.floors){
    const cells=missing.filter(v=>v[0]===f.id).map(xy);
    if(cells.length)holds.push({floor:f.id,reason:'unreachable or sealed conflict',cells});
  }
  if(!walkable.some(p=>key(p)===key(plan.entry)))holds.push({reason:'entry unavailable'});
  for(const h of holds)if(h.floor&&h.cells?.length)h.crop=crop(sheets[h.floor],h.cells);
  const undo=Object.keys({...source,...plan}).filter(k=>JSON.stringify(source[k])!==JSON.stringify(plan[k]))
    .map(k=>({field:k,exists:Object.hasOwn(source,k),value:source[k]}));
  return {...m,cuts:[...cuts],walkable,candidates,changes,undo,after:hash(plan),before:hash(source),
    delta:{removed:original.filter(p=>!base.has(key(p))),added:surface.filter(p=>!initial.has(key(p)))}};
}
function reverse(result){
  const plan=structuredClone(result.plan);
  if(hash(plan)!==result.after)throw Error('stale correction');
  for(const {field,exists,value} of result.undo)if(exists)plan[field]=value;else delete plan[field];
  if(hash(plan)!==result.before)throw Error('invalid reversal');
  return plan;
}
module.exports={reconcile,reverse,reachable};
