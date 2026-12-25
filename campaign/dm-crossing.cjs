'use strict';
// Host-only comparison of one proposed step in an existing, protected
// rehearsal. Nothing here advances a writer, issues a grant or reveals cells.
const fs=require('node:fs'),path=require('node:path');
const {check,fields,plain,digest}=require('./rules-expansion/record.cjs');
const {Area:A,AreaPlay:P}=require('./game-runtime.cjs');
const {load}=require('./production-source/intro-next-handoff.cjs');
const {bind}=require('./room-discovery35.cjs');
const tag=x=>digest(A.canonical(x));
const population='ae8cce08d6a45cb9bf46c15c3a380284deb0665e345f4131d933f5bec1db1fea';
const procedure='15d0bebb1c35adff0e99e1873a2ea96588d13314bc29ee88e69493ae7ffe309b';
const internal=path.resolve(__dirname,'../private/campaigns');
function read(name){
  const file=path.join(internal,name);
  check(file.startsWith(internal+'/')&&fs.realpathSync(file)===file);
  for(let p=file;p!==path.dirname(path.dirname(internal));p=path.dirname(p)){
    const s=fs.lstatSync(p);
    check(s.uid===process.getuid()&&!(s.mode&0o077)&&(p===file?s.isFile()&&s.nlink===1:s.isDirectory()));
  }
  return fs.readFileSync(file,'utf8');
}
function approval(pin){
  const raw=read('production-source/connection-'+pin+'.json');
  check(digest(raw)===pin);
  const doc=JSON.parse(raw);
  check(doc.authority==='authoring-only'&&!doc.permissions.length);
  for(const [rel,h] of Object.entries(doc.code))
    check(digest(fs.readFileSync(path.join(__dirname,'..',rel)))===h);
  return doc;
}
function compare(role,latest){
  check(role==='editor'&&typeof latest==='function');
  const plan=approval(procedure),draft=approval(population);
  const {basis,chains,controls,restrict}=draft.attachments;
  check(plan.inventory===population&&plan.reader===basis&&chains.length===2);
  check(!Object.values(draft.approvals).some(Boolean));
  const loader=load();
  check(tag(loader.controls)===tag(controls)&&tag(loader.restrict)===tag(restrict));
  const staged=read('production-maps/intro.andnd'),area=A.read(staged);
  const graph=read('production-source/optical-v1/connection-join35.json');
  const refs=read('production-source/optical-v1/intro-reference34.json');
  const geo=read('production-maps/31/intro-geometry35.json');
  let source=null;
  const world=bind(role,staged,graph,refs,geo,()=>source);
  function inspect(){
    // 'latest' is supplied only by the owner after authenticating the
    // procedure, fixed-order checkpoint, current slot and movement position.
    const h=latest();
    fields(h,['slot','head','actor','position','stamp','order','cursor','action','checkpoint','previous']);
    const {slot,actor,order,cursor,position,action,checkpoint}=h;
    check(Number.isSafeInteger(order)&&order>=0&&order<2);
    check(Number.isSafeInteger(cursor)&&cursor>=0&&cursor<chains[order].length);
    check(slot.play.play===String(6+order).repeat(24)&&slot.board===null&&slot.draft==='');
    check(slot.play.actor===actor&&position.actor===actor&&tag([h.head,position,order,cursor,checkpoint])===h.stamp);
    fields(checkpoint,['key','cursor']);
    check(checkpoint.cursor===cursor&&/^[a-f0-9]{64}$/.test(checkpoint.key));
    const trial='ab'[order].repeat(24);
    check(cursor===0?h.previous==='opening':typeof h.previous==='string'&&/^[a-f0-9]{64}$/.test(h.previous));
    check(checkpoint.key===tag([basis,trial,cursor,h.previous]));
    const current={play:slot.play,position};
    const move=P.options(area,current.play).findIndex(x=>x.verb==='go'&&x.id===action.route);
    check(move>=0);
    source={slot,actor,head:h.head};
    try{
      const view=world.capture(),choice=view.movements.find(x=>x.index===move);
      check(choice&&!view.paused&&view.chart===null);
      const checked=world.recheck(view,choice);
      check(checked.index===move&&!checked.permissions.length);
      const match=loader.visit(order*41+cursor,current,action,checked.mode);
      const {proof,next}=match;
      check(tag(proof)===chains[order][cursor]&&next.play.revision===slot.play.revision+1);
      check(match.exception===(checked.mode==='review-named'));
      const stamp=tag([proof,tag(current),tag(next)]);
      const nextKey=tag([basis,trial,cursor+1,stamp]);
      const receipt=tag([procedure,population,checkpoint,h.stamp,actor,view.scope,choice,stamp,nextKey]);
      return {ticket:{index:move,mode:checked.mode,receipt,chart:null,permissions:[]},
        expected:{key:nextKey,cursor:cursor+1},previous:stamp,position:tag(next.position),play:tag(next.play)};
    }finally{source=null}
  }
  // Convert all errors, including lower-level assertion details, to a
  // redacted refusal before anything can be sent to a caller.
  function closed(fn){
    try{return fn()}catch{throw new Error('Unavailable reviewed crossing.')}
  }
  function preview(){return closed(()=>inspect().ticket)}
  function recheck(ticket){
    return closed(()=>{
      plain(ticket);
      const v=inspect();check(tag(ticket)===tag(v.ticket));
      return {expected:v.expected,previous:v.previous,play:v.play,position:v.position,chart:null,permissions:[]};
    });
  }
  return Object.freeze({preview,recheck});
}
module.exports={compare(...args){
  try{return compare(...args)}catch{throw new Error('Unavailable review.')}
}};
