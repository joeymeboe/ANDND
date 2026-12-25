// Compile the reviewed example or package an already normalized, reviewed local area.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const A=require('../game/area.js');
const pkg=()=>A.parse(fs.readFileSync(path.join(__dirname,'example/package.json'),'utf8'));
const source=()=>fs.readFileSync(path.join(__dirname,'example/source.md'),'utf8');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
function ferry(p=pkg(),raw=source()){
 const check=A.valid;
 const chunks=raw.split('\n---\n');
 check(chunks.length===3&&p.format===1&&p.campaign==='last-ferry'&&p.revision==='r1','edition');
 const expected=['u.open','u.plan','u.end','u.alt'];
 check(p.sources.length===2&&p.units.length===4,'inventory');
 for(const [n,id] of ['book','long'].entries()){
   const s=p.sources.find(r=>r.id===id);
   check(s&&s.enabled===(n===0)&&sha(raw)===s.containerFingerprint&&sha(chunks[n+1])===s.fingerprint,'source bytes or layer');
 }
 for(const [n,id] of expected.entries()){
   const u=p.units.find(r=>r.id===id),alt=n===3;
   check(u&&u.status===(alt?'excluded':'reviewed')&&u.source===(alt?'long':'book')&&
     chunks[alt?2:1].includes('## '+u.locator),'reviewed coverage');
 }
 const rec=new Map(p.records.map(r=>[r.id,r]));
 check(p.records.length===14&&rec.size===14&&!p.issues.some(i=>i.severity==='blocker'&&i.status==='open'),'record count or blocker');
 for(const r of rec.values()){
   check(r.kind===r.id.split('.')[0]&&r.basis==='explicit'&&r.access==='gm'&&r.evidence.length&&
     r.evidence.every(k=>expected.slice(0,3).includes(k)),r.id+' evidence');
   const links=JSON.stringify(r.data).match(/\b[a-z]+\.[a-z]+\b/g)||[];
   check(r.refs.length===new Set(links).size&&r.refs.every(k=>rec.has(k)&&links.includes(k)),r.id+' refs');
 }
 // Reordering is immaterial. Changing an approved instruction requires a new conversion review.
 const trusted=pkg();
 for(const r of trusted.records)check(A.canonical(rec.get(r.id))===A.canonical(r),r.id+' changed after review');
 const row=k=>rec.get(k).data;
 const c=row('quest.ferry').clock,token=row('item.token'),ladder=row('route.ladder'),keeper=row('npc.tess'),
   signal=row('fact.signal'),show=row('event.show'),ring=row('event.ring');
 const a={format:1,campaign:p.campaign,area:'tower',rules:'5e-2014',revision:1,title:'The Last Ferry',entry:ladder.from,
   places:[{id:ladder.from,name:row(ladder.from).name,text:'A ferry waits beyond the fog. The keeper watches the water, tapping two fingers on the rail.'},
     {id:ladder.to,name:row(ladder.to).name,text:'The bell rope hangs within reach. Below, the ladder disappears into the fog.'}],
   routes:[{id:'route.ladder',from:ladder.from,to:ladder.to,label:'Climb the ladder',back:'Climb down'}],
   people:[{id:show.to,name:keeper.name,at:keeper.at,text:'The ferry is still out there. Show me the brass token and I’ll give you the signal.'}],
   items:[{id:show.requiresHeld,name:token.name,at:token.at}],
   facts:[{id:show.fact,text:'The keeper taught you the signal. Ring twice, both short.',knows:signal.initialKnowers}],
   events:[{id:'event.show',on:'show',person:show.to,item:show.requiresHeld,fact:show.fact},
     {id:'event.ring',on:'ring',at:ring.at,label:'Ring the bell',pattern:signal.pattern.map(n=>n[0]).join(''),text:'A low horn answers. The ferry noses out of the fog and draws alongside the pier.'},
     {id:'event.divert',on:'deadline',text:'The tide turns. The ferry changes course and its lantern fades into the mist.'}],
   clock:{unit:c.unit,limit:c.deadline,event:'event.divert',trigger:'start'}};
 const bytes=A.pack(a);
 A.read(bytes);
 return bytes;
}
module.exports={ferry,pkg,source};
if(require.main===module){
 const [input]=process.argv.slice(2);
 if(input){
   const body=A.parse(fs.readFileSync(input,'utf8'));
   if(body.encounter){
     const vm=require('node:vm');
     global.Square=vm.runInNewContext(['spell-data','spell-practice','characters','tactics-map','tactics','square-map','square']
       .map(n=>fs.readFileSync(path.join(__dirname,'../game',n+'.js'),'utf8')).join('\n;\n')+'\n;Square');
   }
   const bytes=A.pack(body);A.read(bytes);process.stdout.write(bytes+'\n');
 }else process.stdout.write(ferry()+'\n');
}
