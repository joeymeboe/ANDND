// Host query for one measured square scene. The scene adapter owns eligibility,
// known facts, sight and cover. Only targets and point come from the player.
// Distances are feet. q/r/z are five-foot square indices, with z defaulting to 0.
const SpellTargets=(()=>{
  'use strict';
  function check(ok){if(!ok)throw Error('Invalid spell target.')}
  const integer=n=>Number.isSafeInteger(n)&&Math.abs(n)<=1e6;
  const feet=n=>integer(n)&&n>=0;
  const id=k=>typeof k==='string'&&/^[a-z][a-z0-9_-]{0,63}$/.test(k);
  const key=p=>p.q+','+p.r+','+p.z;
  const distance=(a,b)=>5*Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.z-b.z));
  function fields(v,allowed){
    check(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k)));
  }
  function position(p){
    fields(p,['q','r','z']);
    const {q,r,z=0}=p;
    check(Object.hasOwn(p,'q')&&Object.hasOwn(p,'r')&&[q,r,z].every(integer));
    return {q,r,z};
  }
  // Return a mask over reviewed cells only. Match the project's square-grid
  // convention for range and its 1,2,3... token cone with right-hand ties.
  function template(a,origin){
    fields(a,['shape','size','direction','height','kind','includeOrigin']);
    check(feet(a.size)&&a.size>0&&a.size%5===0);
    check(a.kind===undefined||['creature','object','either'].includes(a.kind));
    check(a.includeOrigin===undefined||typeof a.includeOrigin==='boolean');
    const n=a.size/5,directed=['line','cone','front-cube'].includes(a.shape);
    check(['sphere','cylinder','cube'].includes(a.shape)||directed);
    if(a.shape==='cylinder')check(feet(a.height)&&a.height>0&&a.height%5===0);
    else check(a.height===undefined);
    let dx,dy;
    if(directed){
      fields(a.direction,['q','r']);
      dx=a.direction.q;dy=a.direction.r;
      check(integer(dx)&&integer(dy)&&Math.abs(dx)+Math.abs(dy)===1);
    }else check(a.direction===undefined);
    const span=(k,width)=>k*2>=-width&&k*2<width;
    return p=>{
      const x=p.q-origin.q,y=p.r-origin.r,z=p.z-origin.z;
      if(!x&&!y&&!z)return a.includeOrigin??!directed;
      if(a.shape==='sphere')return distance(p,origin)<=a.size;
      if(a.shape==='cylinder')return Math.max(Math.abs(x),Math.abs(y))<=n&&z>=0&&z*5<a.height;
      // For even widths, center on the lower right corner of the selected cell.
      if(a.shape==='cube')return span(-x,n)&&span(-y,n)&&span(-z,n);
      const depth=x*dx+y*dy;
      const width=a.shape==='line'?1:a.shape==='cone'?depth:n;
      return depth>0&&depth<=n&&span(x*dy-y*dx,width)&&span(-z,width);
    };
  }
  function query(scene,casterId,spec,targets,point){
    check(scene&&Array.isArray(scene.cells)&&Array.isArray(scene.entities)&&
      ['known','knownPoint','ray'].every(k=>typeof scene[k]==='function'));
    const grid=new Map(),entities=new Map();
    for(const p of scene.cells){
      const cell=position(p);
      check(!grid.has(key(cell)));
      grid.set(key(cell),cell);
    }
    for(const entry of scene.entities){
      check(id(entry?.id)&&!entities.has(entry.id)&&['object','creature'].includes(entry.kind)&&
        ['ally','enemy','neutral'].includes(entry.team));
      const p=position(entry.position);
      check(grid.has(key(p)));
      entities.set(entry.id,{id:entry.id,kind:entry.kind,team:entry.team,position:p});
    }
    const caster=entities.get(casterId);
    check(caster?.kind==='creature'&&caster.team==='ally');
    fields(spec,['kind','range','sight','team','min','max','repeat','link','area']);
    const {kind,range,sight=true,team='any',min=1,max=1,repeat=false,link,area}=spec;
    check(feet(range)&&typeof sight==='boolean'&&['any','ally','enemy','neutral','other'].includes(team));
    check(Array.isArray(targets)&&integer(min)&&integer(max)&&min>=1&&max>=min&&typeof repeat==='boolean');
    const ids=[],cells=[],cover=[];
    const from=caster.position;
    const accepts=(subject,type)=>(type==='either'||subject.kind===type)&&
      (team==='any'||(team==='other'?subject.id!==casterId:subject.team===team));
    function trace(a,b,target){
      const line=scene.ray(a,b,target);
      check(typeof line?.visible==='boolean'&&typeof line.clear==='boolean'&&
        (line.clear?[0,2,5].includes(line.cover):line.cover===Infinity));
      return line;
    }
    function reach(a,b,limit,requiresSight,target){
      check(distance(a,b)<=limit);
      const line=trace(a,b,target);
      check(line.clear&&(!requiresSight||line.visible));
      return line.cover;
    }
    if(kind==='point'){
      check(!targets.length&&!link&&!repeat&&min===1&&max===1);
      const center=position(point);
      check(grid.has(key(center))&&scene.knownPoint(casterId,center)===true);
      reach(from,center,range,sight);
      if(area===undefined){
        check(team==='any');
        return {ids,cells:[center],cover};
      }
      const includes=template(area,center);
      const covered=new Set();
      for(const p of grid.values()){
        if(!includes(p)||!trace(center,p).clear)continue;
        covered.add(key(p));cells.push(p);
      }
      // Area victims are derived after point selection, in authoritative
      // scene order. An unseen occupant can be hit without becoming a marker.
      for(const u of entities.values()){
        if(!covered.has(key(u.position))||!accepts(u,area.kind??'creature'))continue;
        const line=trace(center,u.position,u.id);
        if(line.clear){ids.push(u.id);cover.push(line.cover)}
      }
    }else{
      check(point===undefined&&area===undefined);
      if(kind==='self'){
        check(!targets.length&&range===0&&team==='any'&&link===undefined&&!repeat&&min===1&&max===1);
        return {ids:[casterId],cells,cover:[0]};
      }
      check(['creature','object','either'].includes(kind)&&targets.length>=min&&targets.length<=max);
      if(link!==undefined){
        fields(link,['from','range','sight']);
        check(['first','previous'].includes(link.from)&&feet(link.range)&&typeof link.sight==='boolean');
      }
      for(const target of targets){
        const u=entities.get(target);
        check(u&&(repeat||!ids.includes(target))&&accepts(u,kind)&&scene.known(casterId,target)===true);
        if(link&&ids.length){
          const base=entities.get(link.from==='first'?ids[0]:ids[ids.length-1]);
          cover.push(reach(base.position,u.position,link.range,link.sight,target));
        }else cover.push(reach(from,u.position,range,sight,target));
        ids.push(target);
      }
    }
    return {ids,cells,cover};
  }
  function preview(scene,casterId,spec,targets,point){
    const {ids,cells}=query(scene,casterId,spec,targets,point);
    return {ids:ids.filter(k=>scene.known(casterId,k)===true),
      cells:cells.filter(p=>scene.knownPoint(casterId,p)===true)};
  }
  return Object.freeze({query,preview});
})();
if(typeof module!=='undefined')module.exports=SpellTargets;
