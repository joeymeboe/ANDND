'use strict';
// Only this build-time reader touches disk. No campaign supplies a module,
// filesystem path, save key, template or executable content.
const fs=require('node:fs'),path=require('node:path');
const {compile}=require('../compiler64/index.cjs');
const {verify}=require('../compiler64/verify.cjs');
const root=path.join(__dirname,'../adventures');
const idPattern=/^[a-z][a-z0-9_-]{0,63}$/;
const text=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&!/[\x00-\x1f]/.test(s);
const builtins=new Map([['death-house','house'],['mine','mine-2014']]);
function check(pass,message){if(!pass)throw Error(message)}
function load(dir){
 const id=path.basename(dir);
 check(idPattern.test(id)&&!Object.hasOwn(Object.prototype,id),'invalid folder ID');
 const entries=fs.readdirSync(dir,{withFileTypes:true});
 const files=new Set(entries.map(e=>e.name));
 check(entries.every(e=>e.isFile()),'only regular files allowed');
 check(files.has('manifest.json'),'missing manifest.json');
 const read=name=>fs.readFileSync(path.join(dir,name),'utf8');
 const m=JSON.parse(read('manifest.json'));
 check(m&&m.version===1,'unsupported manifest version');
 check(m.id===id,'manifest ID must match folder');
 const reader=builtins.get(id)??'standard-2014';
 check(m.reader===reader,'unsupported reader or reserved campaign ID');
 const fields=['id','version','reader','title'];
 if(reader!=='house')fields.push('summary','credits','partyNote','entry');
 for(const key of Object.keys(m)){
   check(fields.includes(key),'unknown manifest field '+key);
   if(key!=='version')check(text(m[key]),'invalid '+key);
 }
 if(builtins.has(id))check(files.size===1&&text(m.title),'built-in requires only a titled manifest');
 if(reader==='house')return m;
 check(text(m.summary)&&text(m.credits),'missing summary or credits');
 if(reader==='mine-2014'){
   const pack=require('../../game/expedition65/data.js');
   require('../compiler64/expedition/intake.cjs').validate(pack);
   check(pack.id===m.id&&pack.title===m.title,'built-in identity mismatch');
   return {...m,count:Object.keys(pack.areas).length,pack};
 }
 const interiors=files.has('interiors.json');
 check(files.size===(files.has('world.json')?3:2)+Number(interiors)&&files.has('pack.json')!==files.has('adventure.notes'),
   'expected manifest.json and one pack.json or adventure.notes');
 const base=files.has('pack.json')?verify(JSON.parse(read('pack.json'))):compile(read('adventure.notes'));
 const world=files.has('world.json')?JSON.parse(read('world.json')):undefined;
 const pack=interiors?require('../interiors74/index.cjs').compile(base,JSON.parse(read('interiors.json')),world):base;
 check(pack.id===id&&(!m.title||m.title===pack.title),'pack identity mismatch');
 // Check runtime-specific constraints, including actor placement, before signing.
 validatePlacement(pack);
 const environment=require('../world72/index.cjs').environment(pack,world);
 if(interiors)require('../interiors74/index.cjs').verifyFronts(pack,environment);
 return {...m,title:pack.title,count:pack.areas.length,pack,environment};
}
// Validate static spatial and action references without instantiating a player.
function validatePlacement(pack){
 const {paths}=require('../interiors74/index.cjs');
 const rooms=new Map(pack.areas.map(a=>[a.id,a]));
 const actions=new Map([...pack.npcs,...pack.events,...pack.items].map(r=>[r.id,r]));
 for(const room of pack.areas){
   const handled=new Set();
   for(const row of room.interior?.actions||[]){
     const source=actions.get(row.id);
     check(source&&source.area!==room.id&&!handled.has(row.id),'invalid interior interaction');
     handled.add(row.id);
   }
 }
 const capacity=(id,at,count)=>{
   const room=rooms.get(id);
   check(room&&paths(room.grid,at).size>=count,'insufficient connected floor tiles');
 };
 capacity(pack.start,rooms.get(pack.start)?.spawn,2);
 for(const r of pack.links)capacity(r.to,r.arrival,2);
 for(const r of pack.encounters)capacity(r.area,r.at,3);
}
function authored(id){
 check(idPattern.test(id)&&!Object.hasOwn(Object.prototype,id),'invalid campaign ID');
 const dir=path.join(root,id);
 check(fs.realpathSync(dir)===dir&&fs.lstatSync(dir).isDirectory(),'invalid campaign source');
 return load(dir);
}
function catalog(directory=root){
 const result=[],ids=new Set();
 const entries=fs.readdirSync(directory,{withFileTypes:true});
 for(const item of entries.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
   if(item.name.startsWith('.'))continue;
   try{
     check(item.isDirectory(),'expected a campaign directory');
     const m=load(path.join(directory,item.name));
     check(!ids.has(m.id),'duplicate campaign ID');
     ids.add(m.id);result.push(m);
   }catch(e){throw Error('Campaign '+item.name+' — '+e.message,{cause:e})}
 }
 for(const id of builtins.keys())check(ids.has(id),'Missing required campaign '+id);
 return result.sort((a,b)=>Number(builtins.has(b.id))-Number(builtins.has(a.id)));
}
function script(directory){
 // The game is one inline HTML document. JSON.parse preserves data keys,
 // including names that would have special behavior in an object literal.
 const literal=JSON.stringify(JSON.stringify(catalog(directory))).replaceAll('<','\\u003c')
   .replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
 return 'const CampaignCatalog66=Area.freeze(JSON.parse('+literal+'));\n'+
   'const Mine65=CampaignCatalog66.find(c=>c.reader==="mine-2014").pack;';
}
module.exports={catalog,script,root,authored};
if(require.main===module){
 try{
   const rows=catalog(process.argv[2]);
   console.log(JSON.stringify(rows.map(({id,title,reader,count,pack})=>({id,title,reader,areas:count,revision:pack?.revision})),null,2));
 }catch(e){console.error(e.message);process.exitCode=1}
}
