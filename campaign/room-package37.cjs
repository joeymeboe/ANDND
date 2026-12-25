// Desktop room review only. A recorded projection can narrow the reader's
// options, never add a position, reveal a new view, or perform a transition.
'use strict';
const {PNG}=require('pngjs');
const {Area:A,AreaPlay:P}=require('./game-runtime.cjs');
const {movement}=require('./room-decision31.cjs');
const {bind}=require('./room-discovery35.cjs');
const {fit,raster}=require('./room-preview31.cjs');
const {check,integer,fields,plain,digest,fingerprint}=require('./rules-expansion/record.cjs');
const tag=x=>digest(A.canonical(x));
const revision='2d5bfb0a281bad544816d3f1dfcb9e1508dcdffab6b43c1645c94c40c78a92c2';

// The existing review panel needs two projected views with a shared pivot.
// Only screen pixels, point indices, movement steps and hit regions may leave
// the host. Neither the private mesh nor an unfiltered controls array can.
function project(mesh,position,place,picked,width,proposals,exterior){
 const points=[],ordinals=new Map();
 function record(p){
   const key=p.join(',');
   if(!ordinals.has(key)){ordinals.set(key,points.length);points.push(p)}
   return ordinals.get(key);
 }
 const tile=p=>p?record([p[1]+.5,p[2]+.5,.03]):null;
 const actors=['hero','ally'].map(k=>{
   const member=position.party[k];
   return member.place===place?tile(member.at):null;
 });
 const portals=mesh.targets.map((target,i)=>{
   const at=tile(target.at),point=record(target.center),proposal=proposals[i];
   const steps=(proposal?.receipt.steps||[]).map(step=>({point:tile(step.to),actor:Number(step.actor==='ally')}));
   return {point,at,available:!!proposal,steps};
 });
 const height=336;
 const cameras=[.52,.27].map(angle=>fit(mesh,{width,height,pad:44,angle:exterior?angle-.38:angle,pitch:exterior?.1:.88}));
 const pivot=actors[position.actor==='hero'?0:1]??portals[picked].point;
 const anchor=cameras[0].project(points[pivot]);
 const views=cameras.map(camera=>{
   const focus=camera.project(points[pivot]),scale=cameras[0].scale/camera.scale;
   const project=p=>camera.project(p).map((v,i)=>i===2?v:anchor[i]+(v-focus[i])*scale);
   const {pixels}=raster(mesh,{...camera,project});
   const image='data:image/png;base64,'+PNG.sync.write({width,height,data:pixels}).toString('base64');
   return {image,points:points.map(p=>project(p).slice(0,2))};
 });
 return {views,actors,portals,width,height};
}

function open(role,latest){
 check(role==='editor'&&typeof latest==='function');
 const source=require('../private/campaigns/production-maps/package37.cjs').load(role);
 check(source.revision===revision);
 const {api,model,archive,archived,named}=source,nav=movement(api);
 const session=require('node:crypto').randomUUID();
 const preview=(current,action,mode)=>mode==='review-named'?
   named.preview(current,action,mode):nav.preview(current,action);
 let reading=null,active=null,serial=0;
 const reader=bind(role,...source.inputs,()=>reading);
 function at(head,fn){
   check(reading===null);
   reading=head;
   try{return fn()}finally{reading=null}
 }
 function inspect(){
   const state=structuredClone(latest());
   const review=at(state,()=>reader.capture());
   if(review.paused||!review.movements.length||state.slot.board||state.slot.draft||state.slot.play.lostAlly)return null;
   const {position,positionHead,actor,slot,travel}=state;
   plain(position);plain(travel);fields(travel,['mode'],['seat']);
   check(position.actor===actor&&tag(position)===positionHead);
   check(['assemble','wait','together'].includes(travel.mode)&&slot.play.grouped===(travel.mode==='together'));
   for(const k of ['hero','ally'])check(position.party[k].place===slot.play.at[k]);
   const scope=tag([revision,review.scope,positionHead,travel]);
   return {state,review,scope,current:{play:slot.play,position}};
 }
 function prepare(captured,record){
   const {state:{travel,actor,position,slot},current,review}=captured;
   const place=position.party[actor].place;
   check(record.place===place);
   const options=P.options(slot.area,slot.play),visible=new Map();
   for(const m of review.movements){
     const o=options[m.index];
     check(o.verb==='go'&&!visible.has(o.id));
     visible.set(o.id,m);
   }
   if(!visible.has(record.route))return null;
   // Filter before constructing the geometry. A hidden threshold must be
   // a solid wall in the raster, not just a missing button above a gap.
   const mesh=model(api,place,new Set(visible.keys()));
   check(mesh.targets.length===visible.size&&mesh.targets[record.portal]?.route===record.route);
   const choices=[],proposals=[];
   for(const t of mesh.targets){
     const option=visible.get(t.route);
     check(option);
     const action=t.route===record.route?{route:t.route,...travel}:{route:t.route,mode:travel.mode};
     let proposal=null;
     try{proposal=preview(current,action,option.mode)}
     catch(error){
       // A visible doorway can be inaccessible in the current formation.
       if(t.route===record.route||!/No approach|one verified center|lacks directional permission|Overlapping seats|Regroup before travel/.test(error.message))throw error;
     }
     if(proposal){
       const segment=proposal.receipt.segment;
       check(segment.crossingFeet===null&&!segment.tactical);
       check((segment.mode==='named')===(option.mode==='review-named'));
     }
     proposals.push(proposal);
     choices.push({option,action,proof:proposal?fingerprint(proposal.receipt):null});
   }
   const expected=proposals[record.portal];
   check(choices[record.portal].proof===record.receipt&&fingerprint(expected.next)===record.arrived);
   return {mesh,choices,proposals};
 }
 async function capture(width){
   const sequence=++serial;
   active=null;
   check(width===320||width===390);
   const closed=()=>({paused:true,frame:null,ticket:null,chart:null,permissions:[]});
   const input=inspect();
   if(!input)return closed();
   const {position}=input.current,{place,at:pivot}=position.party[position.actor];
   const layer=api.scene.places.get(place).layer;
   const {pin}=await archive.snapshot(input.current,{place,pivot,layer,angle:Number(width===390)});
   const record=archived.get(pin);
   if(sequence!==serial||!record)return closed();
   // The trusted writer may have switched while the backup was being encoded.
   const live=inspect();
   if(sequence!==serial||live?.scope!==input.scope)return closed();
   const built=prepare(live,record);
   if(!built)return closed();
   const {mesh,choices,proposals}=built;
   const frame=project(mesh,position,place,record.portal,width,proposals,place===api.area.entry);
   if(fingerprint(frame)!==record.projection)return closed();
   const ticket=tag([session,input.scope,record.projection,sequence]);
   active={scope:input.scope,ticket,choices,review:input.review};
   return {paused:false,frame,ticket,chart:null,permissions:[]};
 }
 function recheck(ticket,ordinal){
   // Spend the local selection once. Any failure needs another capture.
   const cached=active;
   check(cached&&typeof ticket==='string'&&ticket===cached.ticket);
   active=null;
   check(integer(ordinal,0,cached.choices.length-1));
   const selected=cached.choices[ordinal];
   check(selected.proof);
   const live=inspect();
   check(live&&live.scope===cached.scope);
   const result=at(live.state,()=>reader.recheck(cached.review,selected.option));
   const proposal=preview(live.current,selected.action,result.mode);
   check(fingerprint(proposal.receipt)===selected.proof);
   // This index belongs to a separate editor preview, not to the panel.
   // The movement owner still needs a current grant and its own commit.
   return {...result,positionHead:live.state.positionHead,receipt:selected.proof};
 }
 function close(){active=null;serial++}
 return Object.freeze({revision,capture,recheck,close});
}
module.exports={open,revision};
