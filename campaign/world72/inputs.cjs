'use strict';
// Index only authored source ingredients. No approved faces, prior artwork,
// solver output, player memory or save directory participates in discovery.
const fs=require('node:fs'),path=require('node:path');
const catalog=require('../mapmaking/v2/release/catalog.cjs');
const {hash}=require('../room-build/compiler/index.cjs');
const roots=['room-builder/v1','mapmaking/v2/finish','mapmaking/v2/generated',
 'mapmaking/v2/decisions','mapmaking/v2/benchmark21','mapmaking/v2/benchmark22',
 'mapmaking/v2/dress','mapmaking/v2/pair22','mapmaking/v2/manager'];
const fields={room:'room',indicators:'packet',brief:'brief',roles:'roles'};
function index(root=path.resolve(__dirname,'../../private')){
  const ids=Object.keys(catalog.current().rooms),lookup=catalog.lookup();
  const wanted=new Map(ids.map(id=>[id,lookup(id).scene.sources??{}]));
  const entries=new Map(),inputs=new Map(),hashes=new Set([...wanted.values()].flatMap(s=>Object.keys(fields).map(k=>s[k])));
  function offer(value){
    if(!value||typeof value!=='object')return;
    const h=hash(value);
    if(hashes.has(h))inputs.set(h,value);
  }
  offer({});
  for(const area of roots){
    const base=path.join(root,area);
    if(!fs.existsSync(base))continue;
    const scan=d=>{
      for(const item of fs.readdirSync(d,{withFileTypes:true})){
        const p=path.join(d,item.name);
        if(item.isDirectory()){
          if(!/^(built|visual|evidence|cache|render|live|approved|compiled|proof|previous|objects)/.test(item.name))scan(p);
        }else if(item.isFile()&&/entry|refined|pilot|packet|brief|recipe|registered|roles|intent|case-|markers|input|author/i.test(item.name)&&
           item.name.endsWith('.json')&&fs.statSync(p).size<1024*1024){
          const row=JSON.parse(fs.readFileSync(p,'utf8'));
          for(const obj of [row,row?.entry,row?.input?.entry]){
            if(!obj)continue;
            offer(obj);for(const key of Object.values(fields))offer(obj[key]);
          }
        }
      }
    };
    scan(base);
  }
  const missing={};
  for(const [id,pins] of wanted){
    const e={};
    for(const [pin,key] of Object.entries(fields)){
      if(inputs.has(pins[pin]))e[key]=inputs.get(pins[pin]);
      else (missing[id]??=[]).push(key);
    }
    if(!missing[id])entries.set(id,e);
  }
  return {entries,missing};
}
if(require.main===module){
 const {entries,missing}=index();
 console.log('Reproducible inputs',entries.size,'unmatched',Object.keys(missing).length,'den',entries.has('den'),'hall',entries.has('hall'));
 const counts={};
 for(const m of Object.values(missing))counts[m.join()]=(counts[m.join()]||0)+1;
 console.log(counts);
}
module.exports={index};
