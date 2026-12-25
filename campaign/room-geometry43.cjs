// Desktop only. Evidence for reviewed floor positions, never a travel grant.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {isDeepStrictEqual:equal}=require('node:util');
const base=path.resolve(__dirname,'../private/campaigns/production-maps');
const pins={
  '../production-source/house/inventory43.json':'fcf9f19b939d3bc486e53e35ee9caa67ed1139b8f04391569710e0d55bb2847c',
  '../stage5/map-native.png':'f8bae714b61d262ac8d9da0f07a69c73183f7072575b240cfec726774e60b638',
  '31/frames.json':'722293dd9fdd4944b82b58eb043fcedce1c05d19b92235c65b66be80b4295405',
  '31/models.json':'17c03d216bf61e93792ea04c04da882febefb9253f8c1557b7b9086d525a0553',
  '31/intro-geometry35.json':'f712b8060cfaef1a6ef5b5443b929d5180b603a397cd0d0c175d6a53f7d69859'
};
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
const check=ok=>{if(!ok)throw Error('Local geometry review failed')};
function read(file,pin=pins[file]){
  const name=path.resolve(base,file),s=fs.lstatSync(name);
  check(s.isFile()&&s.nlink===1&&fs.realpathSync(name)===name&&!(s.mode&0o077)&&s.uid===process.getuid());
  const data=fs.readFileSync(name);
  check(pin&&hash(data)===pin);
  return data;
}
const json=file=>JSON.parse(read(file));
const count=o=>Object.keys(o).length;
const key=p=>p.join(',');
const sort=(a,b)=>a[2]-b[2]||a[1]-b[1];
function survey(){
  const source=require(path.join(base,'package37.cjs')).load('editor'),{api}=source;
  const {scene}=api,g=json('31/intro-geometry35.json'),charts=json('31/frames.json'),
    inventory=json('../production-source/house/inventory43.json'),models=json('31/models.json');
  const {edition,revision,scene:sceneRevision}=inventory;
  read('../stage5/map-native.png');
  check(g.revision===revision&&g.scene===sceneRevision&&models.revision===api.revision&&
    count(inventory.places)===67&&count(inventory.endpoints)===144&&inventory.permissions.length===0);
  const places={},endpoints={},floors={},seen=new Set(),layers=new Map(),controls=g.controls;
  for(const [id,p] of Object.entries(inventory.places)){
    const staged=scene.places.get(id);
    check(!!staged===!!p.staged&&!p.permissions.length);
    if(staged?.layer!=null){
      const frame=scene.input.floors[staged.layer].frame;
      check(equal(charts.grids[p.frame].frame,frame)&&(!layers.has(p.floor)||layers.get(p.floor)===staged.layer));
      layers.set(p.floor,staged.layer);
    }
  }
  check(layers.size===2);
  for(const k of Object.keys(inventory.floors).sort())if(!layers.has(k))layers.set(k,layers.size);
  for(const [id,p] of Object.entries(inventory.places)){
    const staged=scene.places.get(id);
    const frame=g.frames[p.frame],grid=charts.grids[p.frame];
    if(p.role!=='threshold'){
      check(frame&&grid&&layers.has(p.floor)&&grid.source===pins['../stage5/map-native.png']&&
        grid.frame.feet===5&&grid.frame.north==='left'&&grid.elevation===null);
      const f={layer:layers.get(p.floor),frame:p.frame,fit:grid.frame,axes:frame.measuredAxes,
        windows:frame.windows.map(w=>w.frame),elevation:null};
      check(!floors[p.floor]||equal(floors[p.floor],f));
      for(const w of f.windows)check(w.feet===5&&w.north===grid.frame.north&&w.residual<=w.tolerance);
      floors[p.floor]=f;
    }
    const marks=g.keys[p.identity]?.marks.filter(m=>m.frame===p.frame)??[];
    const row=places[id]={source:p.place,identity:p.identity,frame:p.frame,floor:p.floor,
      layer:floors[p.floor]?.layer??null,marks,model:null,cells:[],barriers:[],permissions:[],
      status:'held',hold:'Trace walkable interior and exclusions against the registered floor, then check a second control.'};
    if(p.role==='index'){row.status='excluded';row.hold='Nontraversable index. No position.';continue}
    if(!staged)continue;
    const a=g.assets[id],m=models.models.find(x=>x.place===id);
    check(a.attachment.identity===p.identity&&m.file===a.file&&a.objectPin===models.files[m.file]);
    const vertices=read('31/'+m.file,a.objectPin).toString().split('\n').filter(s=>s.startsWith('v ')).map(s=>s.split(/\s+/).slice(1).map(Number));
    check(vertices.length===m.vertices&&vertices.every(v=>v.length===3&&v.every(Number.isFinite)));
    const heights=vertices.map(v=>v[2]);
    row.model={pin:a.objectPin,binding:a.attachment.status,decorativeZ:[Math.min(...heights),Math.max(...heights)]};
    if(staged.layer===null){
      row.status='named';row.hold='Named threshold only. Do not assign a floor coordinate.';continue;
    }
    check(row.layer===staged.layer&&a.attachment.frame===row.frame);
    const f=floors[p.floor].fit;
    for(const at of staged.all){
      const c=scene.get(at);
      check(c.place===id&&!seen.has(key(at))&&c.center.every((x,i)=>Math.abs(x-f.origin[i]-(at[i+1]+.5)*f.pixelSize[i])<1e-6));
      seen.add(key(at));
      row.cells.push({at,center:c.center,solid:c.solid,neighbors:scene.neighbors(at).sort(sort)});
    }
    check(row.cells.some(c=>!c.solid));
    row.barriers=scene.input.floors[row.layer].barriers.filter(([a])=>scene.get([row.layer,...a])?.place===id);
    row.status='measured';row.hold=null;
  }
  check(count(floors)===6&&new Set(Object.values(floors).map(f=>f.frame)).size===6);
  for(const [token,e] of Object.entries(inventory.endpoints)){
    const {origin,destination,route,reverse}=e,r=inventory.routes[route],back=inventory.endpoints[reverse],ref=controls[token];
    check(places[origin]&&places[destination]&&origin!==destination&&back.origin===destination&&
      back.destination===origin&&back.reverse===token&&back.route===route&&
      [r.a,r.b].includes(origin)&&[r.a,r.b].includes(destination)&&!e.permissions.length&&!r.permissions.length);
    const x=endpoints[token]={origin,destination,route,reverse,mode:r.mode,source:r.edge,
      status:'held',at:null,landing:null,alternatives:[],permissions:[],distance:null,
      hold:'Measure both thresholds, check the passage and verify arrival and reverse under occupancy.'};
    if(!ref)continue;
    check(ref.reverse===reverse&&ref.status===e.status&&ref.feet===null&&!ref.permissions.length);
    const s=scene.places.get(origin).links.find(v=>v.route===r.control);
    check(s.to===destination&&s.place===origin);
    const named=ref.status==='reader-only';
    check(named===['exterior','landing'].includes(s.kind));
    const side=s.landing?scene.neighbors(s.landing).sort(sort):[];
    Object.assign(x,{at:s.at,landing:s.landing,alternatives:side,reference:ref.reference,
      status:named?'named':'measured',hold:named?'Named transfer only. Do not infer crossing clearance or distance.':null,
      discovery:ref.status==='discovery-required',occupied:'deny',pair:side.length?'adjacent':'unavailable'});
  }
  const result={format:'andnd.geometry.43',authority:'authoring-only',edition,revision,scene:sceneRevision,
    inputs:{...pins,package:source.revision,registration:api.revision},permissions:[],floors,places,endpoints};
  return {api,inventory,result};
}
function validate(result){
  const {places,endpoints,floors}=result;
  const cell=(id,p)=>p&&places[id].cells.find(x=>!x.solid&&equal(x.at,p));
  const used=new Set();
  for(const [id,p] of Object.entries(places)){
    check(!p.permissions.length&&(p.status==='measured'?p.cells.some(c=>!c.solid)&&!p.hold:p.hold&&!p.cells.length));
    for(const c of p.cells){
      check(p.layer===floors[p.floor].layer&&c.at[0]===p.layer&&!used.has(key(c.at)));used.add(key(c.at));
      for(const n of c.neighbors){
        const b=cell(id,n);
        check(!c.solid&&b&&b.neighbors.some(q=>equal(q,c.at))&&Math.abs(n[1]-c.at[1])+Math.abs(n[2]-c.at[2])===1);
      }
    }
  }
  for(const [t,e] of Object.entries(endpoints)){
    const b=endpoints[e.reverse];
    check(!e.permissions.length&&b.reverse===t&&e.status===b.status&&equal(e.landing,b.at)&&equal(e.at,b.landing));
    if(e.status==='held'){check(e.hold&&!e.at&&!e.landing&&!e.alternatives.length);continue}
    check(e.status==='named'||e.status==='measured'&&e.at&&e.landing);
    if(e.at)check(cell(e.origin,e.at));
    if(e.landing)check(equal(cell(e.destination,e.landing)?.neighbors,e.alternatives));
  }
  return result;
}
const first='f25fc82ef70f031d6d86d63d61c1730fa6cb140e7adf52020fcb1082148549ea';
const surface='c2b9db87afd4d8a01bed694c224b3269d38a4f3dceeaeab7ec6a6ead1ea8bd59';
const full='c290a4bc0b3ff77cf3f24c44c76652f3a6937631410cf7ada96825cb101c8a4c';
function load(pin){
  check(pin===first||pin===full);
  const data=JSON.parse(read(pin===first?'house43/geometry.json':'house43/full.json',pin));
  check(data.format==='andnd.geometry.43'&&data.authority==='authoring-only'&&!data.permissions.length);
  for(const [file,value] of Object.entries(pins))check(data.inputs[file]===value);
  const i=json('../production-source/house/inventory43.json');
  check(data.edition===i.edition&&data.revision===i.revision&&data.scene===i.scene);
  return validate(data);
}

// Kept separate from the first review. A larger panel has a new origin.
// No layer is aligned with another by copying row or column numbers.
function expand(){
  const g=load(first),s=JSON.parse(read('house43/surface.json',surface));
  check(s.edition===g.edition&&!s.permissions.length&&count(s.placed)===50&&s.portals.length===56);
  const byLayer=new Map(Object.values(g.floors).map(f=>[f.layer,f]));
  for(const [layer,replacement] of Object.entries(s.replaced)){
    const f=byLayer.get(+layer);
    check(equal(f.fit,replacement.prior)&&!Object.values(g.places).some(p=>p.layer===+layer&&p.cells.length));
    const {fit,axes,windows}=replacement;
    check(windows.length&&fit.feet===5&&fit.north===f.fit.north);
    for(const [i,w] of windows.entries()){
      check(w.residual<=3&&w.feet===5&&w.north===fit.north&&equal(w.pixelSize,fit.pixelSize));
      if(i){
        const previous=windows[i-1];
        check(w.origin[0]===previous.origin[0]&&w.origin[1]===previous.origin[1]+previous.extent[1]*w.pixelSize[1]);
      }
    }
    f.prior={fit:f.fit,windows:f.windows,axes:f.axes,reason:replacement.reason};
    Object.assign(f,{fit,windows,axes});
  }
  for(const [id,positions] of Object.entries(s.placed)){
    const p=g.places[id],f=g.floors[p.floor].fit;
    check(p.status==='held'&&positions.length&&!p.cells.length);
    const close=(a,b)=>Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])===1;
    const cells=positions.map(at=>{
      check(at.length===3&&at.every(Number.isSafeInteger)&&at[0]===p.layer);
      const center=at.slice(1).map((v,i)=>{
        check(v>=0&&v<f.extent[i]);return f.origin[i]+(v+.5)*f.pixelSize[i];
      });
      return {at,center,solid:false,neighbors:positions.filter(b=>close(at,b)).sort(sort)};
    });
    const connected=new Set([positions[0]]);
    for(const q of connected)for(const n of cells.find(c=>c.at===q).neighbors)connected.add(n);
    check(connected.size===positions.length);
    const w=s.witnesses[id];
    if(p.identity){
      check(w&&w.delta<=35&&w.delta===Math.min(...cells.map(c=>Math.max(...c.center.map((x,j)=>Math.abs(x-w.label[j]))))));
    }else check(!w);
    Object.assign(p,{cells,status:'measured',hold:null,control:w??null});
  }
  const reviewed=new Set();
  for(const portal of s.portals){
    const {a,b,ends,marks,mode}=portal;
    for(const [i,origin] of [a,b].entries()){
      const destination=i?a:b;
      const sides=Object.entries(g.endpoints).filter(([,e])=>e.origin===origin&&e.destination===destination);
      check(sides.length===1);
      const [t,x]=sides[0];
      check(!reviewed.has(t)&&x.status==='held'&&x.mode===mode);
      reviewed.add(t);
      const at=ends[i],landing=ends[1-i],seat=g.places[destination].cells.find(c=>equal(c.at,landing)&&!c.solid);
      check(seat);
      if(!Array.isArray(marks[0])){
        check(at[0]===landing[0]&&Math.abs(at[1]-landing[1])+Math.abs(at[2]-landing[2])===1);
        check(portal.offsets[0]<=3&&portal.offsets[1]<13);
      }else check(portal.offsets.every(v=>v<=20));
      Object.assign(x,{at,landing,alternatives:seat.neighbors,status:'measured',hold:null,
        reference:{surface,marks,offsets:portal.offsets},occupied:'deny',pair:seat.neighbors.length?'adjacent':'unavailable'});
    }
  }
  check(reviewed.size===112);
  for(const x of Object.values(g.endpoints)){
    check(x.status!=='held');
    x.pairHold=x.alternatives.length?null:x.landing?'Single measured center. Separate travelers before entry.':'Named threshold. No metric pair placement.';
    x.occupiedHold=x.alternatives.length?'Require the waiting traveler to vacate the threshold first.':'No passing or adjacent space. Wait for vacancy.';
    const v=s.vertical.find(v=>v.b&&[v.a,v.b].includes(x.origin)&&[v.a,v.b].includes(x.destination));
    if(v?.descentFeet)x.descentFeet=x.origin===v.a?v.descentFeet:-v.descentFeet;
    if(v?.stairLengthFeet)x.stairLengthFeet=v.stairLengthFeet;
  }
  for(const v of s.vertical)if(v.ceilingFeet)g.places[v.a].ceilingFeet=v.ceilingFeet;
  Object.assign(g.inputs,{first,surface});
  return validate(g);
}
// A blocked doorway cannot be crossed by teleporting to a free neighbor.
// The caller must separately verify the travel grant and reverse condition.
function arrival(side,{grouped=false,occupied=[]}={}){
  check(typeof grouped==='boolean'&&Array.isArray(occupied)&&occupied.every(q=>Array.isArray(q)&&q.length===3&&q.every(Number.isSafeInteger)));
  const free=q=>q&&!occupied.some(p=>equal(p,q));
  if(!side||!['measured','named'].includes(side.status)||!free(side.landing))return null;
  if(!grouped)return [[...side.landing]];
  const seat=side.alternatives.find(free);
  return seat?[[...side.landing],[...seat]]:null;
}
function directions(pin){
  const packet=JSON.parse(read('house43/directions.json','c7b05e615964f5903f9454b945364b64afc9f874a070bc932fff60df32ff2a0d'));
  check(pin===full&&packet.full===pin);
  return packet.directions;
}
function proximity(){
  const p=JSON.parse(read('house43/proximity.json','eda5a119009953fa6697a150549049c0757bcb1a7ba7516ed433ab331b704401'));
  check(p.authority==='authoring-only'&&!p.permissions.length&&p.full===full&&p.edition===json('../production-source/house/inventory43.json').edition);
  check(p.inputs.inventory===pins['../production-source/house/inventory43.json']);
  read('../production-source/house/rules43.json',p.inputs.rules);
  return p;
}
module.exports={survey,validate,load,hash,check,expand,arrival,first,full,directions,proximity};
