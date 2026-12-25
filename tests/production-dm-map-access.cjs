// Read-only, fixed inputs. Failures are redacted even on malformed JSON.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {inspect,regions,locations,rehearsal}=require('../campaign/dm-map-access.cjs');
const read=name=>fs.readFileSync(path.resolve(__dirname,'../private/campaigns',name),'utf8');
const input=name=>JSON.parse(read(name+'.json'));
try{
  const i={source:read('stage7/interior/outcome.json'),staged:read('production-maps/intro.andnd'),
    manifest:input('production-maps/intro'),review:input('production-source/intro')};
  const checked=inspect(i),marks=input('production-maps/landmarks');
  const registered=locations(i,marks);
  const trials=[input('stage7/interior/journey').end,...input('stage7/interior/consequence').map(t=>t.snapshot)];
  const hashes=[require('../game/ferry.json').digest];
  const staged=rehearsal(i,trials,hashes);
  const s=input('production-source/regions'),saved=input('production-maps/regions');
  const m=require('../campaign/room-register.cjs').register(s),aligned=regions(s,m);
  const bindingCount=doc=>doc.regions.reduce((n,r)=>n+r.bindings.length,0);
  const stored={current:false,sourceBindings:bindingCount(m),savedBindings:bindingCount(saved)};
  if(saved.revision===m.revision){regions(s,saved);stored.current=true}
  else{
    // Older authoring packet. Do not use it as a source of authority.
    const {isDeepStrictEqual:eq}=require('node:util');
    for(const [i,r] of m.regions.entries()){
      const old=saved.regions[i];
      if(!['keys','units','id','authority','figures'].every(k=>eq(r[k],old[k]))||
          !old.bindings.every(b=>r.bindings.includes(b)))throw Error();
    }
    if(saved.regions.length!==m.regions.length||stored.savedBindings>=stored.sourceBindings)throw Error();
    if(process.argv.includes('--require-current'))throw Error();
  }
  let denied=0;
  function reject(fn){try{fn()}catch{denied++;return}throw Error()}
  for(const change of [x=>x.source+=' ',x=>x.staged=x.staged.slice(0,-3),
    x=>x.manifest.routes[0].source.from[0]++,x=>x.manifest.places[0].party.reverse(),
    x=>x.manifest.places.pop(),x=>x.review.authority='approved',
    x=>x.review.routes[0].needs.push('invalid'),x=>x.review.places[0].encounters.push('invalid')]){
    const copy=structuredClone(i);change(copy);reject(()=>inspect(copy));
  }
  for(const change of [x=>x.regions.pop(),x=>x.regions[0].authority='approved',
    x=>x.regions[0].bindings.push('invalid'),x=>x.summary.packages++]){
    const copy=structuredClone(m);change(copy);reject(()=>regions(s,copy));
  }
  for(const change of [p=>p.bindings[0].stagingSeats[0][0]++,p=>p.bindings[0].roomMetric=true,
      p=>p.bindings.find(r=>r.sourceKey).sourceKey=null,p=>p.bindings[0].stagingLevel++,
      p=>p.bindings[0].stagingCells++,p=>p.verifiedEndpointIDs--]){
    const copy=structuredClone(marks);change(copy);reject(()=>locations(i,copy));
  }
  const mismatch=structuredClone(trials[0]);mismatch.play.history[0].audience.push('other');
  reject(()=>rehearsal(i,[mismatch],hashes));
  console.log(JSON.stringify({checked,registered,staged,aligned,stored,tamperRefusals:denied,livePlays:0}));
}catch(e){
  const loc=String(e.stack).match(/(?:production-)?dm-map-access\.cjs:\d+:/g);
  console.error('Handoff validation failed at test lines '+(loc?.join(',')??'unknown'));
  process.exitCode=1;
}
