// Offline public integration. AreaPlay alone owns map, fares and elapsed time.
// Reconstruct the corresponding faction and quest changes from those receipts.
// Persist one checkpoint. Never accept a separate, player-supplied world clock.
'use strict';
const {Area:A,AreaPlay:P}=require('./game-runtime.cjs');
const World=require('../game/dm-world.js');
const pin='8a6d415b236070a6486f21e7f67569f303fd16bc74d487e259a1184d54309862';
// Independently observed in the two-lead travel review. Its first clock
// interruption precedes arrival. Never replay an old route on this schedule.
const stopPin='223bab636e04a3c77a3998b6442f3224fa384f8fb6e874d57f42ddafaec7614a';
const hash=v=>A.hash(A.canonical(v));
const assert=v=>{if(!v)throw Error('Post Road checkpoint unavailable.')};
const flag=(k,v=true)=>['flag',k,v];
const task=state=>['quest','delivery',state];
function scenario(a){
  const links=[];
  function edge(id,from,to,label,pair){
    links.push({id,from,to,label,pair,exit:from,entry:to,cost:0,when:[]});
  }
  for(const r of a.routes){
    edge(r.id,r.from,r.to,r.label,r.back?r.id+'.back':null);
    if(r.back)edge(r.id+'.back',r.to,r.from,r.back,r.id);
  }
  const action=(id,label,when,effects,cost=0)=>({id,label,when,effects,cost});
  const result=(id,rank,state,text)=>({id,review:'public-'+id,rank,type:'terminal',
    when:[flag('home'),task(state)],text,audience:'party'});
  const dispatch=(id,rank,when,effects,extra={})=>({id,rank,when,effects,delay:60,count:1,every:0,...extra});
  return {
    version:1,id:'mail-route',revision:1,entry:a.entry,social:false,
    actors:[{id:'hero',name:'Elara',charisma:10},{id:'ally',name:'Rowan',charisma:10}],
    roles:[{id:'staff',motive:'Deliver letters before shift change',bias:0,traits:['Keeps a ledger']}],
    regions:a.places.map(p=>({id:p.id,name:p.name,entry:p.id,revision:1,approved:true})),
    people:[{id:'sender',at:'north.start',name:'Kim',role:'staff',knows:['warning']},
      {id:'receiver',at:'south.start',name:'Sal',role:'staff',knows:[]}],
    claims:[{id:'warning',topic:'duty',release:'public',text:'A substitute courier has been sent.'}],
    factions:[{id:'post',motive:'Find a substitute',members:['sender','receiver'],supply:1}],
    flags:['delivered','home','relief','notified','closed'],items:[],links,
    quests:[{id:'delivery',title:'The sealed letter',goal:'Reach the south side before shift change, then return to the start.',giver:null,revision:1}],
    actions:[
      action('accept','Carry the letter',[task('unknown')],[task('active'),['schedule','send'],['schedule','log'],['schedule','close']]),
      action('on-time','Hand in the letter',[task('active'),flag('closed',false)],[task('completed'),flag('delivered')]),
      action('too-late','Leave a late slip',[task('active'),flag('closed')],[task('failed'),flag('delivered')]),
      action('return-home','Report back',[flag('delivered'),['at',a.entry]],[flag('home')]),
      ...[15,30,45,60,75,90,105,120].map(n=>action('elapsed-'+n,'Travel for '+n+' seconds',[],[],n))
    ],
    events:[
      dispatch('send',1,[],[['report','warning','sender','receiver'],flag('relief')],
        {faction:'post',agent:'sender',cost:1,cancelOn:'delivered'}),
      dispatch('log',2,[['knows','receiver','warning']],[flag('notified')]),
      dispatch('close',3,[],[flag('closed')],{delay:120})
    ],
    outcomes:[result('returned',1,'completed','The letter arrived in time.'),
      result('missed',2,'failed','You returned with the late slip.')]
  };
}
function connect(text){return bind(text,false)}
function connectPaid(text){return bind(text,true)}
function bind(text,earlyStop){
  const a=A.read(text);
  assert(a.digest===(earlyStop?stopPin:pin));
  const doc=scenario(a);
  if(earlyStop)doc.actions.push({id:'change-lead',label:'Change leader',
    when:[['actor','hero'],['at',a.entry]],effects:[['switch','ally']],cost:0});
  const game=World.compile(doc);
  const basis=hash(['post-road-join.1',a.digest,game.basis]);
  const valid=new WeakSet();
  const verify=s=>assert(valid.has(s));
  function seal(reader,world){
    assert(reader.actor===world.actor&&reader.at.hero===world.place&&reader.at.ally===world.place);
    assert(reader.elapsed===world.time&&!world.remaining&&!world.prompt&&!world.pending);
    const head=hash([basis,reader,game.save(world).head]);
    const state=A.freeze({reader,world,head});
    valid.add(state);
    return state;
  }
  
  
  
  
  
  function save(s){
    verify(s);
    return {text:A.canonical({basis,reader:s.reader}),head:s.head};
  }
  function restore(text,expectedHead){
    const v=A.parse(text,4*1024*1024,16);
    A.keys(v,'basis reader');
    assert(v.basis===basis&&A.canonical(v)===text);
    throw Error('Post Road checkpoint unavailable.');
  }
  throw Error('Post Road checkpoint unavailable.');
}
module.exports={connect,connectPaid};
