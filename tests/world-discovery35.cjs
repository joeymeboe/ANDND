// No real writer or persistent play. Keep spellings and coordinates local.
'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {Area:A,AreaPlay:P}=require('../campaign/game-runtime.cjs');
const {bind}=require('../campaign/room-discovery35.cjs');
const {route}=require('./production-source/party-decisions31.cjs');
const {tag}=require('./production-source/route-matrix.cjs');
function main(){
 const read=name=>{
   const f=path.resolve(__dirname,'../private/campaigns',name),s=fs.lstatSync(f);
   a(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&!(s.mode&0o077)&&s.nlink===1&&fs.realpathSync(f)===f);
   return fs.readFileSync(f,'utf8');
 };
 const raw=read('production-maps/intro.andnd'),area=A.read(raw);
 const ref=read('production-source/optical-v1/intro-reference34.json');
 const graph=read('production-source/optical-v1/connection-join35.json');
 const geom=read('production-maps/31/intro-geometry35.json');
 let position,reads=0,rejected=0,visits=0,checked=0,named=0,paired=0,absent=0,solo=0,first;
 const latest=()=>{
   reads++;
   const slot={area,play:position,board:null,draft:''};
   return {slot,head:tag(slot),actor:position.actor};
 };
 const make=(fn=latest)=>bind('editor',raw,graph,ref,geom,fn);
 const reviewer=make(),seen=new Set();
 const deny=fn=>{a.throws(fn);rejected++};
 for(let i=0;i<5;i++){
   const args=['editor',raw,graph,ref,geom,latest];args[i]+=' ';deny(()=>bind(...args));
 }
 for(const i of [0,1]){
   route(i,(current,proposal)=>{
     if(!proposal.receipt)return;
     position=current.play;
     const start=reads,packet=reviewer.capture();
     a.equal(reads,start+1);a.equal(packet.chart,null);a.deepEqual(packet.permissions,[]);
     const restored=structuredClone(latest());
     a.deepEqual(make(()=>restored).capture(),packet);visits++;
     const options=P.options(area,position);
     const pick=packet.movements.find(m=>options[m.index].id===proposal.action.route);
     if(!pick){
       // A reviewed interleaved order can carry a movement permission which
       // this particular actor has no right to discover from the reader.
       const link=area.routes.find(r=>r.id===proposal.action.route);
       a(link.needs?.length&&!link.needs.every(x=>position.known[position.actor].includes(x)));
       absent++;return;
     }
     const n=reads,proof=reviewer.recheck(packet,pick);a.equal(reads,n+1);
     a.equal(proof.mode,proposal.receipt.segment.mode==='named'?'review-named':'review-approach');
     a.equal(proof.index,pick.index);a.equal(proof.chart,null);a.deepEqual(proof.permissions,[]);
     a.deepEqual(Object.keys(proof).sort(),['chart','index','mode','permissions','scope']);
     seen.add(tag([position.at[position.actor],options[pick.index].id]));
     checked++;if(proof.mode==='review-named')named++;if(pick.paired)paired++;else solo++;
     if(!first){
       first={packet,pick};
       deny(()=>reviewer.recheck({...packet,chart:{}},pick));
       for(const patch of [{paired:!pick.paired},{index:-1},{mode:'move'},{receipt:'altered'},{at:[0,0]}])
         deny(()=>reviewer.recheck(packet,{...pick,...patch}));
       deny(()=>make(()=>({...restored,head:'0'.repeat(64)})).capture());
       deny(()=>make(()=>({...restored,actor:'unknown'})).capture());
     }else if(first.packet.scope!==packet.scope&&rejected<18)deny(()=>reviewer.recheck(first.packet,first.pick));
   });
 }
 a.equal(visits,82);a.equal(checked+absent,visits);a(named&&paired&&solo);
 console.log('PASS 32 reciprocal control bindings •',visits,'fixture head restores •',seen.size,'distinct directions');
 console.log('PASS',checked,'review indices including',named,'named only and',paired,'paired •',absent,'withheld •',rejected,'altered requests refused');
 console.log('HOLD chart stays null at every step. No writer, terrain, actor placement, charge, landing or visibility grant.');
}
try{main()}catch(e){
 console.error('HALT discovery join',e.name,String(e.stack).split('\n').flatMap(s=>s.match(/(?:room-discovery35|world-discovery35|dm-discovery|party-decisions31)\.cjs:\d+/g)||[]).slice(0,5).join(' '));
 process.exitCode=1;
}
