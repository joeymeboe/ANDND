// Separate author usability check. Consumes an independently supplied passive
// row with the same fixed browser runtime and author tool as the original cohort.
'use strict';
async function exercise74({prior,next,answer}){
 const must=(ok,why)=>{if(!ok)throw Error(why)};
 const core=PackCore74,wire=x=>JSON.stringify(core.inputs.ordered(x));
 const origin='campaign.detached',subject='party.ally',actor='party.hero';
 const records=core.records(Contract74,{origin,observer:actor,visible:[],at:Area.hash('blind'),
   units:[{id:'clock.second',dimension:'time.duration',perWhole:1},{id:'roll.point',dimension:'roll.score',perWhole:1}],
   entities:[actor,subject].map(id=>({id,origin,family:'body.creature',visible:true,active:true}))});
 const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
 const editions=[[prior,null],[next,prior.output]];
 const trusted=editions.map(([p,previous])=>({registry:p.registry,generation:p.output,previous}));
 const cat=next.registry.catalog;
 const ports=[...cat.capabilities,...cat.grants,...cat.expiries,...cat.triggers,...cat.conflicts,
   ...[cat.actions,cat.expressions,cat.reads,cat.choices,next.registry.sources].flat().map(x=>x.id)];
 const link=()=>EffectDepot74(core,records,keys.publicKey,trusted,ports,'disposable.blind74');
 let db=await link();
 must(!navigator.onLine&&await db.read()===null,'fresh offline origin');
 for(const [p,base] of editions){
   const body={domain:'andnd.dev74.contributions.1',generation:p.output,base,packet:p.packet};
   const signature=new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},
     keys.privateKey,new TextEncoder().encode(wire(body))));
   must((await db.install({body,signature})).status==='installed','not installed');
   if(!base)must(await db.pin('campaign.pilot',p.output),'missing first save pin');
 }
 db.close();db=await link();
 const original=await db.open(prior.output),current=await db.open(),state=await db.read();
 db.close();
 const row=current.definitions.find(d=>d.id===answer.id);
 must(!!row&&current.definitions.length===original.definitions.length+1&&
    wire(prior.packet)===wire(original)&&!original.definitions.some(d=>d.id===row.id)&&
    state.pins.length===1&&state.pins[0].generation===prior.output,'lost generation');
 const api=Contributions74(core,records),source='cast.origin',event='event.test',start=37;
 function act(delta,missing){
   const at=start+delta;
   const facts=new Map(['cast.committed','cast.recipient','cast.concentrating'].map(k=>
     [k,{event,source,at,subject,value:k!==missing}]));
   return api.apply({subject,now:at,pages:[]},row,{actor,at,subject,started:start,
     grant:{active:true,definition:row.id,kind:'grant.spell',source,subject,holder:actor},
     event:{id:event,type:'event.armor',at},facts});
 }
 const live=act(599);
 must(live.status==='applied'&&live.book.pages.length===1&&
      live.book.pages[0].ledger.channel==='defense.armor','qualifying target');
 const bonus=book=>book.pages[0].value.value.atoms;
 const facts={before:bonus(live.book),expiry:bonus(api.update(live.book,start+600)),
   lost:bonus(api.update(live.book,start+599,[source]))};
 must(wire(facts)===wire(answer.expected)&&act(600).reason==='expired'&&
   ['cast.committed','cast.recipient','cast.concentrating'].every(k=>act(1,k).reason==='condition'),
   'unexpected bonus or invalid grant');
 return {prior:prior.output,installed:next.output,unchanged:original.definitions.length,
   added:row.id,observed:facts,refusals:4,retained:state.pins[0].generation};
}
