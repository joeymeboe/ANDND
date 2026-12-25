'use strict';
// Playwright serializes this function alone. The in-memory client exposes
// read-only references to its existing projection and marker calculations.
module.exports=async function inspect({frame,objects,combat,yaw,tilt,focus}){
  const {width,height,floor,portals,orbit:mesh}=frame;
  const root=document.querySelector('#areaRoot');
  root.innerHTML='<style>#areaRoot .rv-stage {width:100vw!important;height:276px!important;max-height:none!important;max-width:none!important} #areaRoot main {width:100vw}</style><main id="session-room"></main>';
  const host=root.querySelector('main'),actions=portals.map(p=>({id:p.choice,verb:'inspect',label:p.label}));
  const lens={key:floor.key,width,yaw,tilt,scale:width/5,target:(focus??mesh.points[0]).slice()};
  lens.target[2]+=.2;
  let selected=[];
  const hud={blocked:()=>false,dismiss:()=>false,select:r=>selected=r.choices};
  function mount(f,container=host){
    const view={actor:'hero',place:'audit',actions,frame:f,encounter:!!combat,combat};
    return RoomView.mount(container,f,()=>{throw Error('Unexpected dispatch')},
      {view,hud,cameras:new Map([[floor.key,lens]]),hints:false,still:true,
       allowed:p=>actions.some(a=>a.id===p.choice)});
  }
  const pixels=b=>b.getContext('2d').getImageData(0,0,width,height).data;
  const different=(p,q,i)=>Math.abs(p[i]-q[i])+Math.abs(p[i+1]-q[i+1])+Math.abs(p[i+2]-q[i+2])>45;
  const room=mount(frame);
  if(!await room.ready)throw Error('WebGL unavailable');
  try{
    const {board}=room,{orbit,markers,choices}=room.inspectVisual();
    const bounds=board.getBoundingClientRect();
    if(!bounds.width||!bounds.height||width!==board.width||height!==board.height)throw Error('Invalid canvas '+[bounds.width,bounds.height,board.width,board.height]);
    board.setPointerCapture=()=>{};
    function tap([x,y]){
      selected=[];
      for(const event of ['pointerdown','pointerup'])board.dispatchEvent(new PointerEvent(event,
        {bubbles:true,button:0,isPrimary:true,pointerId:42,clientX:bounds.x+x*bounds.width/width,
          clientY:bounds.y+y*bounds.height/height}));
      return selected;
    }
    const base=pixels(board),plain=board.toDataURL(),camera=orbit.camera();
    let contrast=0;
    for(let i=0;i<base.length;i+=4)if(Math.abs(base[i]-base[0])+Math.abs(base[i+1]-base[1])+Math.abs(base[i+2]-base[2])>36)contrast++;
    const results=[];
    for(const {id,start,count} of objects){
      const xyz=mesh.tri.slice(start,start+count).flatMap(t=>t.slice(0,3).map(j=>mesh.xyz[j]));
      const points=xyz.map(p=>orbit.project(orbit.world(p)));
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const box=[Math.floor(Math.min(...xs)),Math.floor(Math.min(...ys)),Math.ceil(Math.max(...xs)),Math.ceil(Math.max(...ys))];
      const [x,y,r,b]=box,clipped=x<0||y<0||r>width||b>height;
      results.push({id,box,clipped,pixels:0,taps:[]});
    }
    // One paired color pass. Geometry, actors, material depth, and camera
    // are identical. Only prop pixels surviving WebGL depth should change.
    const colored=structuredClone(frame),o=colored.orbit;
    const paint=o.rgb.push([255,0,255])-1;
    for(const {start,count} of objects)for(let i=start;i<start+count;i++)o.tri[i][3]=paint;
    const probeHost=document.createElement('main');
    host.after(probeHost);
    const probe=mount(colored,probeHost);
    try{
      if(!await probe.ready)throw Error('Depth pass unavailable');
      const changed=pixels(probe.board);
      for(const [j,result] of results.entries()){
        const {start,count}=objects[j],[left,top,right,bottom]=result.box;
        const coords=[];
        for(let y=Math.max(0,top);y<Math.min(height,bottom);y++)for(let x=Math.max(0,left);x<Math.min(width,right);x++){
          const i=4*(y*width+x);
          if(different(base,changed,i)&&changed[i]>changed[i+1]+25&&changed[i+2]>changed[i+1]+25)
            coords.push([x+.5,y+.5]);
        }
        // Differentiate overlapping projected bounds with the same nearest
        // face calculation the input handler uses, including equal-depth ties.
        const step=Math.max(1,Math.ceil(coords.length/32));
        let hits=0;
        for(let i=0;i<coords.length;i+=step){
          const p=coords[i],face=orbit.surfaceAt(...p)?.index;
          if(face>=start&&face<start+count){
            hits++;
            const distance=q=>Math.hypot(q[0]-(left+right)/2,q[1]-(top+bottom)/2);
            if(!result.point||distance(p)<distance(result.point))result.point=p;
          }
        }
        result.changedPixels=coords.length;
        result.probes=Math.ceil(coords.length/step);
        result.hits=hits;
        result.pixels=Math.round(coords.length*hits/Math.max(1,result.probes));
        if(result.point&&!combat&&objects[j].interactive)result.taps=tap(result.point);
      }
    }finally{probe.dispose();probeHost.remove()}
    room.hints(true);
    const marked=pixels(board),positions=combat?[]:markers(),pins=[];
    for(const [i,p] of positions.entries())if(p){
      const [x,y]=p;
      let changed=0;
      for(let v=Math.floor(y)-8;v<=y+8;v++)for(let u=Math.floor(x)-8;u<=x+8;u++)
        if(u>=0&&u<width&&v>=0&&v<height&&different(base,marked,4*(v*width+u)))changed++;
      const overlaps=positions.some((q,k)=>k!==i&&q&&Math.hypot(x-q[0],y-q[1])<20);
      pins.push({id:choices[i].choice,point:p,changed,overlaps,taps:tap(p)});
    }
    return {plain,marked:board.toDataURL(),camera,contrast,objects:results,pins};
  }finally{room.dispose()}
};
