// Offline Watch on the Post Road trial. The reader is the sole clock. A host
// keeps its own slot digest. Neither a menu nor a proposed action advances time.
'use strict';
const {Area:A,AreaStore:V,AreaPlay:P}=require('./game-runtime.cjs');
const world=require('../game/dm-world.js');
const {match}=require('./dm-objectives.js');
const revision='37e06da82b0d2a9bc4a00d00ca0146d64ae8f72c7a187bbbe42f507ccd9f46f9';
const finalSecond=120;
const send=['report','shift','keeper','courier'];
const event=(id,rank,delay,when,effects,more={})=>({id,rank,delay,when,effects,count:1,every:0,...more});
const action=(id,cost,effects)=>({id,label:'Clock receipt '+id,cost,effects,when:[]});
// This isolated faction knows its own shift. A traveler never inherits it.
const watch=world.compile({
  version:1,id:'watch-duty',revision:1,entry:'post',social:false,
  actors:[{id:'hero',name:'Traveler',charisma:10},{id:'ally',name:'Partner',charisma:10}],
  roles:[{id:'staff',motive:'Maintain the watch',bias:0,traits:['Punctual']}],
  regions:[{id:'post',name:'Post office',entry:'hall',revision:1,approved:true}],
  people:[{id:'keeper',at:'post',name:'Clerk',role:'staff',knows:['shift']},
          {id:'courier',at:'post',name:'Courier',role:'staff',knows:[]}],
  claims:[{id:'shift',topic:'duty',text:'The relief shift is due.',release:'public'}],
  factions:[{id:'office',motive:'Send a messenger',members:['keeper','courier'],supply:1}],
  flags:['received','closed'],links:[],items:[],outcomes:[],
  quests:[{id:'gate',title:'Before the bell',goal:'Secure the gate before the first bell.',giver:null,revision:1}],
  events:[event('send',1,60,[],[send],{faction:'office',agent:'keeper',cost:1}),
          event('record',2,60,[['knows','courier','shift']],[['flag','received',true]]),
          event('close',3,120,[['flag','received',true]],[['flag','closed',true]])],
  actions:[action('start',0,['send','record','close'].map(id=>['schedule',id])),
    action('notice',0,[['quest','gate','active']]),
    action('settle',0,[['quest','gate','completed']]),
    action('expire',0,[['quest','gate','failed']]),
    ...[1,2,4,8,16,32,64].map(n=>action('advance-'+n,n,[]))]
});
function evaluate(input,expected,viewer){
  const fail=()=>{throw Error('Unverified clock receipt.')};
  try{
    const slot=structuredClone(input);
    if(slot.area.digest!==revision||A.hash(A.canonical(slot))!==expected)fail();
    V.inspect(slot,true);
    const s=slot.play;
    if(s.writer!=='app'||slot.reserved||!Number.isSafeInteger(s.elapsed)||s.elapsed<0)fail();
    const apply=(state,id)=>watch.step(state,watch.request(state,id));
    let state=apply(watch.create('w'+s.play,1),'start');
    // No occurrence beyond this fixture's final shift. Long rests and a
    // cold reload have bounded cost even after the last event was handled.
    const until=Math.min(finalSecond,s.elapsed);
    // Rebuild the quest at the exact discovery and victory revisions. A
    // later camp or a second crossing cannot change an earlier result.
    let reader=P.create(slot.area,{play:s.play,seed:s.seed,rng:s.rng,partyBuild:s.partyBuild});
    const advanceTo=end=>{
      let delta=Math.min(finalSecond,end)-state.time;
      if(delta<0)fail();
      for(let n=64;n;n>>=1)if(n&delta)state=apply(state,'advance-'+n);
    };
    for(const h of s.history){
      const committed=h.action.verb==='confirm'?reader.pending?.action:h.action;
      reader=P.replay(slot.area,reader,h,slot.board);
      if(reader.elapsed>=60&&state.time<60){
        advanceTo(60);
        if(state.quests.gate.state==='active')state=apply(state,'expire');
      }
      advanceTo(reader.elapsed);
      if(!reader.cleared&&state.time<60&&state.quests.gate.state==='unknown'&&h.actor==='hero'&&
         committed?.verb==='inspect'&&committed.id==='north.watch'&&reader.known.hero.includes('north.found'))
        state=apply(state,'notice');
      if(state.quests.gate.state==='active'&&h.action.verb==='victory'&&h.audience.includes('hero')&&
         reader.cleared&&reader.known.hero.includes('stable'))state=apply(state,'settle');
    }
    if(state.time!==until||state.events.some(e=>e.status!=='applied')||
        state.knowledge.hero.shift||state.knowledge.ally.shift)fail();
    if(viewer!==null){
      if(!['hero','ally'].includes(viewer)||s.actor!==viewer)fail();
      const q=state.quests.gate;
      if(q.owner!==viewer)return null;
      const visible=watch.view(state);
      return A.freeze({state:q.state,goals:visible.goals,journal:visible.journal});
    }
    return A.freeze({source:expected,seconds:s.elapsed,combat:s.battleSeconds??0,
      internal:{cutoff:state.time,sent:1-state.supply.office,received:state.flags.received,
        closed:state.flags.closed,events:state.events.map(({id,at})=>({id,at}))}});
  }catch{fail()}
}
const project=(slot,head)=>evaluate(slot,head,null);
function objective(slot,head,viewer){
  if(viewer===null)throw Error('Unverified clock receipt.');
  return evaluate(slot,head,viewer);
}
// This reader never proposes a command. An unknown topic has no answer
// here and may be routed to another local reader by the host.
function answer(slot,head,viewer,text){
  if(!A.plain(text,240))throw Error('Invalid question.');
  const subject=match(text);
  const time=/^(?:how much time (?:is left|do i have)|when is (?:the bell|my deadline))[?.!]?$/i.test(text.trim());
  if(!time&&subject!=='goals'&&subject!=='next')return null;
  const copy=structuredClone(slot);
  const q=objective(copy,head,viewer);
  if(!q)return null;
  if(copy.play.pending)return 'Review the pending choice before continuing.';
  if(q.state==='failed')return 'The bell sounded before the gate was secured. The deadline has passed.';
  if(q.state==='completed')return 'You secured the gate before the bell.';
  const seconds=60-copy.play.elapsed;
  const line=q.goals[0]+' You have '+seconds+(seconds===1?' second':' seconds')+' left.';
  if(subject!=='next'||V.readerLocked(copy))return line;
  const scene=P.view(copy.area,copy.play);
  const visible=scene.actions.filter(a=>!['cancel','confirm'].includes(a.verb)).slice(0,3);
  return line+(visible.length?' Visible choices include '+visible.map(a=>a.label).join(', ')+'.':'');
}
module.exports={project,objective,answer};
