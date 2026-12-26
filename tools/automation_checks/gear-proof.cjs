'use strict';
// A run is published only by the final rename. Its name commits to a manifest,
// and that manifest pins the precise catalog, report and (when rendered) PNG.
const fs=require('node:fs'),path=require('node:path'),A=require('node:assert/strict');
const {createHash}=require('node:crypto'),{flags}=require('./gear-webgl.cjs');
const digest=b=>createHash('sha256').update(b).digest('hex');
const project=path.resolve(__dirname,'../..'),relative=p=>path.relative(project,p);
const runs=path.join(project,'private/recent-automation/gear/runs');
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const pairOrder=[['shortsword','dagger'],['dagger','shortsword']];
const loadouts={
 rogue:['#shortsword','#leather','#dagger','@star-brooch','@wayfinder-belt','@trail-pack'],
 fighter:['#mail','#longsword','#shield','@sun-satchel','@wayfinder-belt','@trail-pack']
};
const slots={'@star-brooch':'chest','@sun-satchel':'chest','@wayfinder-belt':'waist','@trail-pack':'back'};
function verify(catalog,report,image,legacy=false){
 const {mode,family,visibility:v}=report;
 A(catalog.v===1&&hash(catalog.registry)&&catalog.registry===report.registry,'Need matching prior registry');
 A(Object.keys(catalog.gear).length&&Object.entries(catalog.gear).every(([id,g])=>
   /^[a-z][a-z0-9-]*$/.test(id)&&typeof g.family==='string'&&/^[a-z][a-z0-9-]*$/.test(g.family)&&hash(g.hash)),'Invalid gear catalog');
 A.deepEqual(report.pairs.map(p=>[p.main,p.off]),pairOrder,'Missing paired checks');
 for(const p of report.pairs){
   A(Array.isArray(p.board)&&p.board.length===3&&p.board.every(label=>typeof label==='string'&&label),'Missing projection');
   A.deepEqual(p.board,p.room,'Changed projection');
 }
 A(['pairs','full','family'].includes(mode),'Unknown gear capture mode');
 A(mode==='family'?typeof family==='string'&&/^[a-z][a-z0-9-]*$/.test(family):family===null,'Invalid gear filter');
 if(mode==='pairs'){
   A(!v&&!report.controls&&!report.contact&&!image,'Unexpected rendered evidence');
   return;
 }
 A(hash(report.host)&&(legacy||hash(report.probe))&&hash(report.contact),'Missing render identity');
 A.deepEqual(report.controls,pairOrder.map(([hidden,retained])=>({hidden,retained})),'Missing Hide controls');
 const group=id=>id[0]==='#'?catalog.gear[id.slice(1)]?.family:slots[id];
 const expected=Object.entries(loadouts).filter(([,ids])=>!family||ids.some(id=>group(id)===family));
 A(expected.length&&v.rows.length===expected.length,'Incomplete loadout coverage');
 A(v.width===320&&v.height===338&&v.phase===1.25&&v.stride===.86,'Unexpected probe setup');
 let draws=0;
 for(const [i,{role,parts}] of v.rows.entries()){
   const [name,ids]=expected[i];
   A(role===name&&parts.length===ids.length,'Wrong role or incomplete gear');
   A.deepEqual(parts.map(p=>p.id).sort(),[...ids].sort(),'Unexpected or duplicated part');
   for(const {id,family,views} of parts){
     A(family&&group(id)===family,'Family does not match catalog');
     A.deepEqual(Object.keys(views).sort(),['front','rear'],'Missing gear angle');
     for(const {alone,stacked,lost} of Object.values(views)){
       A([alone,stacked,lost].every(n=>Number.isInteger(n)&&n>=0&&n<=v.width*v.height)&&
         lost<=alone&&alone-lost<=stacked,'Invalid gear pixel counts');
     }
   }
   draws+=4*(parts.length+1);
 }
 A(v.draws===draws,'Missing gear draws');
 A.deepEqual(v.review,flags(v.rows),'Review flags do not match observed pixels');
 A(Buffer.isBuffer(image)&&digest(image)===report.contact,'Gear image digest mismatch');
 A(image.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&image.readUInt32BE(16)===v.width*2&&
   image.readUInt32BE(20)===v.height*v.rows.length,'Wrong gear image or dimensions');
}
function directory(dir,create=false){
 // Reject linked parents before creating any private descendants.
 const parent=path.dirname(dir);
 if(parent!==dir&&!directory(parent,create))return false;
 let info=fs.lstatSync(dir,{throwIfNoEntry:false});
 if(!info&&create){
   try{fs.mkdirSync(dir,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
   info=fs.lstatSync(dir);
 }
 if(!info)return false;
 A(info.isDirectory(),'Refusing linked or invalid gear directory');
 return true;
}
function read(file){
 A(fs.lstatSync(file).isFile(),'Expected a regular gear evidence file');
 return fs.readFileSync(file);
}
const names=mode=>mode==='pairs'?['catalog.json','gear.json']:['catalog.json','gear.json','gear.png'];
const location=(dir,rendered)=>({run:relative(dir),image:rendered?relative(path.join(dir,'gear.png')):null});
const json=data=>Buffer.from(JSON.stringify(data,null,2)+'\n');
function publish({catalog,report,image},root=runs){
 verify(catalog,report,image);
 directory(root,true);
 const stage=fs.mkdtempSync(path.join(root,'.pending-'));
 try{
   const mode=report.mode,files={},data={'catalog.json':json(catalog),'gear.json':json(report),'gear.png':image};
   const write=(name,bytes)=>fs.writeFileSync(path.join(stage,name),bytes,{flag:'wx',mode:0o400});
   for(const name of names(mode)){
     write(name,data[name]);
     files[name]=digest(data[name]);
   }
   const id=[mode,Date.now(),stage.slice(-6)].join('-');
   const manifest=json({v:1,id,mode,files});
   write('manifest.json',manifest);
   const dir=path.join(root,id+'-'+digest(manifest));
   A(!fs.lstatSync(dir,{throwIfNoEntry:false}),'Gear run already exists');
   fs.chmodSync(stage,0o500);
   fs.renameSync(stage,dir);
   return location(dir,!!image);
 }catch(e){
   fs.chmodSync(stage,0o700);
   fs.rmSync(stage,{recursive:true});
   throw e;
 }
}
function full(dir,root=runs){
 dir=path.resolve(dir);
 A(path.dirname(dir)===root&&directory(dir),'Use a private gear run directory');
 const match=/^(full-\d+-[A-Za-z0-9]{6})-([a-f0-9]{64})$/.exec(path.basename(dir));
 A(match,'Use a full --webgl --capture run (no family filter)');
 const bytes=read(path.join(dir,'manifest.json'));
 A(digest(bytes)===match[2],'Gear manifest digest mismatch');
 const {v,id,mode,files}=JSON.parse(bytes);
 A(v===1&&id===match[1]&&mode==='full','Expected a matching full gear manifest');
 const data={};
 for(const name of names(mode)){
   data[name]=read(path.join(dir,name));
   A(digest(data[name])===files[name],'Gear digest mismatch for '+name);
 }
 const catalog=JSON.parse(data['catalog.json']),report=JSON.parse(data['gear.json']);
 A(report.mode===mode,'Mismatched gear mode');
 verify(catalog,report,data['gear.png']);
 return {catalog,report,...location(dir,true)};
}
function latest(root=runs){
 if(!directory(root))return null;
 const entries=fs.readdirSync(root).filter(n=>n.startsWith('full-')).sort().reverse();
 if(!entries.length)return null;
 // Never hide a corrupt or ambiguous latest run by picking a different one.
 A(!entries[1]||entries[0].split('-')[1]!==entries[1].split('-')[1],'Choose an explicit --run for simultaneous captures');
 return full(path.join(root,entries[0]),root);
}
module.exports={digest,verify,publish,full,latest,runs,relative,read};
