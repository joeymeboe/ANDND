
{
 const data=JSON.parse(/*map_data*/);
 const engine=Session74(data,{map:Grant74.mark(data),...Grant74.binding});
 const check=(v,reason)=>{if(!v)throw Error(reason)};
 const K=Characters.house43.creator;
 const results=[];
 for(const seat of ['hero','ally']){
   const base=K.defaults('mystic');
   const mystic=K.adjust({...base,name:'Iris',picks:{...base.picks,'mystic-order':['avatar'],'mystic-bonus':['exp-mantle-of-pride'],
     'mystic-disciplines':['psionic-restoration']}});
   const draft=seat==='hero'?K.party(mystic,K.defaults('fighter')):K.party(K.defaults('fighter'),mystic);
   const setup={draft,id:'play.p'+'e'.repeat(32),seed:Area.hash('two current adventurers')};
   let s=engine.start(setup),mirror=engine.start(setup),steps=0,paid=0,acks=0;
   const dump=x=>JSON.parse(JSON.stringify(x)),view=()=>engine.view(s);
   const prices=()=>view().powers.filter(q=>q.targets.includes(seat)).map(q=>q.amount).join();
   function send(action){
     const request={at:engine.head(s),id:'input.n'+s.serial,action};
     const step=engine.reduce(s,request),replica=engine.reproduce(mirror,dump(step.packet));
     check(engine.head(replica.state)===step.packet.after,'mismatched replica');
     if(step.packet.row){
       paid++;const ack=engine.accept(s,step,dump(replica.packet));
       check(ack.covered.length===1 && ack.covered[0]===step.packet.row.outbox.command,'unacknowledged');acks++;
     }
     steps+=step.route.length;mirror=replica.state;s=step.state;
     return request;
   }
   function reject(request){
     let refused=false;const h=engine.head(s);
     try{engine.reduce(s,request)}catch{refused=true}
     check(refused&&engine.head(s)===h,'accepted stale or locked command');
   }
   const use=id=>send({op:'use',id});
   const go=to=>use(data.links.find(l=>l.from===s.place&&l.to===to).id);
   const select=n=>send({op:'select',target:seat,price:'price.p'+n});
   const answer=op=>({op,decision:view().pending.decision});
   if(s.actor===seat)send({op:'control'});
   check(!view().earned&&!view().powers.length,'unearned grant');send({op:'control'});
   check(prices()==='1,2','current entrance prices');
   go('porch');go('foyer');
   check(prices()==='1,2','entrance price drift');
   for(const target of ['stranger','party.'+seat])reject({at:engine.head(s),id:'input.nbad',action:{op:'select',target,price:'price.p1'}});
   select(1);const cancelled=answer('confirm');
   send(answer('cancel'));
   reject({at:engine.head(s),id:'input.nstale',action:cancelled});
   check(s.psi[seat]===4&&!s.pools.length,'charged on cancel');
   select(1);s=engine.validate(dump(s));
   const paidOnce=send(answer('confirm'));reject(paidOnce);
   check(s.psi[seat]===3&&view().actors[seat].temp===6&&prices()==='2','first charge');
   go('porch');go('village-1');
   reject({at:engine.head(s),id:'input.nblocked',action:{op:'use',id:'enter-e4'}});
   go('interior-e2');check(prices()==='2','inn price drift');
   go('village-1');
   for(let i=1;i<=19;i++)use('leg-'+i);
   use('fire');use('tale');
   // Put the melee fighter at the front of the single-file approach.
   send({op:'control'});use('insult');
   check(s.turn&&s.place==='camp-1','encounter failed');
   let otherActed=false,power=false;
   const initialMap=s.place;
   for(let i=0;s.turn&&!s.ended&&i<30;i++){
     check(s.place===initialMap,'scene changed');
     if(s.actor===seat&&!power){
       check(prices().includes('2'),'battle prices');
       select(2);send(answer('confirm'));power=true;
       check(s.psi[seat]===1&&s.turn.actions===0&&view().actors[seat].temp===12,'battle charge');
     }else if(view().turn.canHit){
       if(s.actor!==seat)otherActed=true;
       send({op:'attack'});
     }else check(s.actor===seat,'fighter cannot reach');
     if(s.turn)send({op:'end'});
   }
   check(!s.turn&&!s.ended&&power&&otherActed&&paid===2&&acks===2,'journey combat');
   if(s.actor!==seat)send({op:'control'});
   for(let i=19;i>=1;i--)use('back-leg-'+i);
   go('porch');go('foyer');
   s=engine.validate(dump(s));
   check(s.place==='foyer'&&s.psi[seat]===1&&engine.head(s)===engine.head(mirror),'return');
   results.push({seat,hero:draft.cls,companion:draft.ally.cls,returned:s.place,visits:s.visited.length,steps,
     clock:s.clock,operations:s.serial,paid,acks,remaining:s.psi[seat],temporary:view().actors[seat].temp,
     draws:s.draws,head:engine.head(s),otherActed});
   send({op:'rest'});
   check(!s.pools.length&&s.psi[seat]===4,'expiry');
 }
 console.log(JSON.stringify({results}));
}
