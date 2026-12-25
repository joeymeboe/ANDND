// Only the current lane actor is animated. The quest owns the formation,
// membership, waiting place and pose at each saved movement checkpoint.
const StreetParty=(()=>{
  'use strict';
  const label=document.getElementById('allyMarker');
  function sync(game,s,dt){
    const w=s?.world,a=s?.actors?.ally,old=game.ally;
    game.hero.cls=s?.actors?.hero.cls;
    const waiting=s?.invitation==='waiting';
    if(game.battle||w?.place!=='lane'||!a||a.dead||!a.hp||!(waiting||s.members.includes('ally'))){
      game.ally=null;
      label.hidden=true;
      return;
    }
    const pos=waiting?bakeryWait(w.positions.hero,w.waiting):
      laneFollower(game.hero,w.positions.hero,w.positions.ally);
    const same=old&&old.run===s.run&&old.waiting===waiting;
    const moved=same?dist(old,pos):0;
    const stride=same?old.stride:0;
    game.ally={x:pos.x,y:pos.y,yaw:pos.yaw,run:s.run,cls:a.cls,waiting,
      stride:stride+(+(moved>.0001)-stride)*Math.min(1,dt*22),
      phase:(same?old.phase:0)+moved*5.16};
    if(!same||old.name!==a.name){
      label.textContent=a.name+(waiting?' · Waiting':'');
      label.classList.toggle('waiting',waiting);
      label.setAttribute('aria-label','Open '+a.name+'’s character sheet'+(waiting?' · Waiting at bakery':''));
    }
    game.ally.name=a.name;
  }

  // Use the projected torso, including overhead views. Where two figures
  // overlap, the closer torso wins. Street doors retain first priority.
  function hit(cam,game,x,y){
    if(!game.ally)return false;
    const target={x,y};
    const miss=o=>dist(cam.xy(o,.95),target);
    const d=miss(game.ally);
    if(d>=miss(game.mara)||d>=miss(game.hero))return false;
    const top=cam.xy(game.ally,game.ally.cls==='wizard'?2.08:1.77);
    const feet=cam.xy(game.ally);
    return Math.abs(x-feet.x)<Math.max(15,.4*cam.scale)&&
      y>top.y-8&&y<feet.y+9;
  }
  function mark(cam,game){
    if(!game.ally){label.hidden=true;return}
    const head=cam.xy(game.ally,game.ally.cls==='wizard'?2.12:1.84),feet=cam.xy(game.ally);
    const W=innerWidth,H=innerHeight;
    if(head.x<6||head.x>W-6||feet.y<68||head.y>H-44){label.hidden=true;return}
    // Keep the marker out of the way of the other actors and their controls.
    // A tight view can still use the model or the companion tab on Sheet.
    const door=cam.xy(doorPoint(),1.1);
    const blocked=[{left:door.x-.52*cam.scale,right:door.x+.52*cam.scale,
      top:door.y-.8*cam.scale,bottom:door.y+.8*cam.scale}];
    for(const el of [document.getElementById('mara'),document.getElementById('bakeryDoor'),document.getElementById('joystick')]){
      if(el&&!el.hidden)blocked.push(el.getBoundingClientRect());
    }
    for(const person of [game.hero,game.mara]){
      const top=cam.xy(person,person.cls==='wizard'?2.1:1.8),base=cam.xy(person);
      blocked.push({left:base.x-cam.scale*.40,right:base.x+cam.scale*.40,top:top.y,bottom:base.y});
    }
    label.hidden=false;
    const half=label.offsetWidth/2;
    const side=half+.48*cam.scale+8;
    for(const [px,y,edge] of [[head.x,head.y-26,'above'],[feet.x,feet.y+27,'below'],
      [head.x-side,head.y-5,'left'],[head.x+side,head.y-5,'right']]){
      const x=clamp(px,half+6,W-half-6);
      if(y<90||y>H-88||Math.abs(px-x)>half-6||
        blocked.some(r=>r.left<x+half+7&&r.right>x-half-7&&r.bottom>y-24&&r.top<y+24))continue;
      label.dataset.edge=edge;
      label.style.setProperty('--anchor',px-x+'px');
      label.style.transform='translate(-50%,-50%) translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
      return;
    }
    label.hidden=true;
  }
  return {sync,hit,mark};
})();
