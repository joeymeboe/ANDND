// Desktop only. Read the separate local fixture survey. The DM owns any
// changes of state, costs, approach, visibility, capacity and travel rules.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {isDeepStrictEqual:eq}=require('node:util');
const G=require('./room-geometry43.cjs');
const revision='1b38580b8fefeb975174e43b72b28b92c4ff540f6ef2a8a9b43642b9adf56859';
const ok=value=>{if(!value)throw Error('Local fixtures unavailable')};
function freeze(v){
  if(v&&typeof v==='object'){
    for(const item of Object.values(v))freeze(item);
    Object.freeze(v);
  }
  return v;
}
function load(){
  try{
    const base=path.resolve(__dirname,'../private');
    const file=path.join(base,'campaigns/production-maps/house43/fittings.json');
    ok(fs.realpathSync(file)===file);
    for(let p=file;p!==path.dirname(base);p=path.dirname(p)){
      const s=fs.lstatSync(p);
      ok(s.uid===process.getuid()&&!(s.mode&0o077)&&(p===file?s.isFile()&&s.nlink===1:s.isDirectory()));
    }
    const bytes=fs.readFileSync(file);
    ok(G.hash(bytes)===revision);
    const f=JSON.parse(bytes),g=G.load(G.full);
    const {pins,sources}=require('./dm-house-sources43.cjs'),{rules}=sources();
    ok(f.format==='andnd.fittings.43'&&f.authority==='authoring-only'&&!f.permissions.length);
    ok(f.full===G.full&&g.edition===f.edition&&f.inputs.inventory===pins.inventory&&f.inputs.rules===pins.rules);
    ok(f.inputs.raster===g.inputs['../stage5/map-native.png']&&f.proof.lift===rules.special.lift.source);
    ok(f.proof.walls===rules.proofs.breach&&f.proof.heat===rules.proofs.smoke);
    const open=(id,q)=>g.places[id].cells.some(c=>!c.solid&&eq(c.at,q));
    ok(eq(Object.keys(f.lift).sort(),[...rules.special.lift.at].sort()));
    for(const [id,v] of Object.entries(f.lift))ok(v.source===g.places[id].source&&open(id,v.at));
    for(const id of Object.keys(f.heat))ok(g.places[id].status==='measured');
    const ids=new Set();
    for(const {id,a,b,at,landing} of f.walls){
      ok(!ids.has(id)&&a!==b&&open(a,at)&&open(b,landing)&&at[0]===landing[0]);
      ok(Math.abs(at[1]-landing[1])+Math.abs(at[2]-landing[2])===1);
      ok(!Object.values(g.endpoints).some(e=>eq(e.at,at)&&eq(e.landing,landing)));
      ids.add(id);
    }
    const {authority,permissions,full,edition,lift,heat,walls}=f;
    return freeze({revision,authority,permissions,full,edition,lift,heat,walls});
  }catch{throw Error('Local fixtures unavailable')}
}
module.exports=Object.freeze({load,revision});
