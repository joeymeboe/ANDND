// Disposable authoring comparison. There are no signing keys in the runtime.
'use strict';
async function exercise74({base,full,reduced}){
 const check=(ok,why)=>{if(!ok)throw Error(why)};
 const core=PackCore74,wire=x=>JSON.stringify(core.inputs.ordered(x));
 const stamp=x=>Area.hash(wire(x)),eq=(a,b)=>wire(a)===wire(b);
 check(!navigator.onLine,'expected an offline browser');
 const subject='party.hero',origin='campaign.detached';
 const records=core.records(Contract74,{origin,observer:subject,visible:[],at:stamp('sample'),
   units:[{id:'clock.second',dimension:'time.duration',perWhole:1},{id:'roll.point',dimension:'roll.score',perWhole:1}],
   entities:[{id:subject,origin,family:'body.creature',visible:true,active:true}]});
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
 const contracts=[[base,null],[full,base.output],[reduced,full.output]].map(([p,previous])=>
   ({registry:p.registry,generation:p.output,previous}));
 const {catalog}=full.registry;
 const ports=[...catalog.capabilities,...catalog.grants,...catalog.expiries,...catalog.triggers,
   ...catalog.conflicts,...[catalog.actions,catalog.expressions,catalog.reads,catalog.choices,full.registry.sources]
   .flat().map(r=>r.id)];
 const connect=(available=ports)=>EffectDepot74(core,records,pair.publicKey,contracts,available,'disposable.pack74');
 async function sign(p,previous,packet=p.packet){
   const body={domain:'andnd.dev74.contributions.1',generation:p.output,base:previous,packet};
   const bytes=new TextEncoder().encode(wire(body));
   const signature=new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,bytes));
   return {body,signature};
 }
 let db=await connect();
 check((await db.read())===null,'not a fresh origin');
 const first=await sign(base,null),addition=await sign(full,base.output);
 check((await db.install(first)).status==='installed','initial pack');
 check(await db.pin('campaign.fresh',base.output),'pin');
 const before=await db.read();
 check((await db.open()).definitions.length===base.packet.definitions.length,'initial definition count');
 const failures=[];
 async function refuse(tag,envelope,reason,reader=db){
   const pin=stamp(await reader.read());
   const actual=await reader.install(envelope);
   check(actual.status==='hold'&&reason.test(actual.reason),tag+' '+JSON.stringify(actual));
   check(pin===stamp(await reader.read()),tag+' mutated store');
   failures.push([tag,actual.reason,pin]);
 }
 const invalid=structuredClone(addition);invalid.signature[0]^=1;
 await refuse('signature',invalid,/^signature$/);
 const stale=structuredClone(full.packet);stale.definitions[0].id='other.member';
 await refuse('stale id',await sign(full,base.output,stale),/revision/);
 const novel=structuredClone(full.packet);novel.definitions[0].changes[0].operation='change.unregistered';
 await refuse('unknown operation',await sign(full,base.output,novel),/operation.unknown/);
 const absent=await connect(ports.filter(k=>k!=='grant.ritual'));
 await refuse('dependency',addition,/^dependency$/,absent);absent.close();
 const installed=await db.install(addition);
 check(installed.status==='installed'&&installed.retained===base.output,'addition '+wire(installed));
 check((await db.install(addition)).status==='unchanged','retry');
 await refuse('rollback',first,/^stale$/);
 await refuse('saved member',await sign(reduced,full.output),/^save$/);
 check(!await db.pin('campaign.fresh',full.output),'save repointed');
 db.close();db=await connect();
 const original=await db.open(base.output),current=await db.open(),after=await db.read();
 check(eq(before.pins,after.pins)&&eq(original,base.packet)&&eq(current,full.packet)&&
   after.entries.length===2&&eq(after.entries[0],before.entries[0]),'reopen or retention');
 db.close();
 const byId=new Map(current.definitions.map(d=>[d.id,d]));
 const api=Contributions74(core,records);
 const empty=()=>({subject,now:0,pages:[]});
 const read=b=>Object.fromEntries(b.pages.map(p=>[p.ledger.channel,
    p.value.kind==='flag'?p.value.value:p.value.value.atoms]));
 const apply=(id,book=empty(),no=null,edit=()=>{})=>{
   const d=byId.get(id),source='source.'+id,event={id:'event.'+id,type:d.trigger,at:book.now};
   const grant={kind:d.grantType,active:true,source,holder:subject,definition:id,subject};
   const facts=new Map(d.nodes.filter(n=>n.kind==='read').map(n=>[n.fact,
     {value:n.fact!==no,subject,source,event:event.id,at:event.at}]));
   const input={grant,event,subject,started:0,actor:subject,at:book.now,facts};
   edit(input);
   return api.apply(book,d,input);
 };
 const success=(id,book)=>{
   const r=apply(id,book);
   check(r.status==='applied',id+' '+r.reason);
   return r.book;
 };
 const fog='spell.fog-cloud',mist='hazard.opaque-fog',alarm='spell.alarm',ritual='ritual.alarm';
 check(!original.definitions.some(d=>d.id===ritual)&&byId.has(ritual),'ritual already present');
 const examples=[];
 for(const [id,expected,denied] of [
   [fog,{'sight.obscured':true},'wind.below-moderate'],
   [mist,{'sight.obscured':true},'volume.opaque'],
   ['environment.dense-foliage',{'sight.obscured':true},'volume.inside'],
   ['feat.grappler',{'attack.advantage':true},'actor.strength-thirteen'],
   ['creature.mimic-grappler',{'attack.advantage':true},'target.grappled-by-actor'],
   ['style.defense',{'defense.armor':1},'wearer.armored'],
   ['item.cloak-of-protection',{'defense.armor':1,'defense.saves':1},'wearer.attuned'],
   ['quest.tale',{'quest.heard':true,'witness.host':true},'story.unheard'],
   [alarm,{'sense.ping':true},'cast.slot-paid'],
   [ritual,{'sense.ping':true},'cast.ritual-authorized']
 ]){
   const result=read(success(id));
   check(eq(result,expected),id+' effect');
   const blocked=apply(id,empty(),denied);
   check(blocked.reason==='condition'&&eq(blocked.book,empty()),id+' false');
   check(apply(id,empty(),null,x=>x.facts.delete(denied)).reason==='evidence',id+' missing');
   check(apply(id,empty(),null,x=>x.grant.active=false).reason==='grant',id+' grant');
   examples.push({id,result,denied});
 }
 const obscured=b=>read(b)['sight.obscured'];
 const overlap=success(mist,success(fog));
 const remove=(b,id)=>api.update(b,b.now,['source.'+id]);
 for(const [one,two] of [[fog,mist],[mist,fog]]){
   const next=remove(overlap,one);
   check(obscured(next)&&!obscured(remove(next,two)),'independent removal');
 }
 check(obscured(api.update(overlap,3600))&&!obscured(api.update(remove(overlap,mist),3600))&&
   obscured(api.update(remove(overlap,mist),3599)),'duration');
 check(apply(ritual,api.update(empty(),28800)).reason==='expired'&&
   apply(alarm,empty(),'ward.included').reason==='condition','ward');
 check(apply(fog,overlap).reason==='active'&&apply(fog,remove(overlap,fog)).reason==='duplicate','replay');
 const armor=success('item.cloak-of-protection',success('style.defense'));
 check(eq(read(armor),{'defense.armor':2,'defense.saves':1})&&
   eq(read(remove(armor,'item.cloak-of-protection')),{'defense.armor':1,'defense.saves':0}),'equipment');
 return {totals:{examples:examples.length,refused:failures.length,retained:after.entries.length},
    examples,failures,base:base.output,active:full.output,pins:stamp(after.pins),
    sameSavePins:eq(before.pins,after.pins),exercisedAddition:ritual,overlap:read(overlap),equipment:read(armor)};
}
