// One isolated content store. The session owns current requirements. A passive
// addition can install a generation but cannot write or move a campaign.
async function EffectDepot74(core,records,key,contracts,ports,dbName) {
  'use strict';
  const {ordered,requireValue:need}=core.inputs;
  const wire=x=>JSON.stringify(ordered(x));
  const digest=x=>Area.hash(wire(x));
  const domain='andnd.dev74.contributions.1';
  const policy=new Map(structuredClone(contracts).map(item=>[item.generation,item]));
  const available=[...ports];
  need(key.type==='public'&&key.algorithm.name==='ECDSA'&&key.algorithm.namedCurve==='P-256','trust key');
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open(dbName,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('content');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  function read(){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('content'),req=tx.objectStore('content').get('head');
      tx.oncomplete=()=>resolve(req.result??null);
      tx.onabort=()=>reject(tx.error);
    });
  }
  // Verify outside the writer lock. Inside it, compare the complete starting
  // record again. A concurrent save pin or upgrade makes that decision stale.
  function commit(before,after){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('content','readwrite',{durability:'strict'});
      const store=tx.objectStore('content'),req=store.get('head');
      let current=false;
      req.onsuccess=()=>{
        if(wire(req.result??null)!==wire(before))return;
        current=true;store.put(after,'head');
      };
      tx.onabort=()=>reject(tx.error);
      tx.oncomplete=()=>resolve(current);
    });
  }
  const refused=reason=>({status:'hold',reason});
  async function verify(envelope){
    const {body,signature}=envelope;
    const ok=await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,signature,
      new TextEncoder().encode(wire(body)));
    if(!ok||body.domain!==domain)return refused('signature');
    const approved=policy.get(body.generation);
    if(!approved||approved.previous!==body.base)return refused('unregistered');
    const {registry}=approved;
    let compiled;
    try{
      compiled=core.compiler(records,body.packet,{digestText:Area.hash,registry,rules:core.rules});
    }catch(e){return refused(e.message)}
    if(compiled.manifest.output!==body.generation)return refused('generation');
    return {registry,compiled};
  }
  async function open(generation){
    const state=await read();
    if(!state)return null;
    const id=generation??state.active.generation;
    const row=state.entries.find(e=>e.body.generation===id);
    if(!row)return null;
    const result=await verify(row);
    need(result.compiled&&result.compiled.manifest.bindings.every(k=>available.includes(k)),'unusable edition');
    return result.compiled.artifact;
  }
  async function pin(campaign,generation){
    core.inputs.identity(campaign,'campaign');
    const before=await read();
    if(!before||before.active.generation!==generation||!(await open(generation)))return false;
    const old=before.pins.find(p=>p.campaign===campaign);
    if(old)return old.generation===generation;
    return commit(before,{...before,pins:[...before.pins,{campaign,generation,members:before.active.members}]});
  }
  async function install(input){
    const envelope=structuredClone(input);
    const before=await read();
    const {body}=envelope;
    const checked=await verify(envelope);
    if(!checked.compiled)return checked;
    const {registry,compiled}=checked;
    const current=before?.active??{id:compiled.artifact.id,v:1,rules:compiled.manifest.rules,
      generation:null,members:[]};
    if(current.generation===body.generation){
      if(!(await open(body.generation)))return refused('unusable');
      return {status:'unchanged',active:body.generation};
    }
    if(current.generation!==body.base)return refused('stale');
    if(before){
      const base=await open(current.generation);
      if(!base||wire(base.definitions.map(d=>({id:d.id,revision:d.revision,body:digest(d)})))!==
        wire(current.members))return refused('invalid base');
    }
    const required=before?before.pins.flatMap(p=>p.members):[];
    const approval={authenticated:true,base:digest(current),input:digest(body.packet),
      registry:digest(registry),saves:digest(required),output:body.generation};
    const plan=core.install(records,{registry,approval,current,available,required,packet:body.packet});
    if(plan.status!=='conditional')return plan;
    const next={active:plan.next,pins:before?.pins??[],entries:[...(before?.entries??[]),envelope]};
    if(!await commit(before,next))return refused('concurrent');
    return {status:'installed',active:plan.next.generation,retained:plan.retain};
  }
  return Object.freeze({read,open,pin,install,close:()=>db.close()});
}
