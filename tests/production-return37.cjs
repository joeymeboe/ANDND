// A three-region public scenario. No real plays or external service.
'use strict';
const a=require('node:assert/strict');
const {Area:A,AreaPlay:P,AreaStore:V}=require('../campaign/game-runtime.cjs');
const {regional}=require('../campaign/room-layout.cjs');
const {memory}=require('../campaign/autoplay-linked.cjs');
const {review}=require('../campaign/return37.cjs');

function fixture(){
  const inputs={},layouts={};
  for(const region of ['east','cross','west']){
    inputs[region]=A.pack({
      format:1,campaign:'test',area:region,title:'Harbor',rules:'5e-2014',revision:1,
      clock:null,entry:'quay',places:[{id:'quay',name:'Quay',text:'The '+region+' landing.'}],
      people:[{id:'keeper',name:'Ivo',at:'quay',text:'Watch the tide.'}],
      facts:[{id:'time',text:'The '+region+' bell has sounded.',knows:['keeper']}],
      events:[{id:'ask',on:'talk',person:'keeper',fact:'time'}],
      items:[{id:'token',name:'Silver token',at:'quay'}],routes:[]
    });
    layouts[region]=[{place:'quay',level:0}];
  }
  const spec={campaign:'tide',area:'harbor',entry:'east',title:'Three Bells',revision:1,
    bridges:[
      {from:['east','quay'],to:['cross','quay'],label:'Cross the footbridge',back:'Return east',needs:[['east','time']]},
      {from:['cross','quay'],to:['west','quay'],label:'Take the punt',back:null},
      {from:['west','quay'],to:['east','quay'],label:'Take the long way east',back:'Walk west'}
    ]};
  const journey={legs:[
    {route:'link.1',amount:4,unit:'second',mode:'walk'},
    {route:'link.2',amount:3,unit:'second',mode:'sail',fare:'east.token'},
    {route:'link.3',amount:8,unit:'second',mode:'walk'}
  ],events:[
    {id:'tide',at:6,stop:true,text:'The punt rocks.'},
    {id:'mist',at:9,stop:true,text:'The fog rolls in.'},
    {id:'whistle',at:10,stop:true,text:'A whistle sounds.'},
    {id:'raised',at:30,stop:false,text:'The footbridge lifts.',shut:['link.1']}
  ]};
  const area=regional(spec,inputs,layouts,journey);
  const rows=[];
  for(const [id,origin,destination,seconds] of
    [['link.1','east','cross',4],['link.2','cross','west',3],['link.3','west','east',8]]){
    for(const [from,to] of [[origin,destination],[destination,origin]]){
      rows.push({id,from:from+'.quay',to:to+'.quay',seconds,needs:id==='link.1'?['east.time']:[],
        fare:id==='link.2'?'east.token':null,permitted:!(id==='link.2'&&from==='west')});
    }
  }
  return {area,reference:{digest:area.digest,rows}};
}

async function run(){
  const {area,reference}=fixture(),audit=review(area,reference),finished=[];
  let refusals=0,reopens=0,retries=0,descriptions=0;
  function reject(fn){a.throws(fn);refusals++}
  for(const edit of [v=>v.digest='0'.repeat(64),v=>v.rows.pop(),v=>v.rows[1]=v.rows[0],
    v=>v.rows[0].needs=[],v=>v.rows[3].permitted=true,v=>v.rows[2].fare='cross.token',
    v=>v.rows[5].seconds++,v=>v.rows[1].to='west.quay']){
    const value=structuredClone(reference);edit(value);reject(()=>review(area,value));
  }
  for(const lead of ['hero','ally'])for(const together of [false,true]){
    const other=lead==='hero'?'ally':'hero',disk=memory();
    let vault=V.open(disk);
    const play=P.create(area,{seed:37,play:'abcd'[finished.length].repeat(24),rng:2});
    vault.commit(V.add(vault.data,{area,play,board:null,draft:''}));
    const p=()=>vault.current.play;
    const send=(verb,id)=>{
      const action=typeof verb==='object'?verb:{verb,...(id?{id}:{})};
      const cmd=P.request(area,p(),action);
      vault.send(cmd);const revision=vault.revision;vault.send(cmd);
      a.equal(vault.revision,revision);retries++;return cmd;
    };
    const block=(verb,id)=>{
      const before=vault.revision;
      reject(()=>send(verb,id));a.equal(vault.revision,before);
    };
    const reopen=async cmd=>{
      const before=vault.current,raw=await V.backup(before);
      const slot=await V.restore(raw,undefined,[area]);
      a.deepEqual(slot,before);a.deepEqual(P.view(area,slot.play),P.view(area,p()));
      vault=V.open(memory());vault.commit(V.add(vault.data,slot));reopens++;
      if(cmd){
        const revision=vault.revision;vault.send(cmd);
        reject(()=>vault.send({...cmd,id:'different'}));a.equal(vault.revision,revision);retries++;
      }
    };
    const look=(place,back)=>{
      send({verb:'converse',version:2,text:'What can I see?'});
      const line=p().history.at(-1).line;
      a.equal(p().visits[p().actor].returning,back);
      a(line.startsWith((back?'Back at ':'')+'Quay. The '+place+' landing.'));
      descriptions++;
    };
    if(lead==='ally')send('switch');
    if(together)send('group');
    look('east',false);
    block('go','link.1');send('talk','east.keeper');send('take','east.token');
    send('go','link.1');send('confirm');a.equal(p().elapsed,4);
    look('cross',false);
    send('take','cross.token');send('talk','cross.keeper');
    await reopen(send('go','link.2'));send('cancel');
    a.equal(p().owners['east.token'],lead);a.equal(p().elapsed,4);
    send('go','link.2');await reopen(send('confirm'));
    a.equal(p().trip.left,1);a.equal(p().owners['east.token'],null);a.equal(p().owners['cross.token'],lead);
    block('return','link.2');send('resume','link.2');a.equal(p().elapsed,7);
    a.equal(p().at[lead],'west.quay');a.equal(p().at[other],together?'west.quay':'east.quay');
    send('take','west.token');send('talk','west.keeper');
    if(!together)block({verb:'report',fact:'west.time'});
    send('go','link.3');await reopen(send('confirm'));
    a.equal(p().trip.done,2);send('return','link.3');
    a.equal(p().trip.left,1);a(p().trip.returning);await reopen(send('resume','link.3'));
    a.equal(p().elapsed,11);a.equal(p().at[lead],'west.quay');
    look('west',false);
    send('go','link.3');await reopen(send('confirm'));
    a.equal(p().elapsed,19);a.equal(p().at[other],'east.quay');
    look('east',true);
    a.deepEqual(p().known[other],[]);a.deepEqual(p().known[lead],['east.time','cross.time','west.time']);
    send({verb:'report',fact:'west.time'});send('give','cross.token');await reopen(send('confirm'));
    a.deepEqual(p().known[other],['west.time']);a.equal(p().owners['cross.token'],other);
    send('switch');a.deepEqual(P.view(area,p()).facts,['The west bell has sounded.']);
    look('east',together);
    if(!together)block('go','link.1');
    send('switch');send('go','link.1');send('confirm');
    block('go','link.2');block('take','cross.token');
    send('go','link.1');send('confirm');a.equal(p().elapsed,27);
    send('go','link.3');send('confirm');a.equal(p().elapsed,35);
    send('go','link.3');await reopen(send('confirm'));block('go','link.1');
    a.equal(p().elapsed,43);a.deepEqual(p().closures,['link.1']);a.equal(p().scheduled.length,4);
    a.equal(p().owners['east.token'],null);a.equal(p().owners['cross.token'],other);a.equal(p().owners['west.token'],lead);
    a.deepEqual(p().known[other],['west.time']);a.equal(p().at[lead],'east.quay');
    a.equal(p().at[other],'east.quay');a.notDeepEqual(p().positions.hero,p().positions.ally);
    const proof=audit.trace(vault.current);
    a.equal(proof.fares,1);a.equal(proof.paused,3);a.equal(proof.retraced,1);
    a.equal(proof.arrivals.length,7);a(proof.arrivals.every(e=>e.actor===lead&&e.party===(together?2:1)));
    a.equal(proof.denials.length,0); // The fare was already spent. This cannot qualify a one-way test.
    finished.push(vault.current);
  }
  const partial=audit.compare(finished);
  a.deepEqual(partial.coverage,{passed:5,forbidden:0,failed:0,unresolved:0,unvisited:1,complete:false});
  const start=P.create(area,{play:'e'.repeat(24),seed:1,rng:2});
  // Travel directly to the opposite landing without spending the fare.
  const p=[{verb:'take',id:'east.token'},{verb:'go',id:'link.3'},{verb:'confirm'},{verb:'resume',id:'link.3'}]
    .reduce((s,action)=>P.step(area,s,P.request(area,s,action)),start);
  a.equal(p.at.hero,'west.quay');a.equal(p.owners['east.token'],'hero');
  const reverse={area,play:p,board:null,draft:''};
  const full=audit.compare([...finished,reverse,reverse]);
  a.deepEqual(full.coverage,{passed:5,forbidden:1,failed:0,unresolved:0,unvisited:0,complete:true});
  for(const change of [s=>s.play.known.ally.push('cross.time'),s=>s.play.owners['east.token']='hero',
    s=>s.play.elapsed--,s=>s.play.history[1].audience=[],s=>s.play.positions.hero.q++,s=>s.play.at.hero='cross.quay']){
    const copy=structuredClone(finished[0]);change(copy);reject(()=>audit.trace(copy));
  }
  console.log('PASS public three-region matrix',full.basis);
  console.log('PASS 4 journeys, 28 arrivals, 4 paid crossings, 4 interrupted turnbacks, 5 permitted directions and 1 forbidden reverse with fare still held.');
  console.log('PASS',reopens,'portable reopens,',retries,'duplicate acknowledgments,',refusals,'refusals. Separate actors, equal item names, custody, reports, closure and landing seats.');
  console.log('PASS',descriptions,'local narrator checks on identical location names, private visits, a turnback and a true return.');
}

run().catch(e=>{console.error(e);process.exitCode=1});
