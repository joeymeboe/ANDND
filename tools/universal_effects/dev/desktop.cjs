// Standalone disposable desktop validator. The parent sends JSON down stdin.
// No modules, network, storage or executable source come from this stream.
{
 let text='';
 process.stdin.setEncoding('utf8');
 process.stdin.on('data',s=>{
   text+=s;
   if(text.length>32000000)throw Error('Unexpected comparison size');
 });
 process.stdin.on('end',()=>{
   const trips=JSON.parse(text);
   if(trips.length!==4)throw Error('Missing comparison');
   const data=JSON.parse(/*map_data*/);
   const api=Session74(data,{...Grant74.binding,map:Grant74.mark(data)});
   const results=[];
   for(const {width,seat,start,packets,head} of trips){
     let state=api.start(start),ack=0,refused=false,guards=0,focusGuards=0;
     for(const packet of packets){
       const step=api.reproduce(state,packet);
       const denied=(action,before,original=false)=>{
         const head=api.head(before);
         let refused=false;
         try{api.reduce(before,{...packet.request,at:original?packet.request.at:head,action})}
         catch{refused=true}
         if(!refused||api.head(before)!==head)throw Error('Unexpected action grant');
       };
       if(packet.request.action.op==='focus'){
         denied({op:'focus',id:'mastery-of-fire'},state);
         denied(packet.request.action,step.state);
         focusGuards+=2;
       }
       if(packet.request.action.op==='cast'){
         denied(packet.request.action,step.state,true);
         focusGuards++;
         const {action}=packet.request;
         const reject=(before,action)=>{
           const at=api.head(before);
           let rejected=false;
           try{api.reduce(before,{...packet.request,at,action})}catch{rejected=true}
           if(!rejected||api.head(before)!==at)throw Error('Invalid talent accepted or altered its caller');
           guards++;
         };
         reject(state,{...action,target:seat});
         reject(state,{...action,damage:'poison'});
         reject(state,{...action,id:action.id==='mind-thrust'?'energy-beam':'mind-thrust',
           damage:action.id==='mind-thrust'?'cold':'psychic'});
         reject(step.state,action);
         if(step.state.turn.actions!==0||state.psi[seat]!==step.state.psi[seat]||packet.row)
           throw Error('Wrong action cost');
       }
       if(packet.row){
         const answer=api.accept(state,step,packet);
         if(answer.covered.length!==1||answer.covered[0]!==packet.row.outbox.command)throw Error('Wrong paid receipt');
         ack++;
         if(!refused){
           const fork=structuredClone(packet);
           fork.row.receipt.after='f'.repeat(64);
           try{api.reproduce(state,fork)}catch{refused=true}
         }
       }
       state=step.state;
     }
     const observed=api.head(state);
     if(focusGuards!==3||guards!==4||!refused||observed!==head||state.place!=='foyer'||state.serial!==packets.length||ack!==2)
       throw Error('Desktop mismatch');
     results.push({width,seat,head:observed,ack,refused,guards,focusGuards,decisions:state.serial,match:true});
   }
   console.log(JSON.stringify(results));
 });
}
