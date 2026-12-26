'use strict';
// Pure build-time annex. Preserve every verified row and the original replay
// namespace. Hash the separate additions, never represent them as signed survey.
const {estimate,intent,place,measure,directions,landing}=require('./fit.cjs');
const {sha}=require('../compiler64/verify.cjs');
const check=(pass,why)=>{if(!pass)throw Error('Interior · '+why)};
const valid=s=>typeof s==='string'&&s.trim()===s&&s.length&&!/[\x00-\x1f]/.test(s);
function fields(row,allowed){
  check(row&&typeof row==='object'&&!Array.isArray(row)&&Object.keys(row).every(k=>allowed.includes(k)),'unknown or invalid field');
}
const pair=a=>Array.isArray(a)&&a.length===2&&a.every(Number.isSafeInteger);
const size=a=>pair(a)&&a.every(v=>v>0);
const shift=([x,y],[i,j])=>[x+i,y+j];
function paths(grid,start){
  const open=([x,y])=>grid[y]?.[x]==='.';
  check(open(start),'blocked ingress');
  const found=new Map([[String(start),0]]);
  const queue=[start];
  for(const at of queue)for(const delta of Object.values(directions)){
    const to=shift(at,delta);
    if(open(to)&&!found.has(String(to))){
      queue.push(to);found.set(String(to),found.get(String(at))+1);
    }
  }
  check(found.size>=2,'party capacity');
  return found;
}
function validate(room,offers){
  const seen=paths(room.grid,room.spawn);
  for(const {at} of offers)check(seen.has(String(at)),'unreachable offer');
  check(seen.size===room.grid.join('').split('.').length-1,'isolated floor');
  return seen;
}
// Furniture is authored relative to a room edge or corner. Reserve a clear
// approach on the designated face, keeping it separate from the solid mask.
function plan(description,footprint,level=0){
  const survey=description.outline===undefined?null:measure(description.outline,description.size);
  if(survey){
    check(!level&&description.upper===undefined,'measured stairs require paired landings');
    check(paths(survey.rows,survey.door).size===survey.area,'disconnected outline');
    footprint=survey.size;
  }
  let generated;
  if(description.inventory!==undefined){
    // Resolve the same surveyed dimensions as a stock recipe. The note
    // supplies only the contents. Caller-provided poses are never merged.
    const base=intent({...description,furnish:[],actions:undefined},footprint);
    check(size(base.size),'invalid plan');
    generated=require('../mapmaking/autonomous63/interiors/index.cjs')
      .generate({...description,size:base.size},level,paths,survey);
  }
  const site=intent(generated?{...description,furnish:generated.furnish}:description,footprint);
  check(size(site.size)&&Array.isArray(site.furnish),'invalid plan');
  const [width,height]=site.size,door=survey?.door??[Math.floor(width/2),height-1];
  const grid=survey?survey.rows.map(row=>[...row]):Array.from({length:height},()=>Array(width).fill('.'));
  const stair=[Math.floor(width/2),0],spawn=level?stair:door;
  const objects=[],actions=[],refitted=[],reserved=new Set([String(spawn)]);
  if(survey)reserved.add(String(landing(door,survey.face)));
  if(site.upper||level)reserved.add(String(stair));
  const connected=()=>{
    const walkable=grid.reduce((n,row)=>n+row.filter(g=>g==='.').length,0);
    return walkable>=2&&paths(grid,spawn).size===walkable;
  };
  let inspect;
  const approaches=new Map();
  for(const f of site.furnish){
    fields(f,['kind','zone','size','face','inset','actions','inspect','host']);
    check((f.host===undefined||typeof f.host==='boolean')&&(f.actions===undefined||Array.isArray(f.actions))&&(f.inspect===undefined||typeof f.inspect==='boolean'),'invalid intent');
    const {kind,zone,face='S',inset=[0,0]}=f;
    check(valid(kind)&&/^[a-z][a-z0-9-]*$/.test(kind)&&size(f.size)&&Object.hasOwn(directions,face)&&
      ['N','S','E','W','NE','NW','SE','SW','C'].includes(zone)&&pair(inset)&&inset.every(v=>v>=0),'invalid furniture');
    const [w,h]=f.size;
    const along=(span,n,a,b)=>zone.includes(a)?n:zone.includes(b)?span-n:Math.floor(span/2)+n;
    const target=[along(width-w,inset[0],'W','E'),along(height-h,inset[1],'N','S')];
    const {x,y,at,moved}=place(grid,reserved,f,target,site.fit,directions[face],connected,generated?survey?.face:undefined);
    if(moved)refitted.push(objects.length);
    const object={kind,x,y,w,h,face};
    if(generated){
      object.bundle=generated.bundles[objects.length];
      if(f.host)object.action=f.actions[0];
    }
    if(f.inspect){
      if(generated?.inspections)approaches.set(objects.length,at);
      else{
        check(!inspect,'duplicate inspection');
        object.action=(level?'inspect-upper-':'inspect-')+site.anchor;
        inspect={at,id:object.action};
      }
    }
    for(const id of f.actions||[])actions.push({id,at});
    objects.push(object);
  }
  const inspections=generated?.inspections?.map(({group,...event})=>{
    const at=approaches.get(group);
    check(at,'missing inspection approach');
    return {...event,at};
  });
  if(inspections)inspect={at:inspections[0].at,id:inspections[0].id};
  else check(inspect&&valid(site.inspect?.name)&&valid(site.inspect.text),'missing inspection');
  const access=level?{stair,upper:true}:site.upper?{door,stair}:{door};
  const room={id:(level?'upper-':'interior-')+site.anchor,name:site.name,text:site.text,grid:grid.map(r=>r.join('')),spawn,
    interior:{role:site.role,facade:site.facade||site.role,dimensions:site.dimensions,refitted,...access,objects,actions,reconstructed:true}};
  if(survey){
    room.interior.dimensions='measured';
    room.interior.outline=survey.rows;
    if(survey.face)room.interior.doorFace=survey.face;
  }
  if(inspections)room.interior.targets=generated.inspections.map(({id,group})=>({id,group}));
  validate(room,actions.concat(inspections||[inspect]));
  return {room,inspect,...(inspections&&{inspections}),...(generated&&{report:generated.report})};
}
function compile(base,data,world){
  fields(data,['version','sites']);
  check(data.version===1&&Array.isArray(data.sites)&&data.sites.length&&base.version===2&&!base.annex,'invalid annex');
  const source=[...base.npcs,...base.events];
  // Stable logical lines: each authored site contributes one complete record.
  const provenance={id:'interiors74',sha256:sha(data.sites.map(s=>JSON.stringify(s)).join('\n'))};
  const areas=[],events=[],npcs=[],links=[],checks=[],fronts=new Set();
  const sizes=estimate(base,world,data.sites);
  for(const [index,site] of data.sites.entries()){
    fields(site,['anchor','name','role','text','size','outline','inspect','furnish','inventory','when','actions','facade','recipe','upper','barrier']);
    if(!site.inventory||!Array.isArray(site.inspect))fields(site.inspect,['name','text']);
    const door=source.find(r=>r.id===site.anchor);
    check(door&&valid(site.name)&&valid(site.text)&&valid(site.role)&&
      (site.recipe===undefined||valid(site.recipe))&&(site.facade===undefined||valid(site.facade)),'invalid site');
    const address=[door.area,...door.at].join();
    check(!fronts.has(address),'multiple entrances on one frontage');
    fronts.add(address);
    const street=base.areas.find(a=>a.id===door.area);
    check(paths(street.grid,street.spawn).has(String(door.at)),'unreachable facade');
    const ground=plan(site,sizes.get(site.anchor)),{room}=ground;
    const used=new Set();
    for(const {id} of room.interior.actions){
      const r=source.find(r=>r.id===id);
      check(!used.has(id)&&r?.area===street.id&&String(r.at)===String(door.at),'foreign alias');
      used.add(id);
    }
    room.source=provenance.id+':'+(index+1);
    const row={cost:1,requires:[],source:room.source};
    function appendInspections(result,description){
      const area=result.room.id;
      if(result.inspections)for(const event of result.inspections)events.push({...row,...event,area});
      else events.push({...row,...result.inspect,area,name:description.name,text:description.text});
    }
    areas.push(room);
    appendInspections(ground,site.inspect);
    const enter={...row,id:'enter-'+site.anchor,name:room.name,from:street.id,at:door.at,to:room.id,arrival:room.spawn};
    if(site.when!==undefined){
      require('../consequences/core.cjs').compile(base.rules).checkCondition(site.when);
      enter.when=site.when;
    }
    if(site.barrier!==undefined){
      const {name,text,dc}=site.barrier;
      fields(site.barrier,['name','text','dc']);
      check(valid(name)&&valid(text)&&site.when===undefined,'invalid barrier');
      const id='force-'+site.anchor;
      events.push({...row,id,name,text,untilSuccess:true,area:street.id,at:door.at,requires:[door.id]});
      checks.push({id,actor:'active',repeat:'repeat',check:{stat:'str',dc},effects:[],failure:[]});
      enter.requires=[id];
    }
    if(site.upper!==undefined){
      const upper=site.upper;
      fields(upper,['name','text','recipe','inspect','furnish','inventory','conversation']);
      if(!upper.inventory||!Array.isArray(upper.inspect))fields(upper.inspect,['name','text']);
      check(valid(upper.name)&&valid(upper.text),'invalid upper floor');
      const top=plan({...upper,actions:upper.conversation?[upper.conversation.id]:undefined,
        anchor:site.anchor,role:site.role,facade:site.facade},[room.grid[0].length,room.grid.length],1);
      top.room.source=room.source;
      top.room.interior.dimensions='matched lower floor';
      if(upper.conversation){
        fields(upper.conversation,['id','name','text']);
        const [action]=top.room.interior.actions.splice(0);
        npcs.push({...row,...upper.conversation,area:top.room.id,at:action.at});
      }
      check(!top.room.interior.actions.length,'foreign upstairs alias');
      areas.push(top.room);
      appendInspections(top,upper.inspect);
      links.push({...row,id:'ascend-'+site.anchor,name:upper.name,from:room.id,at:room.interior.stair,to:top.room.id,arrival:top.room.spawn},
        {...row,id:'descend-'+site.anchor,name:room.name,from:top.room.id,at:top.room.spawn,to:room.id,arrival:room.interior.stair});
    }
    links.push(enter,{...row,id:'leave-'+site.anchor,name:street.name,from:room.id,at:room.spawn,to:street.id,arrival:door.at});
  }
  const combined={...base,npcs:base.npcs.concat(npcs),
    gameplay:{...base.gameplay,actions:base.gameplay.actions.concat(checks)},
    sources:base.sources.concat(provenance),areas:base.areas.concat(areas),
    events:base.events.concat(events),links:base.links.concat(links)};
  // Run the standard semantic verifier on the expanded gameplay projection.
  // Additional presentation and alias fields were checked separately above.
  require('../compiler64/validate.cjs').validate({...combined,
    events:combined.events.map(({untilSuccess,...event})=>event),
    areas:combined.areas.map(({interior,...area})=>area)});
  const annex={version:1,digest:sha(JSON.stringify({base:base.revision,provenance,areas,events,npcs,links,checks}))};
  return {...combined,annex};
}
function verifyFronts(pack,environment){
  for(const room of pack.areas.filter(a=>a.interior)){
    if(room.interior.upper)continue;
    const link=pack.links.find(l=>l.to===room.id&&l.id.startsWith('enter-'));
    const matches=environment.areas[link.from].objects.filter(o=>o.kind==='building'&&
      o.role===room.interior.facade&&String(o.entrance)===String(link.at));
    check(matches.length===1,'displaced facade '+room.id);
  }
}
module.exports={compile,verifyFronts,plan,validate,paths};
