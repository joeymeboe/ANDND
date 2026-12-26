'use strict';
// One optional replacement for the normal desktop House frame. Neither
// the room lookup nor a renderer may change a session, a choice or a save.
const {project,digest,picks}=require('./projection.cjs');
const {camera,render}=require('./camera.cjs');
const {canSee}=require('../../../dm-house-events43.cjs');
const {zeroTier}=require('../../../reply-limits.cjs');
const controls=require('../../../room-build/controls/index.cjs');
const orbitReader=require('../../../room-orbit-furnished.cjs');

function open(dm,lookup){
  // The compositor consumes a read-only observation. In initiative keep
  // the authenticated place, sight, history and anchors, but supply no
  // exploration permissions (including during a pending confirmation).
  const scenery={
    head:dm.head,walkGraph:dm.walkGraph,
    observe:(state,mode)=>({...dm.observe(state,mode),pending:false,combat:false,exits:[]}),
    view:state=>({...dm.view(state),pending:false,actions:[]}),
    scene:state=>({...dm.scene(state),pending:false,combat:false,actions:[],exits:[]})
  };
  const views=new WeakMap();
  let pair=null;
  const reader=orbitReader.create(controls.create((visible,width)=>{
    pair=render(visible,width,views.get(visible));
    return pair;
  }),{oriented:true});
  let previous=null;
  function clear(){previous=null;pair=null;reader.clear()}
  function frame(state,house,session,width,orbit,walk=false,prepare){
    const output=renderFrame(state,house,session,width,orbit,walk,prepare);
    // The direct worker and desktop encoder return through the same join.
    // These optional display fields cannot displace the primary scene.
    if(orbit===true&&walk&&output?.floor&&house.head===dm.head(state))try{
      if(session.contact){
        const f=state.play.fight,foe=f.board.units.guardian;
        const at=require('../../../combat-space.cjs').world(f,foe);
        const point=require('../../../connected-floors.cjs').combatPoints(state.play,output.floor)(at);
        if(point)session.contact.point=point;
      }
      if(session.sight&&!session.pending){
        const room=require('../../../room-house43.cjs').sight(dm,state,output.floor,lookup);
        if(room&&Buffer.byteLength(JSON.stringify({...session,frame:output,sight:{...session.sight,room}}))+
            131072<zeroTier.session)session.sight.room=room;
      }
    }catch{/* The written account survives an unavailable secondary mesh. */}
    return output;
  }
  function renderFrame(state,house,session,width,orbit,walk,prepare){
    try{
      const current=()=>{
        const {play,actor,revision}=state.play;
        return {play,actor,revision,head:dm.head(state)};
      };
      const stamp=current(),{play,actor,revision,head}=stamp;
      if(![320,390].includes(width)||session.revision!==revision||house.chart?.revision!==revision||
        session.chart!==house.chart||head!==house.head||actor!==session.actor||actor!==house.actor||
        session.paused||session.pending&&!session.encounter||session.outcome||
        !!session.encounter!==!!state.play.fight)throw Error();
      const observer=session.encounter?scenery:dm;
      const id=state.play.members[actor].place;
      const {scene,registered,review}=lookup(id);
      // Strip only reader-added UI annotations before the strict observation
      // comparison. Keep original actions for delivery, size and cost checks.
      const actions=session.actions.map(({routine,rollers,carry,...identity})=>identity);
      const request={dm:observer,state,stamp,session:{actions:session.encounter?[]:actions},scene,registered,review,canSee};
      const connected=walk===true&&orbit===true;
      const result=(connected&&project({...request,walk:true}))||project(request);
      if(!result)throw Error();
      const capture=connected&&result.walk&&prepare?prepare(result):null;
      const {visible}=result;
      const orientation=camera(result,scene,width,review?.bearing);
      // Freeze the selected pair while moving through an unchanged slice.
      // Never reuse a choice or a projection from the previous interaction.
      const key=digest([play,actor,id,width,result.scene,orientation.mounts,connected]);
      if(previous?.key===key&&(revision>previous.revision||revision===previous.revision&&head===previous.head))
        Object.assign(orientation,previous.pose);
      // All negotiated rooms share north. Leave the two raster views free
      // to use the most legible bearings if the phone loses its GL context.
      if(connected)orientation.turns=0;
      const {bearing,turns,reverse}=orientation;
      if(bearing==='south')delete visible.bearing;
      else visible.bearing=bearing;
      views.set(visible,orientation);
      const pieceStarts=connected?[]:undefined;
      const output=reader.frame({...result,scene:digest([result.scene,orientation]),orientation,pieceStarts,
        current,stamp,width,terrainOnly:!!session.encounter,house:{...house,frame:null},session:{...session,frame:null}},orbit,zeroTier);
      if(!output)throw Error();
      if(connected&&output.orbit){
        // Never attach geometry to an unobserved room or to a stale view.
        // The original orbit and legacy frame remain independently usable.
        const add=(name,value)=>{
          if(!value)return;
          output[name]=value;
          if(!require('../../../room-build/render/indexed-png.cjs').measure(output,
            {...house,frame:null},{...session,frame:null},zeroTier).fits)delete output[name];
        };
        add('walk',result.walk);
        try{
          add('floor',require('../../../connected-floors.cjs').project({dm:observer,state,stamp,registered,visible,lookup}));
        }catch{delete output.floor}
        try{add('picks',picks(result,scene,output,pieceStarts))}catch{delete output.picks}
        if(dm.head(state)!==head)throw Error();
        if(capture&&output.walk)capture(output,pair);
      }
      previous={key,revision,head,pose:{bearing,turns,reverse}};
      return output;
    }catch{clear();return null}
  }
  // Use the same observer, visibility mask and collision graph as a full
  // frame. Remap just the party and route points. No doors, scenery, or
  // original map coordinates are needed to revalidate the next step.
  function stride(state,stamp,view){
    const {scene,registered,review}=lookup(state.play.members[stamp.actor].place);
    const session={actions:view.actions.map(({id,label,verb})=>({id,label,verb}))};
    const result=project({dm,state,stamp,session,scene,registered,review,canSee,walk:true});
    if(!result?.walk||dm.head(state)!==stamp.head)return null;
    const {inSquares}=require('../../../room-build/placement/coordinates.cjs');
    const {v,key,party,routes}=result.walk,points=[],used=new Map();
    function index(i){
      if(!used.has(i))used.set(i,points.push(inSquares(result.anchors[i]).map(n=>Math.round(n*10000)/10000))-1);
      return used.get(i);
    }
    const actors=result.actors.map(index);
    const walk={v,key,party:party.map(p=>({...p,point:index(p.point)})),
      routes:routes.map(r=>({choice:r.choice,path:r.path.map(index)}))};
    return {actors,walk,points};
  }
  return Object.freeze({frame,clear,stride});
}
module.exports=Object.freeze({open,project,camera});
