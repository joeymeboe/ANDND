'use strict';
// All coordinates supplied by the author are [sheet,row,column]. Bind once
// to the continuous graph. The modeller works in north-up half feet.
const {compile}=require('../v2/unified/index.cjs');
const {assemble,index}=require('../../continuous-space.cjs');
const {fit,library}=require('./stock.cjs');
const {compare}=require('./brief.cjs');
const {createHash}=require('node:crypto');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const same=(a,b)=>String(a)===String(b);
const scope=(a,b)=>['doc','variant','floor','room'].every(k=>a[k]===b[k]);
function address(f,[r,c]){
  const h=f.rows.length,w=f.rows[0].length;
  const [i,j]=[[r,w-1-c],[c,r],[h-1-r,c],[w-1-c,h-1-r]][(f.rotation??0)/90];
  return [f.layer,i,j];
}
function sourceCell(f,[l,i,j]){
  const h=f.rows.length,w=f.rows[0].length;
  return [[i,w-1-j],[j,i],[h-1-i,j],[h-1-j,w-1-i]][(f.rotation??0)/90];
}
function register(plan,cacheDir){
  if(!plan)return {holds:['no grounded plan']};
  const holds=[];
  for(const f of plan.floors??[]){
    if(!Number.isInteger(f.rotation))holds.push('missing orientation '+f.id);
    if(f.width!=null&&f.width!==f.rows[0]?.length)holds.push('conflicting width '+f.id);
  }
  if((plan.inventory||[]).length)holds.push('use cited room inventory');
  const built=compile({...plan,inventory:[],actions:[]},{cacheDir});
  if(!built.ok)return {holds:[...holds,...built.report.errors],report:built.report};
  const base=built.geo,cells=[],space=index(base);
  for(const f of plan.floors)for(const [r,row] of f.rows.entries())for(let c=0;c<row.length;c++){
    const at=address(f,[r,c]),open=row[c]==='.';
    if(open!==!!space.cell(at)||!same(sourceCell(f,at),[r,c]))holds.push('coordinate mismatch '+at);
    cells.push({id:[f.id,r,c].join('/'),at,status:open?'supported':'rejected',evidence:[f.id,r,c]});
  }
  return {base,cells,holds,report:built.report};
}
function assembleWorld(plan,reg,b,scenario={}){
  const holds=[...b.holds,...reg.holds],fits=[],placements=[],actions=[];
  if(!reg.base)return {holds,fits};
  const base=reg.base,space=index(base),floors=new Map(plan.floors.map(f=>[f.id,f]));
  const zones=new Map(),chosen=new Set(),reserved=new Set([base.entry,...base.occupants.map(o=>o.at),
    ...Object.values(base.endpoints).flatMap(e=>[e.at,e.landing])].map(String));
  const locate=(a,id)=>{
    const f=Array.isArray(a)&&floors.get(a[0]);
    if(f&&a.length===3&&a.slice(1).every(Number.isInteger)&&f.rows[a[1]]?.[a[2]]==='.'){
      const at=address(f,a.slice(1));reserved.add(String(at));return at;
    }
    holds.push('invalid location '+id);
  };
  for(const q of scenario.clear??[])locate(q,'clearance');
  for(const f of plan.floors){
    const rooms=b.regions.filter(r=>r.floor===f.id);
    const regions=f.regions?.length?f.regions:[{id:rooms.length===1?rooms[0].room:null,rect:[0,0,f.rows.length-1,f.rows[0].length-1]}];
    for(const z of regions){
      const linked=rooms.filter(r=>r.room===z.id);
      if(linked.length!==1){holds.push('unresolved zone '+f.id+'/'+z.id);continue}
      zones.set(linked[0].id,{f,z});
    }
  }
  const people=new Map(base.occupants.map(o=>[o.id,o.at]));
  const seats=[base.entry,...people.values()].map(String);
  if(new Set(seats).size!==seats.length)holds.push('blocked spawn');
  for(const p of b.occupants)if(!people.has(p.id))holds.push('missing occupant '+p.id);
  for(const p of b.features){
    const link=scenario.features?.[p.id];
    if(!Object.values(base.endpoints).some(e=>e.route===link&&e.mode===(p.kind==='stairs'?'stair':p.kind)&&
      e.at[0]===floors.get(p.floor)?.layer))holds.push('unbound structure '+p.id);
  }
  for(const c of b.obligations.filter(o=>o.type==='clearance')){
    if(!scenario.clear?.some(a=>a[0]===c.floor))holds.push('missing aisle '+c.id);
  }
  const rules=scenario.rules??{},props=new Set(b.objects.map(o=>o.id));
  const sources=[...b.actions,...(plan.actions??[])];
  const ids=new Set(sources.map(a=>a.id));
  if(ids.size!==sources.length||sources.some(a=>typeof a.id!=='string'||!/^[\w.-]+$/.test(a.id)||a.id in Object.prototype))holds.push('invalid action ids');
  for(const id of Object.keys(rules))if(!ids.has(id))holds.push('unused rule '+id);
  const allowed=new Set(['requires','revealAfter','viewer','resolve','cost','foes','at']);
  for(const a of sources){
    const rule=rules[a.id]??{},dep=[rule.requires,rule.revealAfter].filter(v=>v!=null);
    if(Object.keys(rule).some(k=>!allowed.has(k))||dep.some(id=>!ids.has(id)||id===a.id)||
       (rule.cost??0)!==0||!a.encounter&&!b.rules.verbs.includes(a.verb)||
       a.verb!=='inspect'&&!a.encounter&&!a.prop||rule.viewer!=null&&rule.viewer!=='player'){
      holds.push('unimplemented rule '+a.id);continue;
    }
    if([a.prop!=null,a.person!=null,a.named===true,!!(a.at||a.area)].filter(Boolean).length!==1){
      holds.push('ambiguous target '+a.id);continue;
    }
    const out={...a,rule,cost:0};
    if(a.prop){
      if(!props.has(a.prop))holds.push('unknown prop '+a.id);
    }else if(a.person){
      const seat=people.get(a.person);
      out.at=seat&&space.cell(seat)?.neighbors.find(n=>!seats.slice(1).includes(String(n)));
      if(out.at)reserved.add(String(out.at));else holds.push('blocked person '+a.id);
    }else if(!a.named)out.at=locate(a.at??rule.at,a.id);
    if(a.encounter){
      if(!out.at||!rule.foes?.length||rule.foes.some(id=>!people.has(id))||
        same(out.at,base.entry)||seats.includes(String(out.at))||dep.length)
        holds.push('invalid encounter '+a.id);
    }
    if(rule.resolve&&!sources.some(q=>q.encounter===rule.resolve))holds.push('unknown resolution '+a.id);
    actions.push(out);
  }
  const locks=scenario.locks??{};
  for(const [route,id] of Object.entries(locks))if(!ids.has(id)||!Object.values(base.endpoints).some(e=>e.route===route&&e.mode==='door'))holds.push('unbound lock '+route);
  const blocked=new Set();
  for(const r of b.regions){
    const zone=zones.get(r.id);
    if(!zone){holds.push('unmapped room '+r.id);continue}
    const {f,z}=zone,[r0,c0,r1,c1]=z.rect;
    const [l,i,j]=address(f,[r0,c0]),[,ii,jj]=address(f,[r1,c1]);
    const y0=Math.min(i,ii),x0=Math.max(j,jj),width=Math.abs(j-jj)+1,depth=Math.abs(i-ii)+1;
    const options={width,depth,reserved:[],cutouts:[],specs:{}};
    for(let x=0;x<width;x++)for(let y=0;y<depth;y++){
      const at=[l,y0+y,x0-x];
      if(!space.cell(at))options.cutouts.push([x,y]);
      else if(reserved.has(String(at)))options.reserved.push([x,y]);
    }
    for(const o of b.objects.filter(o=>scope(r,o))){
      const spec=options.specs[o.id]={...scenario.specs?.[o.id]};
      if(actions.some(a=>a.prop===o.id&&a.verb==='open'))spec.state='closed';
      for(const description of o.details){
        if(!['round','small','narrow','tall'].includes(description)&&!spec.model)
          holds.push('unverified finish '+o.id+' '+description);
      }
    }
    const fitResult=fit(b,r,options);
    fits.push(fitResult);holds.push(...fitResult.holds);
    for(const p of fitResult.placements){
      const [x,y,h]=p.at,[x1,y1,w,d]=p.rect;
      const col=Math.floor(x/10),row=Math.floor(y/10),at=[l,y0+row,x0-col];
      const solid=p.layer==='floor'&&p.support==='floor'&&p.kind!=='rug';
      if(!space.cell(at)||chosen.has(p.id))holds.push('invalid pose '+p.id);
      chosen.add(p.id);
      if(solid){
        blocked.add(String(at));
        for(let u=0;u<width;u++)for(let v=0;v<depth;v++)
          if(10*u+5>=x1&&10*u+5<x1+w&&10*v+5>=y1&&10*v+5<y1+d)
            blocked.add(String([l,y0+v,x0-u]));
      }
      const obj=b.objects.find(o=>o.id===p.id);
      placements.push({...p,at,solid,baseZ:h,offsetXY:[x-10*col-5,y-10*row-5],
        rect:[x1-10*x0,y1+10*y0,w,d],...(obj.on&&{parent:obj.on})});
    }
  }
  const diff=compare(b,placements);
  for(const kind of ['missing','extra'])for(const id of diff[kind])holds.push(kind+' prop '+id);
  for(const id of blocked)if(reserved.has(id))holds.push('protected square '+id);
  const places={};
  for(const [name,p] of Object.entries(base.places))places[name]={...p,cells:p.cells.map(c=>blocked.has(c.id)?
    {...c,solid:true,neighbors:[]}:{...c,neighbors:c.neighbors.filter(n=>!blocked.has(String(n)))})};
  for(const a of actions.filter(a=>a.prop)){
    const p=placements.find(p=>p.id===a.prop);
    if(!p)continue;
    a.at=p.at;
    if(a.verb==='take'&&(p.solid||placements.some(q=>q.parent===p.id)))holds.push('unsupported structural pickup '+a.id);
    if(a.verb==='open'){
      const model=p.model.replace('-closed-','-open-');
      if(model===p.model||!library().catalog.models.some(m=>m.id===model&&String(m.footprint)===String(library().get(p.model).footprint)))
        holds.push('missing open state '+a.id);
      else a.openModel=model;
    }
    if(blocked.has(String(p.at)))p.solid=true;
    a.approach=p.solid?space.cell(a.at)?.neighbors.find(n=>!blocked.has(String(n))&&!seats.slice(1).includes(String(n))):a.at;
    if(!a.approach)holds.push('unreachable prop '+a.id);
  }
  const common={fits,holds,diff,blocked:[...blocked]};
  if(holds.length)return common;
  const geo=assemble({...base,places,placements,actions,locks,revision:hash([plan,b,scenario,fits.map(f=>f.digest)])});
  const adj=Map.groupBy(geo.edges,e=>String(e.at)),reach=new Set([String(geo.entry)]);
  for(const pos of reach)for(const e of adj.get(pos)??[])reach.add(String(e.landing));
  for(const c of reg.cells)if(c.status==='supported'&&!blocked.has(String(c.at))&&!reach.has(String(c.at)))holds.push('lost route '+c.id);
  return {...common,...(!holds.length&&{geo})};
}
module.exports={register,assembleWorld,hash,same,address};
