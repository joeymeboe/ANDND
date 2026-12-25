'use strict';
// Build an unselected desktop sibling. No network, systemd, Android, secret
// service or live journal operations. The existing host stays untouched.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {createHash}=require('node:crypto');
const {release,liveName}=require('../../mapmaking/v2/release/manage.cjs');
const bundle=require('../runtime/bundle.cjs'),pins=require('../runtime/reader41.json');
const root=path.resolve(__dirname,'../../..'),repo=path.join(root,'private/zerotier44');
const entry='campaign/session-zero44.cjs',catalog='private/mapmaking/v2/live';
const extra=['transport','pack/compile','pack/format','pack/index','pack/read',
  'sync/common','sync/desktop','sync/engine','sync/sqlite','sync/snapshots'].map(n=>'campaign/offline/'+n+'.cjs');
const hash=x=>createHash('sha256').update(x).digest('hex');
const check=(ok,reason)=>{if(!ok)throw Object.assign(Error(reason),{report:reason})};
const load=(dir,name)=>require(path.join(dir,'campaign',name+'.cjs'));
const deployed=text=>text.replaceAll("path.resolve(__dirname,'../private","path.resolve(__dirname,'../../..");
const exists=file=>!!fs.lstatSync(file,{throwIfNoEntry:false});

function regular(file){
  const s=fs.lstatSync(file);
  check(s.isFile()&&s.nlink===1&&s.uid===process.getuid()&&fs.realpathSync(file)===file,'Unsafe source file');
  return fs.readFileSync(file);
}
function inventory(dir){
  const files=new Map();
  function visit(rel){
    const file=path.join(dir,rel),s=fs.lstatSync(file);
    check(s.uid===process.getuid()&&fs.realpathSync(file)===file,'Unexpected source link or owner');
    if(s.isDirectory()){
      for(const name of fs.readdirSync(file))visit(path.join(rel,name));
      return;
    }
    // Only release code, static game assets and the reviewed catalog. Never
    // traverse the shared enrollment, provider state, saves or update tree.
    check(/^campaign\/[\w./-]+\.(?:cjs|json)$/.test(rel)||
      /^game\/[\w./-]+\.(?:js|cjs|css|ttf|txt|html|svg)$/.test(rel)||
      /^private\/mapmaking\/v2\/live\/(?:current|(?:objects|indexes)\/[a-f0-9]{64})\.json$/.test(rel),
      'Unexpected release input');
    files.set(rel,regular(file));
  }
  for(const part of ['campaign','game',catalog])visit(part);
  return files;
}
function digest(files){
  return hash(JSON.stringify([...files.keys()].sort().map(k=>[k,hash(files.get(k))])));
}
function expected(previous){
  const files=inventory(previous);
  // Never inherit an executable demo walker into the current service.
  // Prior releases remain untouched in their own directories.
  // Deploy only the rules used by the service. Older siblings also
  // carried a complete browser client, including obsolete input handlers.
  for(const name of files.keys())if(name.startsWith('game/')&&
    !Object.hasOwn(pins,name)&&name!=='game/content-packs/compat.js')files.delete(name);
  for(const part of ['dm-session40','dm-encounter40','room-session40','room-board40','session-return40'])
    files.delete('campaign/'+part+'.cjs');
  files.set('game/house-members.js',regular(path.join(root,'game/house-members.js')));
  const source=regular(path.join(root,entry)).toString();
  const marker="path.resolve(__dirname,'../private')";
  check(source.split(marker).length===2&&files.get(entry).includes("path.resolve(__dirname,'../../..')"),
    'Review endpoint and shared directory mapping');
  files.set(entry,Buffer.from(deployed(source)));
  const frame='campaign/mapmaking/v2/runtime/index.cjs';
  files.set(frame,regular(path.join(root,frame)));
  for(const name of extra)files.set(name,regular(path.join(root,name)));
  // Use the same reviewed projection for visible object groups and party sheets
  // on desktop and phone. Keep the deployment's private root mapping.
  const session='campaign/session-desktop40.cjs';
  files.set(session,Buffer.from(deployed(regular(path.join(root,session)).toString())));
  files.set('campaign/house-board-data.cjs',Buffer.from(deployed(regular(path.join(root,'campaign/house-board-data.cjs')).toString())));
  const travel=['dm-house-board43','game-runtime','dm-house-fittings43','dm-house-return43','connected-floors','room-house43','dm-house-crossings43','dm-house-incidents43','dm-house43','session-powers43',
    'room-walk','room-build/delivery/index','room-build/visibility/index','room-orbit','room-orbit-furnished',
    'mapmaking/v2/runtime/projection','mapmaking/v2/space/project','mapmaking/v2/space/sight'].map(part=>'campaign/'+part+'.cjs');
  const tactics=['continuous-space','unified-route','unified-combat','creature-sight','dm-house-awards43',
    'dm-house-battle43','dm-house-board43','dm-house-lifecycle43','session-spell-preview',
    'combat-space','combat-feedback','encounter-placement','encounter-turns','encounter-projection',
    'session-images43','session-restoration43','session-room-attacks'].map(part=>'campaign/'+part+'.cjs')
    .concat(['campaign/encounter-policies.json','game/creator-casting43.js','game/square-map.js','game/tactics-map.js','game/tactics.js']);
  for(const name of tactics){
    const bytes=regular(path.join(root,name));
    check(hash(bytes)===pins[name],'Review combat module '+name);
    files.set(name,bytes);
  }
  for(const name of [...travel,'game/room-travel.js']){
    const bytes=regular(path.join(root,name));
    check(files.has(name)&&hash(bytes)===pins[name],'Review travel module '+name);
    files.set(name,bytes);
  }
  return files;
}
function compareWorker(files){
  const graph=bundle.graph();
  for(const name of Object.keys(pins)){
    const text=bundle.reviewedSource(name);
    const source=name==='campaign/session-desktop40.cjs'?deployed(text):text;
    check(files.get(name)?.equals(Buffer.from(source)),'Reader differs from phone worker at '+name);
  }
  for(const name of graph.omitted)check(!files.has(name),'Worker omits released module '+name);
  const source=bundle.assemble(graph);
  return {source,worker:hash(source),pinned:Object.keys(pins).length};
}

// Start with a pending decision in the original reader. Verify that the
// worker can pull it, commit once, and move back to the original reader.
async function rehearse(previous,work,source){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'andnd-offline42-'));
  const directory=path.join(dir,'synthetic'),play='a'.repeat(32),width=320;
  let session,store,transport,app;
  function hosted(at){
    session?.close();
    const C=load(at,'game-runtime').Characters;
    session=load(at,'session-desktop40').openCampaigns(directory,load(at,'dm-house43').open(),C.house43);
    const wire=load(at,'session-zero44').playReply;
    return q=>JSON.parse(wire(session,'b'.repeat(32),{play,width,...q})).view;
  }
  try{
    const prior=hosted(previous),K=load(previous,'game-runtime').Characters.house43.creator;
    // Give the test party sight in the unlit entrance so a real grid
    // choice is available for the host bypass check.
    const elf=cls=>K.adjust({...K.defaults(cls),origin:'Elf'});
    const first=prior({op:'new',draft:K.party(elf('fighter'),elf('wizard'))});
    const offer=prior({op:'choose',operation:'1'.repeat(32),stamp:first.stamp,
      choice:first.actions.find(a=>a.verb==='go').id});
    check(offer.pending,'Expected a pending offer');
    const staged=hosted(work);
    check(staged({op:'resume'}).stamp===offer.stamp,'Pending decision changed');
    transport=load(work,'offline/transport').open({directory});
    const manifest=await transport.hello();
    check(manifest,'Staged worker did not prepare');
    const {size,generation}=manifest,pack=load(work,'offline/pack/index');
    pack.validate(manifest);
    const bytes=Buffer.alloc(size);
    let offset=0;
    while(offset<size){
      const reply=await transport.handle({op:'house-read',v:2,generation,offset,count:16});
      check(reply?.status==='house'&&reply.chunks.length,'Group transfer failed');
      for(const chunk of reply.chunks){
        const part=pack.decode(chunk,offset);
        part.copy(bytes,offset);offset+=part.length;
      }
    }
    const shell={};
    vm.compileFunction(source,['globalThis'])(shell);
    app=shell.HouseRuntime.install(bytes,manifest);
    store=load(work,'offline/sync/sqlite').open(path.join(dir,'phone'));
    const phone=app.sync({generation,store});
    const send=async q=>{
      const r=await transport.handle(q);
      check(r?.status==='sync','Sync replay rejected');return r.sync;
    };
    await phone.sync(play,send);
    const resumed=phone.play({op:'resume',play,width});
    check(resumed.stamp===offer.stamp,'Restored worker decision changed');
    const confirm=offer.actions.find(a=>a.verb==='confirm');
    check(confirm&&resumed.actions.some(a=>a.id===confirm.id&&a.verb==='confirm'),'Confirmation changed');
    const paid=phone.play({op:'choose',play,width,stamp:resumed.stamp,operation:'2'.repeat(32),choice:confirm.id});
    await phone.sync(play,send);
    check(phone.status(play).state==='synced'&&paid.revision===offer.revision+1&&
      staged({op:'resume'}).stamp===paid.stamp,'Staged host differs after confirmation');
    const grid=paid.actions.find(a=>a.verb==='step'||a.verb==='go'&&!a.exterior);
    check(grid,'Expected a grid decision at the entrance');
    let refused=false;
    try{staged({op:'choose',operation:'3'.repeat(32),stamp:paid.stamp,choice:grid.id})}
    catch{refused=true}
    check(refused&&staged({op:'resume'}).stamp===paid.stamp,'Direct desktop movement bypass');
    await transport.close();transport=null;
    check(hosted(previous)({op:'resume'}).stamp===paid.stamp,'Prior reader rollback failed');
    return {generation,size,reader:manifest.reader,revision:paid.revision,rollback:true,directGridRefused:true};
  }finally{
    await transport?.close();app?.close();store?.close();session?.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}

async function main(action,from,to,...rest){
  if(action!=='check'||rest.length||!from||!to||from===to)throw Error('Only read-only comparison is available during review');
  const previous=release(from),dest=to&&release(to);
  check(liveName()===from,'Review the selected service release');
  check(fs.realpathSync(repo)===repo&&fs.realpathSync(previous)===previous,'Unexpected release path');
  if(action==='stage')check(!exists(dest),'Destination exists. Use check or a fresh sibling');
  const files=expected(previous),snapshot=digest(files),{source,worker,pinned}=compareWorker(files);
  const summary={action,from,to,snapshot,worker,pinned};
  if(action==='check'){
    check(digest(inventory(dest))===snapshot,'Staged release differs from expected bytes');
    return summary;
  }
  const work=fs.mkdtempSync(path.join(repo,'.offline42-'));
  try{
    for(const [name,bytes] of files){
      const file=path.join(work,name);
      fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
      fs.writeFileSync(file,bytes,{flag:'wx',mode:0o600});
    }
    const result=await rehearse(previous,work,source);
    check(digest(inventory(work))===snapshot&&digest(expected(previous))===snapshot&&
      liveName()===from,'Release changed during rehearsal');
    if(action==='stage'){
      check(!exists(dest),'Destination changed while staging');
      fs.renameSync(work,dest);
    }
    return {...summary,...result};
  }finally{
    if(exists(work))fs.rmSync(work,{recursive:true,force:true});
  }
}
if(require.main===module){
  process.umask(0o077);
  main(...process.argv.slice(2)).then(result=>console.log(JSON.stringify(result)),error=>{
    console.error('Desktop staging held',error.report??error.code??error.name,error.stack?.match(/stage\.cjs:\d+/g));
    process.exitCode=1;
  });
}
