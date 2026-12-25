// Finite street bounds and a small, system-independent hex encounter.
const streetBounds={left:-2.79,right:2.79,bottom:-5.2,top:6.25};
// The bakehouse steps line up with the east edge of the walkable lane.
// The door mesh continues behind the steps, outside the street's bounds.
const bakeryLanding=Object.freeze({x:2.70,y:2.22});
const bakerSpot=Object.freeze({x:1.8,y:1.8});
const waitingSpot=Object.freeze({x:1.1,y:.55});
function bakeryWait(hero,previous){
  // A player can ask the companion to wait while standing on the usual spot.
  // Keep their alternative landing until rejoining, including across reloads.
  if(previous&&Number.isFinite(previous.x)&&Number.isFinite(previous.y)&&dist(hero,previous)>.805)return previous;
  const spot=dist(hero,waitingSpot)>.82?waitingSpot:{x:2.14,y:.48};
  return {place:'lane',...spot,yaw:2};
}
function insideLane(x,y){
  const b=streetBounds;
  return {x:clamp(x,b.left,b.right),y:clamp(y,b.bottom,b.top)};
}
function avoidNPC(point,npc){
  const radius=.83,d=dist(point,npc);
  if(d<radius){
    const a=Math.atan2(point.y-npc.y,point.x-npc.x);
    return insideLane(npc.x+radius*Math.cos(a),npc.y+radius*Math.sin(a));
  }
  return point;
}
// Joined followers trail the last committed street pose. Use the same
// calculation between checkpoints and when committing one, independent
// of the camera and render frame rate. Interior q/r cells never enter it.
function laneFollower(leader,from,prior){
  const available=p=>dist(p,bakerSpot)>=.82&&p.x>=streetBounds.left&&p.x<=streetBounds.right&&
    p.y>=streetBounds.bottom&&p.y<=streetBounds.top;
  function beside(p,last,previous){
    const d=last?dist(last,p):0;
    if(d>=.95&&d<=1.26&&available(last))return last;
    const base=d>.001?Math.atan2(last.y-p.y,last.x-p.x):(p.x>0?Math.PI:0);
    // When the hero turns back, yield sideways instead of walking
    // backwards in front of them all the way down the lane.
    const yieldAngle=last&&d<.95 ? .13 : 0;
    const limit=last?Math.max(1.25,dist(last,previous)-.7*dist(p,previous)):1.25;
    const radius=last?clamp(d,.96,limit):1.18;
    for(let i=0;i<48;i++){
      const theta=base+yieldAngle+Math.ceil(i/2)*(i%2?1:-1)*TAU/48;
      const spot={x:p.x+radius*Math.cos(theta),y:p.y+radius*Math.sin(theta)};
      if(available(spot)){
        const yaw=last&&dist(last,spot)>.0001?Math.atan2(spot.x-last.x,last.y-spot.y):leader.yaw;
        return {...spot,yaw};
      }
    }
    // At a tight corner the nearest legal shoulder can be farther away.
    return {...avoidNPC(insideLane(p.x+(p.x>0?-1.65:1.65),p.y),bakerSpot),yaw:leader.yaw};
  }
  if(!from||!prior||!Number.isFinite(prior.x)||!Number.isFinite(prior.y)){
    // On the front steps the baker already occupies the nearer shoulder.
    if(dist(leader,bakeryLanding)<.15)return {x:.58,y:2.14,yaw:1.35};
    return beside(leader);
  }
  const distance=dist(from,leader);
  if(distance===0&&available(prior)&&dist(prior,leader)>=.78&&dist(prior,leader)<2.4)return prior;
  if(distance>2.5)return beside(leader);
  let pos=prior,prev=from;
  const count=Math.max(1,Math.ceil(distance/.09));
  for(let i=1;i<=count;i++){
    const p={x:from.x+(leader.x-from.x)*i/count,y:from.y+(leader.y-from.y)*i/count};
    pos=beside(p,pos,prev);prev=p;
  }
  return pos;
}
// A waiting companion occupies one fixed spot, just like the baker.
function laneClearance(goal,npc,waiting){
  const p=avoidNPC(insideLane(goal.x,goal.y),npc);
  if(!waiting||dist(p,waiting)>=.81)return p;
  const angle=Math.atan2(p.y-waiting.y,p.x-waiting.x);
  for(let i=0;i<32;i++){
    const a=angle+Math.ceil(i/2)*(i%2?1:-1)*TAU/32;
    const q=insideLane(waiting.x+.82*Math.cos(a),waiting.y+.82*Math.sin(a));
    if(dist(q,npc)>=.82&&dist(q,waiting)>.805)return q;
  }
  return p;
}
function walkPath(start,goal,npc,waiting){
  const end=laneClearance(goal,npc,waiting);
  const people=waiting?[npc,waiting]:[npc];
  const nodes=[start,end];
  for(const person of people)for(let i=0;i<16;i++)
    nodes.push(insideLane(person.x+.915*Math.cos(TAU*i/16),person.y+.915*Math.sin(TAU*i/16)));
  function clear(p,q){
    const dx=q.x-p.x,dy=q.y-p.y;
    return people.every(person=>{
      const t=clamp(((person.x-p.x)*dx+(person.y-p.y)*dy)/(dx*dx+dy*dy||1),0,1);
      return dist({x:p.x+t*dx,y:p.y+t*dy},person)>.805;
    });
  }
  if(clear(start,end))return [end];
  let costs=nodes.map(()=>Infinity),prev=[],open=new Set(nodes.keys());
  costs[0]=0;
  while(open.size){
    let i=[...open].sort((a,b)=>costs[a]-costs[b])[0];
    if(i===1)break;
    open.delete(i);
    for(let j of open){
      const c=costs[i]+dist(nodes[i],nodes[j]);
      if(c<costs[j]&&clear(nodes[i],nodes[j])){costs[j]=c;prev[j]=i}
    }
  }
  if(!Number.isFinite(costs[1]))return [];
  let path=[];
  for(let i=1;i>0;i=prev[i])path.unshift(nodes[i]);
  return path;
}
function encounter(){
  const cells=[],index=new Map(),neighbors=[[0,1],[1,0],[1,-1],[0,-1],[-1,0],[-1,1]];
  const cellAt=(q,r)=>index.get(q+','+r);
  for(let r=-3;r<=3;r++)for(let q=-4;q<=4;q++){
    const x=(q+r/2)*Math.sqrt(3)*.64,y=.96*r;
    if(Math.abs(x)>2.8)continue;
    const cell={q,r,x,y,block:Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=1};
    cells.push(cell);index.set(q+','+r,cell);
  }
  const near=p=>cells.reduce((a,b)=>dist(a,p)<dist(b,p)?a:b);
  function find(a,b){
    if(!a||!b||a.block||b.block)return null;
    const queue=[a],prev=new Map([[a,null]]);
    for(let x of queue){
      if(x===b){
        let path=[];for(let t=b;t!==a;t=prev.get(t))path.unshift(t);
        return path;
      }
      const adjacent=neighbors.map(([q,r])=>cellAt(q+x.q,r+x.r))
        .filter(c=>c&&!c.block&&!prev.has(c)).sort((u,v)=>dist(u,b)-dist(v,b));
      for(let c of adjacent){prev.set(c,x);queue.push(c)}
    }
    return null;
  }
  return {cells,near,find,cellAt,goal:cellAt(0,2),current:cellAt(0,-2),wolf:cellAt(0,0),pins:[],route:[],budget:8,turn:1,locked:0};
}
