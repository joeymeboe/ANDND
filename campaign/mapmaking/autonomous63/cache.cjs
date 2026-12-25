'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const root=path.resolve(__dirname,'../../..');
const encode=JSON.stringify;
const bytes=x=>createHash('sha256').update(x).digest('hex');
const hash=x=>bytes(encode(x));
const disk=x=>bytes(fs.readFileSync(x));
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const mkdir=p=>fs.mkdirSync(p,{mode:0o700,recursive:true});
function write(file,obj,once=false){
  const tmp=file+'.'+randomUUID()+'.part';
  fs.writeFileSync(tmp,encode(obj),{flag:'wx',mode:0o600});
  if(!once){fs.renameSync(tmp,file);return true}
  try{fs.linkSync(tmp,file);return true}
  catch(e){if(e.code!=='EEXIST')throw e;return false}
  finally{fs.unlinkSync(tmp)}
}
function fingerprint(paths){
  function files(p){
    const f=path.resolve(__dirname,p);
    if(fs.statSync(f).isFile())return [[path.relative(root,f),disk(f)]];
    return fs.readdirSync(f,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))
      .flatMap(d=>d.isDirectory()||/\.(py|js|cjs|css|html|json)$/.test(d.name)?files(path.join(f,d.name)):[]);
  }
  return hash(paths.flatMap(files));
}
function versions(){
  const common=['./index.cjs','./cache.cjs'];
  const inputs={native:['./source.py','../source63'],trace:['./source.py','./geometry.py','../atlas63','../source63/extract.py'],
    brief:['./brief.cjs','../runner/brief','../v2/generate/contents/source.cjs'],
    graph:['./world.cjs','./regions.cjs','../v2/unified/index.cjs','../../continuous-space.cjs','../../../game/room-travel.js'],
    fit:['./world.cjs','./stock.cjs','../v2/generate/contents','../stock','../../room-build/placement','../../room-build/assets'],
    play:['./journey.cjs','../v2/unified/reader.cjs','../../unified-route.cjs'],
    pictures:['./visual.cjs','./visual-browser.cjs','../v2/unified/preview.cjs','../../../game'],
    check:['./check.cjs'],stage:['./stage.cjs','../v2/release/catalog.cjs']};
  const code=Object.fromEntries(Object.entries(inputs).map(([k,paths])=>[k,fingerprint([...common,...paths])]));
  return {code,digest:hash([code,process.version])};
}
function privateDir(p){
  const dir=path.resolve(p);
  const allowed=[path.join(root,'private/mapmaking/autonomous63'),'/tmp'].find(x=>dir.startsWith(x+'/'));
  if(!allowed)throw Error('private run directory required');
  let here=dir;
  while(!fs.existsSync(here))here=path.dirname(here);
  if(fs.realpathSync(here)!==here)throw Error('indirect directory');
  mkdir(dir);return dir;
}
const method='native-zero-inference-1';
function create(dir,version,events,after){
  const cache=privateDir(path.join(dir,'cache'));
  return async function run(name,inputs,fn,validate=()=>true){
    const pin=hash([name,inputs,method,version.code[name],process.version]),file=path.join(cache,pin+'.json');
    const start=performance.now();
    let data,hit=false,invalid=false;
    if(fs.existsSync(file)){
      try{
        const packet=read(file);
        if(packet.method!==method||packet.pin!==pin||packet.digest!==hash([pin,packet.data])||
          packet.data.modelCalls>0||!validate(packet.data))throw Error('invalid checkpoint');
        data=packet.data;hit=true;
      }catch{invalid=true}
    }
    if(!hit){
      data=JSON.parse(encode(await fn()));
      if(data.modelCalls>0||!validate(data))throw Error('invalid '+name+' result');
      write(file,{method,pin,data,digest:hash([pin,data])});
    }
    const event={name,pin,digest:hash(data),hit,invalid,ms:Math.round(performance.now()-start)};
    events.push(event);after?.(event);
    return data;
  };
}
module.exports={root,hash,disk,read,write,versions,privateDir,create,method};
