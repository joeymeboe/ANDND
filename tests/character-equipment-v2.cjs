'use strict';
// Catalog to renderer, offline. No party, scene, browser or save required.
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const vm=require('node:vm'),{createHash}=require('node:crypto');
const {read,compile}=require('../tools/character-assets/build.cjs');
const {catalog,inventory}=require('../tools/character-assets/catalog.cjs');
const assets=require('../game/hero-assets.js');
const game=file=>fs.readFileSync(path.join(__dirname,'../game',file),'utf8');
const sha=s=>createHash('sha256').update(s).digest('hex');
const source=catalog(),lib=read(),{code,summary}=compile(lib,{source});
const repeat=compile([...lib].reverse(),{source:{...source,items:[...source.items].reverse()}});
A.equal(sha(code),sha(repeat.code),'Catalog order changed the registry');
A.equal(sha(code),sha(game('hero-assets.js')),'Rebuild hero-assets.js');
A.equal(summary.catalogSHA256,sha(game('creator-gear.js')));
A.deepEqual(summary.unmapped,[],'Review the physical equipment without art');
A(summary.geometry.pointSets<summary.geometry.solids&&summary.geometry.indexSets<summary.geometry.solids);
for(const obj of [assets,assets.gear,assets.itemSlots,assets.items])A(Object.isFrozen(obj));
A.equal(assets.v,1);
const physical=source.items.filter(row=>row.attack||row.shield||row.armor);
A.deepEqual(Object.keys(assets.gear),physical.map(row=>row.type).sort());
A.equal(summary.equipment,physical.length);
A.deepEqual(summary.excluded,source.items.filter(row=>!physical.includes(row)).map(row=>row.type).sort());
const counts={main:0,off:0,body:0};
for(const row of physical){
 const g=assets.gear[row.type];
 A(Object.isFrozen(g));A.equal(g.label,row.name);
 A.equal(g.slot,row.attack?'main':row.shield?'off':'body');
 A.equal(g.kind,row.attack?.kind??(row.shield?'shield':'armor'));
 if(row.attack){
   A.equal(g.twoHanded,!!row.attack.twoHanded);
   A.equal(g.light,source.light.includes(row.type));
 }
 counts[g.slot]++;
}
A.equal(new Set(physical.map(r=>r.name)).size,physical.length,'Ambiguous equipment labels');
for(const [id,slot] of Object.entries({'sun-satchel':'chest','wayfinder-belt':'waist','trail-pack':'back','star-brooch':'chest'})){
 A.equal(assets.itemSlots[id],slot);A.equal(assets.yaw[id],slot==='back'?0:Math.PI);
}
A.deepEqual(Object.keys(assets.itemSlots),Object.keys(assets.items));
const fingerprints=new Map(),dimensions=new Map();
let stream;
assets.install({
 style(id,cloth,make){
  A(!fingerprints.has(id));stream=[];make();A(stream.length);
  fingerprints.set(id,sha(JSON.stringify([cloth,stream])));
  const points=stream.flatMap(a=>a.slice(0,3));
  const dimension=op=>[0,1,2].map(i=>op(...points.map(v=>v[i])));
  const min=dimension(Math.min),max=dimension(Math.max);
  A(min.every((n,i)=>Number.isFinite(n)&&Number.isFinite(max[i])&&n<max[i]),id);
  dimensions.set(id,{min,max,count:stream.length*3});
 },
 face(...args){stream.push(args)}
});
// Pre-upgrade Wayfarer and Sun Satchel. The digest includes triangle order,
// color, dye flags and cloth, independent of the generated storage layout.
A.equal(fingerprints.get('wayfarer'),'ce5359ad027794dc9a0397be72df720894a6df4b6b29a5435e50c36369b6bbc8');
A.equal(fingerprints.get('@sun-satchel'),'894996c53a3bc9a33e3168c0b46049d6f7ebc9697ad92694567c86b391a78bee');
const envelopes={
 main:[[-.35,-.58,-.67],[.35,.34,1.2]],off:[[-.33,-.26,-.33],[.33,.1,.33]],
 body:[[-.435,-.305,.65],[.435,.27,1.29]]
};
for(const [id,gear] of Object.entries(assets.gear)){
 const {min,max}=dimensions.get('#'+id),[lo,hi]=envelopes[gear.slot];
 A(min.every((v,i)=>lo[i]<=v&&max[i]<=hi[i]),id);
 if(gear.slot!=='body')A(min.every((v,i)=>v<0&&max[i]>0),'grip '+id);
 if(gear.slot==='off')A(min[1]<-.15&&min[0]<-.25&&max[0]>.25,'shield '+id);
}
for(const set of [['dagger','longsword','greatsword','longbow','crossbow','quarterstaff','handaxe'],
                 ['shield','wood-shield'],physical.filter(i=>i.armor).map(i=>i.type)]){
 A.equal(new Set(set.map(k=>fingerprints.get('#'+k))).size,set.length,'Repeated equipment stand-in');
}
const styles=vm.runInNewContext(game('hero-styles.js')+'\nHeroStyles;',{HeroAssets:assets});
const kit=styles.build();
let end=0;
for(const [id,{count}] of dimensions){
 const part=kit.styles[id];
 A(part&&part.count===count&&part.start>=end&&16*(part.start+count)<=kit.bytes.length,'Packed range '+id);
 end=part.start+count;
}
const kitLayers=styles.layers(kit,{v:3,items:['sun-satchel','star-brooch','wayfinder-belt','trail-pack'],
  gear:[{id:'dagger',slot:'off'},{id:'shield',slot:'main'},{id:'spear',slot:'stow'},{id:'plate',slot:'body'}]});
A.deepEqual([...kitLayers.keys()].sort(),['back','body','chest','off','stow','waist']);
A.equal(kitLayers.get('chest').id,'sun-satchel');A.equal(kitLayers.get('stow').part,kit.styles['#spear']);
const rejects=[];
function reject(label,fn,message){A.throws(fn,message,label);rejects.push(label)}
const one=(...items)=>({items,light:[]});
const dagger=source.items.find(r=>r.type==='dagger'),armor=source.items.find(r=>r.type==='plate');
reject('duplicate key',()=>inventory(one(dagger,dagger)),/Duplicate/);
reject('conflicting slots',()=>inventory(one({...armor,shield:true})),/Conflicting/);
reject('incompatible family',()=>inventory(one(armor),{plate:{family:'bow'}}),/Incompatible/);
reject('orphan override',()=>inventory(one(dagger),{spear:{family:'bow'}}),/Unused/);
reject('invalid tint',()=>inventory(one(dagger),{dagger:{accent:'bad'}}),/color/);
reject('no length setting',()=>inventory(one({...dagger,type:'club'}),{club:{length:.5}}),/No length/);
reject('oversize',()=>compile(lib,{source:one(dagger),overrides:{dagger:{length:4}}}),/Outside main/);
reject('collision',()=>compile(lib,{source:one({...dagger,type:'wayfarer'}),overrides:{}}),/Equipment ID conflict/);
for(const slot of ['waist',null]){
 const edited=structuredClone(lib);
 edited.flatMap(e=>e.items||[]).find(i=>i.id==='sun-satchel').slot=slot;
 reject('bad socket '+slot,()=>compile(edited,{source:one(),overrides:{}}),/Conflicting accessory|Unknown accessory/);
}
const unknown={type:'test-device',name:'Test device',attack:{kind:'ranged',die:0,special:true}};
const missing=compile(lib,{source:one(unknown),overrides:{}});
A.deepEqual(missing.summary.unmapped.map(x=>x.id),['test-device']);
A(!missing.code.includes('test-device'));
const addition=inventory(one({...dagger,type:'test-sword',name:'Test sword'},unknown),{'test-device':{family:'sling'}});
A.deepEqual(addition.rows.map(r=>r.meta.family),['sling','blade']);
console.log(JSON.stringify({registry:sha(code),catalog:summary.catalogSHA256,catalogRows:source.items.length,
 equipment:counts,inventoryOnly:summary.excluded.length,unmapped:summary.unmapped,ranges:dimensions.size,
 legacy:['wayfarer','sun-satchel'],cosmetics:assets.itemSlots,geometry:summary.geometry,bytes:summary.bytes,
 rejected:rejects,explicitlyUnmapped:missing.summary.unmapped,reproducible:true},null,2));
