// Existing effects only. The current scene owner supplies authorized options
// and labels drawn from the acting player's observations. The private ticket
// captures the spell instance and aim, never an index into a future list.
'use strict';
const {isDeepStrictEqual:equal}=require('node:util');
const check=ok=>{if(!ok)throw Error('Ongoing effect unavailable.')};
function create({library,geometryFor,scene,handlers,ongoing,worldArrivals=false}){
  const registry=new Map(handlers.map(h=>[h.id,h]));
  function offers(s){
    if(!['board','room'].includes(s.context)||s.turn.prompt||s.review||
      s.pendingFall||s.interrupt||s.pending||s.travelPending)return [];
    const actor=s.turn.active,g=geometryFor(s,actor);
    if(!g||g.mode!==s.context||g.stamp!==s.sceneStamp)return [];
    const rows=[];
    for(const plan of ongoing(s,actor)){
      const {id,instance,label}=plan,h=registry.get(id);
      if(!h||!g.permitted?.[actor]?.includes(id)||typeof label!=='string'||!label.trim())continue;
      const event={actor,instance,revision:s.revision,stamp:s.sceneStamp};
      let cost='Bonus action',intent,title;
      try{
        const view=scene(s,actor);
        switch(id){
          case 'melfs-minute-meteors':{
            event.decision=plan.decision;
            const shots=h.aimAgain(s,view,event);
            intent=shots.map(x=>x.point);
            title=shots.length===1?'Launch 1 meteor':'Launch 2 meteors';
            break;
          }
          case 'holy-weapon':
            event.targets=structuredClone(plan.targets);
            h.aimBurst(s,event,view);title='Burst and end';break;
          case 'fizbans-platinum-shield':
            event.turn=s.turnNo;event.target=plan.target;
            h.move(s,event,view);title='Move';break;
          case 'feign-death':
            event.target=plan.target;h.dismiss(s,event,view);title='End';cost='Action';break;
          case 'investiture-of-flame':
          case 'investiture-of-ice':
          case 'investiture-of-wind':
          case 'investiture-of-stone':
            // Wind can relocate a subject. It needs the movement reader.
            if(id==='investiture-of-wind')check(worldArrivals===true);
            if(id!=='investiture-of-stone')event.point=structuredClone(plan.point);
            h.aim(s,view,event);title=h.title;cost='Action';break;
          case 'mislead':
            // The scene owner has to supply the observation source, including
            // the new point of view, before offering a switch.
            event.kind=plan.kind;
            if(event.kind==='perform'){
              event.option=plan.option;title='Direct double';cost='Action';
            }else{
              check(event.kind==='switch');title='Switch senses';
            }
            h.control(s,event);break;
          default:continue;
        }
      }catch{continue}
      const ticket={follow:id,event,approval:{ending:null}};
      if(intent)ticket.points=structuredClone(intent);
      rows.push({ticket,label:[library.lookup(id).name,title,label,cost,'No new slot'].join(' · ')});
    }
    return rows;
  }
  function commit(s,ticket,draw){
    const {follow:id,event}=ticket,view=scene(s,event.actor),h=registry.get(id);
    let next;
    switch(id){
      case 'melfs-minute-meteors':
        check(equal(ticket.points,h.aimAgain(s,view,event).map(x=>x.point)));
        next=h.launch(s,view,event,draw);break;
      case 'holy-weapon':next=h.burst(s,event,view,draw);break;
      case 'fizbans-platinum-shield':next=h.move(s,event,view);break;
      case 'feign-death':next=h.dismiss(s,event,view);break;
      case 'investiture-of-flame':
      case 'investiture-of-ice':
      case 'investiture-of-wind':
      case 'investiture-of-stone':
        if(id==='investiture-of-wind')check(worldArrivals===true);
        next=h.use(s,view,event,draw);break;
      case 'mislead':next=h.control(s,event);break;
      default:throw Error('Unknown spell continuation.');
    }
    check(next.revision===s.revision+1&&equal(s.casters,next.casters));
    return next;
  }
  return {offers,commit};
}
module.exports={create};
