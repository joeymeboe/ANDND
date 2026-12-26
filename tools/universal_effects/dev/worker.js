'use strict';
importScripts('creator.js','effects.js','session.js','storage.js');
const hex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('');
let state=null,api,storage,queue=Promise.resolve(),connected=false,draining=false,dirty=false;
const ready=(async()=>{
  const data=await (await fetch('map.json')).json();
  api=Session74(data,{...Grant74.binding,map:Grant74.mark(data)});
  storage=await Storage74(api);
})();
async function drain(){
  if(!state)return;
  if(draining){dirty=true;return}
  dirty=false;draining=true;
  const id=state.id;
  try{
    while(connected&&state?.id===id&&await storage.one(id)){}
    postMessage({type:'backup',id,...await storage.status(id)});
  }catch{postMessage({type:'backup',id,held:true})}
  finally{draining=false;if(dirty)setTimeout(drain,0)}
}
async function processIntent(m){
  await ready;
  let route=[],duplicate=false,refreshed=false;
  if(m.op==='resume')state=await storage.resume();
  else if(m.op==='new'){
    state=await storage.create({id:'play.p'+hex(16),seed:hex(32),draft:m.draft},state?.id);
  }else if(m.op==='replica'){
    connected=m.enabled===true;
  }else if(m.op==='plan'&&state){
    const route=api.plan(state,m.at,m.action);
    postMessage({type:'plan',at:m.at,action:m.action,route});
    return;
  }else if(m.op==='decision'&&state){
    try{
      const step=await storage.commit(state.id,m.request);
      state=step.state;route=step.route;duplicate=step.duplicate;
    }catch(error){
      // Another window may have answered or replaced an unpaid offer. Show
      // the committed choice and require new input. Never retry an intent.
      const latest=await storage.resume();
      if(latest?.id!==state.id||api.head(latest)===api.head(state))throw error;
      state=latest;refreshed=true;
    }
  }else throw Error('Unknown input');
  postMessage({type:'view',view:state?api.view(state):null,route,duplicate,connected,refreshed});
  // Checking a disconnected replica must never turn a successful local
  // decision into an error or hold up the next input.
  if(state)setTimeout(drain,0);
}
onmessage=e=>{
  queue=queue.then(()=>processIntent(e.data)).catch(error=>postMessage({type:'error',opening:e.data.op==='resume',message:error.message}));
};
