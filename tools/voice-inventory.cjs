'use strict';
// Offline preparation only. Never accepts a play, a save path, an audience,
// a transcript, a service, or a text-to-speech command.
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {digest:sha,check,integer}=require('../campaign/rules-expansion/record.cjs');
const root=path.resolve(__dirname,'..'),base=path.join(root,'private','overnight','voices');
const pin=data=>sha(JSON.stringify(data)),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const locale='en-US';
function inventory(x,edition){
  const {brief}=require('../campaign/dm-house-rooms43.cjs');
  const rows=new Map(),{rooms,actions,actors}=x.rules;
  check(hex(edition));
  function record(kind,location,variant,role,speaker,text,reason=null){
    const passage=pin(['house-speech-1',kind,location,variant,role,speaker,locale]);
    const textDigest=sha(text),revision=pin([edition,passage,textDigest]);
    check(!rows.has(passage));
    if(!text.trim()||text.length>450||/[<>\x00-\x1f]/.test(text))reason='outside-caption-contract';
    rows.set(passage,{passage,revision,kind,location,variant,role,speaker,locale,textDigest,text,reason});
  }
  // Deliberately enumerate formatter inputs, not playable histories. The same
  // rendered text under several conditions is a single variant per location.
  for(const [location,r] of Object.entries(rooms)){
    const outcomes=r.sound?['base','before','fulfilled','refusal','first','demand']:['base'];
    const seen=new Map();
    for(const phase of outcomes)for(const visibility of ['lit','dark','smoke']){
      const world={dais:phase!=='before',firstTurn:phase==='first',smoke:visibility==='smoke'?[location]:[]};
      const resolution=phase==='fulfilled'?phase:phase==='first'||phase==='refusal'||phase==='base'&&r.sound?'refusal':null;
      // Strip unrelated item controls. canSee short-circuits on an unpositioned
      // lit probe or a non-alive probe. Neither one represents a real member.
      const state={actor:'hero',members:{hero:{place:location,status:visibility==='dark'?'down':'alive',
        seen:[],facts:[],lines:[]}},world,spirits:[],owners:{},cleared:phase==='base'?{mound:true}:{},resolution};
      const source={...x,rules:{...x.rules,rooms:{[location]:{...r,rules:[]}}}};
      const {text}=brief(state,source);
      if(!seen.has(text))seen.set(text,[]);
      seen.get(text).push(visibility+'-'+phase);
    }
    record('room',location,'exact','narrator','narrator',r.line);
    for(const [text,conditions] of seen){
      if(text===r.line)continue;
      record('room',location,conditions[0],'narrator','narrator',text,'conditional-or-mixed');
    }
    if(location===x.inventory.entry){
      const state={actor:'hero',members:{hero:{place:location,status:'alive',seen:[],facts:[],lines:[]}},
        world:{vanish:true},spirits:[],owners:{},cleared:{}};
      const source={...x,rules:{...x.rules,rooms:{[location]:{...r,rules:[]}}}};
      const {text}=brief(state,source);
      if(!seen.has(text))record('room',location,'changed-entry','narrator','narrator',text,'conditional-or-mixed');
    }
  }
  for(const [id,a] of Object.entries(actions)){
    const known=a.person&&actors.includes(a.person);
    const reason=!a.person?'unclassified-action':!known?'unknown-speaker':
      a.skill||a.on==='wait'?'roll-prefixed':null;
    record('action',id,'source',known?'npc':null,known?a.person:null,a.line,reason);
  }
  return [...rows.values()].sort((a,b)=>a.passage.localeCompare(b.passage));
}
function quality(bytes){
  const word=i=>bytes.toString('latin1',i,i+4);
  return Buffer.isBuffer(bytes)&&bytes.length>=4454&&bytes.length<=441044&&bytes.length%2===0&&
    word(0)==='RIFF'&&bytes.readUInt32LE(4)===bytes.length-8&&word(8)==='WAVE'&&
    word(12)==='fmt '&&bytes.readUInt32LE(16)===16&&bytes.readUInt16LE(20)===1&&
    bytes.readUInt16LE(22)===1&&bytes.readUInt32LE(24)===22050&&bytes.readUInt32LE(28)===44100&&
    bytes.readUInt16LE(32)===2&&bytes.readUInt16LE(34)===16&&word(36)==='data'&&
    bytes.readUInt32LE(40)===bytes.length-44;
}
function binding(r,t){
  const profile=pin([t.voice,t.voiceRevision,locale]);
  const recording=pin([r.revision,profile,t.clip,t.clipRevision,t.direction,t.identityReview,t.rightsReview,t.consentReview]);
  return {profile,recording};
}
function reconcile(rows,takes,read){
  // Require explicit immutable references for all three private reviews.
  // Even a fully matching take remains pending human listening and signoff.
  const found=new Map(),profiles=new Map(),conflicts=new Set(),ids=new Set(rows.map(r=>r.passage));
  let retired=0;
  check(Array.isArray(takes)&&takes.length<=5000);
  for(const t of takes){
    check(hex(t.passage)&&!found.has(t.passage));found.set(t.passage,t);
    if(!ids.has(t.passage))retired++;
  }
  const result=rows.map(r=>{
    const t=found.get(r.passage);
    const hold=reason=>({...r,hold:reason});
    if(r.reason)return hold(r.reason);
    if(!t)return hold('no-reviewed-take');
    if(t.revision!==r.revision||t.textDigest!==r.textDigest||t.locale!==locale)return hold('stale-source');
    if(t.speaker!==r.speaker||t.role!==r.role||!hex(t.identityReview))return hold('identity');
    if(!hex(t.rightsReview)||!hex(t.consentReview))return hold('rights-or-consent');
    if(!hex(t.voice)||!integer(t.voiceRevision,1,65535)||!integer(t.clipRevision,1,65535)||
       !hex(t.clip)||!hex(t.direction))return hold('incomplete-take');
    const {profile,recording}=binding(r,t);
    if(t.recording!==recording)return hold('unbound-take');
    const bytes=read(t.clip);
    if(!quality(bytes)||sha(bytes)!==t.clip)return hold('invalid-media');
    if(profiles.has(r.speaker)&&profiles.get(r.speaker)!==profile)conflicts.add(r.speaker);
    profiles.set(r.speaker,profile);
    return {...r,hold:'listen',recording,profile,clip:t.clip,clipRevision:t.clipRevision,
      ms:Math.round((bytes.length-44)/44.1),size:bytes.length};
  });
  for(const r of result)if(r.hold==='listen'&&conflicts.has(r.speaker))r.hold='cast-conflict';
  const summary={rows:result.length,cast:new Set(rows.filter(r=>r.role==='npc').map(r=>r.speaker)).size,
    rooms:rows.filter(r=>r.kind==='room'&&r.variant==='exact').length,
    npcActions:rows.filter(r=>r.role==='npc').length,retired,holds:{},approved:0};
  for(const r of result)summary.holds[r.hold]=(summary.holds[r.hold]??0)+1;
  return {rows:result,summary};
}
function secure(file,dir=false){
  const s=fs.lstatSync(file);
  check(s.uid===process.getuid()&&!(s.mode&0o077)&&fs.realpathSync(file)===file&&
    (dir?s.isDirectory():s.isFile()&&s.nlink===1));
}
function prep(){
  process.umask(0o077);
  for(const d of [path.join(root,'private'),path.dirname(base),base,path.join(base,'clips')]){
    if(d!==path.join(root,'private')&&!fs.existsSync(d))fs.mkdirSync(d,{mode:0o700});
    secure(d,true);
  }
  const source=require('../campaign/dm-house-sources43.cjs'),x=source.sources();
  // open() computes the current rules digest from pinned authored inputs.
  // No start, restore, choose, session service or saved play is involved.
  const edition=require('../campaign/dm-house43.cjs').open().revision;
  const rows=inventory(x,edition),file=path.join(base,'takes.json');
  let takes=[];
  if(fs.existsSync(file)){secure(file);takes=JSON.parse(fs.readFileSync(file,'utf8'))}
  const data=reconcile(rows,takes,clip=>{
    const file=path.join(base,'clips',clip+'.wav');
    if(!fs.existsSync(file))return null;
    secure(file);
    return fs.statSync(file).size<=441044?fs.readFileSync(file):null;
  });
  const out=path.join(base,'ledger.json'),temp=path.join(base,randomUUID()+'.tmp');
  if(fs.existsSync(out))secure(out);
  fs.writeFileSync(temp,JSON.stringify({format:1,edition,pins:source.pins,...data},null,2)+'\n',{flag:'wx',mode:0o600});
  fs.renameSync(temp,out);
  console.log(JSON.stringify(data.summary,null,2));
}
if(require.main===module)try{check(process.argv.length===2);prep()}catch{
  console.error('Voice preparation stopped. Check pinned sources, private permissions and unique take IDs.');process.exitCode=1;
}
module.exports={inventory,reconcile,binding};
