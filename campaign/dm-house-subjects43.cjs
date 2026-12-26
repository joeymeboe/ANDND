'use strict';
// Only information already authorized by this reader can select a subject.
// The session layer owns the spell, price, confirmation and elapsed time.
const {isDeepStrictEqual:eq}=require('node:util');
const {check}=require('./rules-expansion/record.cjs');
const source=require('./dm-house-sources43.cjs');
const G=require('./room-geometry43.cjs');
const E=require('./dm-house-events43.cjs');
const rooms=require('./dm-house-rooms43.cjs');
const L=require('./dm-house-lifecycle43.cjs');
const ids=new Set(['detect-magic','divine-sense','detect-evil-and-good','detect-poison-and-disease','mage-hand']);
// There are no independent item coordinates. Require a path within the
// limit to every registered position, without crossing a room boundary.
// For retrieval allow enough movement to go out and return to the caster.
function covers(g,point,squares){
  if(!g||g.status!=='measured'||!point)return false;
  const cells=new Map(g.cells.filter(c=>!c.solid).map(c=>[c.at.join(),c]));
  if(!cells.has(point.join()))return false;
  const seen=new Set([point.join()]),todo=[[point,0]];
  for(const [at,n]of todo){
    if(n>=squares)continue;
    for(const next of cells.get(at.join()).neighbors){
      const key=next.join();
      if(!cells.has(key)||seen.has(key))continue;
      seen.add(key);todo.push([next,n+1]);
    }
  }
  return cells.size===seen.size;
}
// Field effects stay at their original point. Neither spell is a source
// of room names, terrain, discovery or new movement permissions.
function sensory(geo,s,k,at,light=false){
  return measuredLight(geo,s,k,at,light?2:0,false);
}
function measuredLight(geo,s,k,at,radius,carried){
  const m=s.members[k],g=geo?.places?.[m.place],pos=m.position;
  const point=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isSafeInteger);
  if(!point(at)||!point(pos)||(!carried&&!m.visited?.includes(m.place))||g?.status!=='measured'||g.hold||
     g.barriers?.length!==0||geo.floors?.[g.floor]?.fit?.feet!==5||!Array.isArray(g.cells))return false;
  const cells=new Map(g.cells.filter(c=>!c.solid).map(c=>[c.at.join(),c]));
  const edge=(a,b)=>cells.get(a.join())?.neighbors?.some(p=>eq(p,b));
  const both=(a,b)=>edge(a,b)&&edge(b,a);
  if(!cells.has(at.join())||!cells.has(pos.join())||pos[0]!==at[0])return false;
  if(!radius)return eq(at,pos)||Math.abs(at[1]-pos[1])+Math.abs(at[2]-pos[2])===1&&both(at,pos);
  // Room sight is all-or-nothing. A carried light can enter a new room,
  // but still has to cover every square without gaps or blocked corners.
  if(!eq(at,pos)||cells.size>(2*radius+1)**2||g.cells.length!==cells.size)return false;
  for(const {at:p} of cells.values()){
    if(p[0]!==at[0]||Math.max(Math.abs(p[1]-at[1]),Math.abs(p[2]-at[2]))>radius)return false;
    for(const axis of [1,2])if(p[axis]!==at[axis]){
      const prev=p.slice();prev[axis]+=Math.sign(at[axis]-p[axis]);
      if(!both(p,prev))return false;
    }
  }
  return true;
}
function beacon(geo,s,k,t){
  const m=s.members[k],viewer=s.members[t],light=m?.beacon,p=m?.position,q=viewer?.position;
  if(!Number.isSafeInteger(light?.until)||light.until<=s.clock||light.until>s.clock+3600||
     light.bright!==20||light.dimBeyond!==20||
     m.status!=='alive'||m.emerged||m.fallen||viewer?.status!=='alive'||viewer.emerged||viewer.fallen||
     m.place!==viewer.place||!q||!measuredLight(geo,s,k,p,(light.bright+light.dimBeyond)/5,true)||
     !geo.places[m.place].cells.some(c=>eq(c.at,q)))return;
  const feet=5*Math.max(Math.abs(p[1]-q[1]),Math.abs(p[2]-q[2]));
  return {level:feet<=light.bright?'bright':'dim',color:light.color};
}
// Only the signed detection supplement can establish a creature category.
function wardSources(policy){
  const kind=typeof policy?.category==='string'?policy.category.trim().toLowerCase():'';
  if(!['aberration','celestial','elemental','fey','fiend','undead'].includes(kind)||
     !Array.isArray(policy.manifestations))return [];
  return [0,1].filter(i=>policy.manifestations.includes(i));
}
// PHB 2014 pp. 211, 250, 267, 272 and 275. The host names one of the
// already present party members. Never offer a contact, a new target
// type, a route or a point supplied by the caller.
const ranges={aid:30,'healing-word':60,'prayer-of-healing':30,sanctuary:30,'shield-of-faith':60};
function measuredSupport(geo,nodes,s,k,t,id){
  if(s.fight||k!==s.actor||!['hero','ally'].includes(k)||t!==(k==='hero'?'ally':'hero')||
     !Object.hasOwn(ranges,id))return false;
  const a=s.members[k],b=s.members[t],place=a?.place,g=geo.places[place];
  if(!place||place!==b?.place||g?.status!=='measured'||g.hold||!Array.isArray(g.barriers)||
     !Array.isArray(g.cells)||!a.seen?.includes(place)||!a.cells?.some(p=>eq(p,a.position))||
     ![k,t].every(key=>{
       const m=s.members[key];
       return m.status==='alive'&&!m.emerged&&!m.fallen&&m.active!==false&&
         s.sheets[key]?.id===key&&s.sheets[key].hp>0;
     }))return false;
  const node=nodes?.[place];
  const cell=at=>node?.byAt?node.byAt.get(String(at)):g.cells.find(c=>eq(c.at,at));
  // A divider elsewhere in the room does not block this pair. A divider
  // crossing the line must win even over a contradictory neighbor record.
  const cuts=new Set();
  for(const wall of g.barriers){
    if(!Array.isArray(wall)||wall.length!==2||
       !wall.every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isSafeInteger)))return false;
    const [u,v]=wall;
    if(Math.abs(u[0]-v[0])+Math.abs(u[1]-v[1])!==1)return false;
    cuts.add(u+'/'+v);cuts.add(v+'/'+u);
  }
  const linked=(p,q)=>{
    const c=cell(p);
    return c?.solid===false&&!cuts.has(p.slice(1)+'/'+q.slice(1))&&c.neighbors?.some(v=>eq(v,q))===true;
  };
  if(!require('./paired-effects.cjs').clearLine(a.position,b.position,geo.floors?.[g.floor]?.fit?.feet,ranges[id],linked)||
     node?.sight?.(a.position,b.position)===false)return false;
  if(id==='sanctuary'||id==='aid')return true;
  const sight=require('./creature-sight.cjs');
  if(!E.canSee(s,k)||!sight.partyVisible(s,k,t))return false;
  // The existing prayer writer checks caster light and scheduled changes
  // throughout the interval. A momentary outline must also last to the end.
  return id!=='prayer-of-healing'||sight.partyVisible({...s,clock:s.clock+600},k,t);
}
function bind(x,geo){
  const policy=source.subjects(),r=x.rules;
  check(policy.format===1&&policy.edition===x.inventory.edition&&policy.revision===r.revision&&
    policy.readerRule===source.pins.rules&&policy.map===G.full&&geo.edition===policy.edition&&
    geo.revision===policy.revision&&policy.site===r.locations.attic);
  for(const [key,pin]of Object.entries(policy.chapter))check(pin===x.inventory.pages[key]);
  for(const key of [...policy.hand,...policy.magic]){
    const a=r.actions[key];
    check(a.op==='take'&&a.visual&&a.needs&&a.once==='world'&&a.at===r.items[a.grant].at);
    if(policy.hand.includes(key))check(!a.on&&!a.skill&&!a.minutes&&r.items[a.grant].units===1);
  }
  // Adjacent-only effects never inherit a ranged communication path.
  // Occupancy is expected for a recipient. It never authorizes travel.
  function reach(s,k,t,signal){
    if(k===t||![k,t].every(id=>id==='hero'||id==='ally'))return false;
    const a=s?.members?.[k],b=s?.members?.[t];
    if(a?.status!=='alive'||b?.status!=='alive'||a.emerged||b.emerged||
       !(s.sheets?.[k]?.hp>0&&s.sheets?.[t]?.hp>0)||a.place!==b.place)return false;
    const g=geo.places[a.place];
    if(g?.status!=='measured'||!a.position||!b.position)return false;
    const linked=(from,to)=>g.cells.some(c=>!c.solid&&eq(c.at,from)&&c.neighbors.some(v=>eq(v,to)));
    if(signal){
      const {mindLine,messageLine}=require('./paired-effects.cjs');
      const feet=geo.floors?.[g.floor]?.fit?.feet;
      if(!Array.isArray(g.cells))return false;
      if(signal==='message'){
        // Only a co-traveler in a measured, barrier-free room. Require
        // the same witnesses again before accepting a voluntary reply.
        if(!s.grouped||g.hold||g.barriers?.length!==0)return false;
        return messageLine(a,b,feet,linked);
      }
      return mindLine(a,b,feet,linked);
    }
    return linked(a.position,b.position)&&linked(b.position,a.position);
  }
  function match(s,k,id,ritualSeconds=606){
    const m=s?.members?.[k];
    if(!m||k!==s.actor||!ids.has(id)||!Object.hasOwn(r.rooms,m.place)||!L.quiet(s))return [];
    const g=geo.places[m.place];
    if(!m.position||!m.visited.includes(m.place)||g?.status!=='measured'||
       !g.cells.some(c=>!c.solid&&eq(c.at,m.position)))return [];
    const out=[];
    function add(which,label,resolve){
      const key=E.tag([source.additions.subjects,s.play,k,m.place,m.position,id,which]);
      out.push({key,label,resolve});
    }
    const report=(rows,line)=>E.effect(rows,'sense.'+id,k,[k],line);
    const visible=E.canSee(s,k)&&m.seen.includes(m.place);
    function exposed(key){
      const a=r.actions[key];
      return visible&&a.at===m.place&&m.facts.includes(a.needs)&&rooms.available(s,m,k,key,a,x);
    }
    if(id==='mage-hand'){
      for(const key of policy.hand)if(exposed(key)&&covers(g,m.position,3)){
        const a=r.actions[key];
        add(key,a.label,rows=>{
          rooms.interact(s,x,{op:'interact',key},rows,()=>check(false));
          check(s.owners[a.grant]===k&&s.counts[a.grant]===1);
        });
      }
    }else if(id==='detect-poison-and-disease'){
      add('gear','Check your carried supplies',rows=>{
        const hit=rooms.carried(s,k).some(item=>item.owner===k&&item.quantity>0&&
          item.type===policy.personal.type&&item.name===policy.personal.name);
        report(rows,hit?'You locate basic poison in your supplies.':
          'No poison or disease is confirmed in your carried supplies.');
      });
    }else if(id==='detect-magic'){
      const active=s.senses?.some(v=>v.id===id&&v.caster===k&&v.until>s.clock);
      add('items',active?'Inspect visible auras':'Check your gear and visible items',rows=>{
        const items=[];
        for(const key of policy.magic){
          const {grant}=r.actions[key];
          const held=s.owners[grant]===k&&s.counts[grant]>0;
          if(held||exposed(key)&&covers(g,m.position,6))items.push(r.items[grant].label);
        }
        // Only the second, explicit inspection can name a visible aura.
        // An item's stored spell is not evidence of the item's own school.
        const light=m.light?.kind==='magic'&&m.light.until>s.clock+(active?0:ritualSeconds);
        const line=!active?items.length||light?'You sense magic among the items you checked.':
          'No magic is confirmed among those items.':
          !visible?'You need a clear view to inspect an aura.':
          [items.length?'A faint aura surrounds '+items.join(', ')+'.':'',
           light?'Your magical light has an evocation aura.':''].filter(Boolean).join(' ')||
          'No aura is confirmed on the visible items.';
        report(rows,line);
      });
    }else{
      // Identical offer before and after a manifestation. Only confirmed
      // contact in the reviewed, unobstructed space can give a positive.
      add('present','Check visible presences here',rows=>{
        const sensed=visible&&m.place===policy.site&&!g.barriers.length&&
          covers(g,m.position,id==='divine-sense'?12:6)&&
          policy.manifestations.some(i=>s.spirits[i]==='present'&&rooms.location(s,x,i)===m.place);
        report(rows,sensed?(id==='divine-sense'?policy.category+' presence in this room.':
          'A presence registers here in this room.'):'No matching visible presence is confirmed here.');
      });
    }
    return out;
  }
  function targets(s,k,id){return match(s,k,id).map(({key,label})=>({key,label}))}
  function apply(s,k,id,key,rows,ritualSeconds){
    const target=match(s,k,id,ritualSeconds).find(v=>v.key===key);
    check(target&&Array.isArray(rows));
    target.resolve(rows);
    return true;
  }
  return Object.freeze({targets,apply,wardSources:()=>wardSources(policy),sensory:(s,k,at,light)=>sensory(geo,s,k,at,light),
    beacon:(s,k,t)=>beacon(geo,s,k,t),
    telepathy:(s,k,t)=>require('./mystic10/n117-contact.cjs').contact(geo,s,k,t),
    adjacent:(s,k,t)=>reach(s,k,t,false),
    support:(s,k,t,id)=>measuredSupport(geo,x.content?.nodes,s,k,t,id),
    mind:(s,k,t)=>reach(s,k,t,true),message:(s,k,t)=>reach(s,k,t,'message')});
}
// Explicit binding keeps public test fixtures independent of private input.
const standalone=[];
function reader(){return standalone[require('./dm-house-crossings43.cjs').version()]??=bind(source.sources(),require('./dm-house-crossings43.cjs').floorPlan(G.load(G.full)))}
function targets(s,k,id){
  if(!s?.members?.[k]?.position||!s.awards||!s.spirits||!ids.has(id))return [];
  return reader().targets(s,k,id);
}
function apply(...args){return reader().apply(...args)}
function adjacent(...args){return reader().adjacent(...args)}
module.exports={bind,targets,apply,adjacent,sensory,wardSources,measuredSupport,beacon:(s,k,t)=>reader().beacon(s,k,t)};
