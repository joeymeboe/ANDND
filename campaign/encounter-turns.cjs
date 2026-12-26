'use strict';
// Connected turns for the existing group resolver. Only field encounters call
// this adapter. Persist the budget, sightings and pending decisions, never a
// second copy of the party or an alternate board.
const {Characters:C}=require('./game-runtime.cjs');
const E=require('./dm-house-events43.cjs');
const fields=require('./field-effects.cjs');
const sightRule=require('./creature-sight.cjs');
const T=require('./dm-house-crossings43.cjs');
const {check}=require('./rules-expansion/record.cjs');
const U=require('./unified-combat.cjs');
const placement=()=>require('./encounter-placement.cjs');
const foeId=i=>'foe'+(i+1);
const foeName=(f,p,i)=>U.profile(f,p,i).label+(!f.profiles&&f.hp.length>1?' '+(i+1):'');
const key=p=>p.q+','+p.r;
const same=(a,b)=>a.q===b.q&&a.r===b.r;
const hostile=f=>f.order[f.index]==='enemies'||!!f.turns?.intercept;
const invisible=(s,k)=>!E.moonlit(s,k)&&s.buffs?.some(v=>v.target===k&&v.spell==='invisibility'&&v.left>0);
const living=(s,k)=>s.sheets[k].hp>0&&s.members[k].status==='alive';
function board(s,actor=s.actor){
  const {fight:f}=s,P=placement(),g=P.grid(f,s,actor),units={},foes=[];
  for(const k of f.party){
    const m=s.members[k];
    if(!m.position||m.status!=='alive')continue;
    units[k]={...P.pos(m.position),id:k,hp:s.sheets[k].hp,invisible:!!invisible(s,k)};
  }
  for(const [i,at] of f.origins.entries()){
    if(!f.hp[i]||!at)continue;
    const cells=g.footprint(P.pos(at),U.field(f,i).footprint);
    foes[i]=cells;
    // Square uses its hostile class tag only for occupancy checks.
    cells.forEach((p,j)=>{
      const id=foeId(i)+(j?'_'+j:'');
      units[id]={...p,id,cls:'wolf',i,hp:f.hp[i]};
    });
  }
  return {g,units,foes};
}
function sight(s,b,k,i,withLight=true){
  const from=b.units[k];
  if(!from||withLight&&!E.canSee(s,k))return [];
  const cells=b.foes[i]||[];
  return cells.flatMap(to=>{
    const line=b.g.sight(b,from,to);
    // Touch and melee adapters reserve zero as "no legal line". A
    // co-located swarm or fixed door is within the first reach band.
    return line.visible?[{to,feet:Math.max(5,b.g.distance(from,to)),cover:line.cover}]:[];
  }).sort((a,c)=>a.feet-c.feet||a.cover-c.cover);
}
function foe(s,i){
  const f=s.fight,id=foeId(i),e=f.effects?.[id]??{};
  const invisible=e.invisible||s.buffs?.some(r=>r.target===id&&r.spell==='invisibility'&&r.left>0);
  const at=f.origins?.[i];
  const outlined=e.outlined||invisible&&at&&f.party.some(k=>{
    const m=s.members[k],a=m.position;
    return (m.moonUntil>s.clock||f.effects?.[k]?.moonlight>f.round)&&a&&a[0]===at[0]&&
      Math.max(Math.abs(a[1]-at[1]),Math.abs(a[2]-at[2]))<=6;
  });
  return {...e,id,invisible,outlined,active:f.hp[i]>0&&!!at&&e.active!==false,
    blind:e.blind||f.solarBlind?.[i]>f.round};
}
function visible(s,k,i){
  if(fields.obscured(s,s.members[k].position)||fields.obscured(s,s.fight.origins[i]))return false;
  if(!sightRule.enabled())return !!sight(s,board(s),k,i).length;
  if(T.version()>=6&&s.journey?.geography&&s.fight.origins[i]){
    const m=s.members[k],node=placement().survey().x.content.nodes[m.place];
    if(node?.sight&&m.position&&node.sight(m.position,s.fight.origins[i])===false)return false;
  }
  return s.fight.party.includes(k)&&sightRule.visible(sightRule.member(s,k),foe(s,i));
}
function visibleCells(s,k,i){
  if(!sightRule.enabled())return sight(s,board(s),k,i).map(v=>v.to);
  return visible(s,k,i)?board(s).foes[i]||[]:[];
}
// Battle adapters also serve historical, non-field room encounters.
function sees(s,k,target){
  if(!s.fight?.field||!sightRule.enabled())return E.canSee(s,k);
  if(Number.isInteger(target))return visible(s,k,target);
  if(target!==undefined&&target!==k)return s.fight.party.includes(target)&&sightRule.partyVisible(s,k,target);
  return sightRule.canObserve(s,k);
}
const feet=(s,k,i)=>sight(s,board(s),k,i,false)[0]?.feet||0;
function partyFeet(s,k,t){
  const b=board(s),a=b.units[k],u=b.units[t];
  return a&&u&&b.g.sight(b,a,{...u,invisible:false}).clear?Math.max(5,b.g.distance(a,u)):0;
}
const cover=(s,k,i)=>sight(s,board(s),k,i,false)[0]?.cover||0;
// Match the measured Square weapons. These ranges are in feet. Spell
// adapters with their own metadata still enforce their printed ranges.
const ranges={crossbow:[80,320],dart:[20,60],shortbow:[80,320],sling:[30,120],
  blowgun:[25,100],'hand-crossbow':[30,120],'heavy-crossbow':[100,400],longbow:[150,600]};
const spells={'fire-bolt':120,'ray-of-frost':60,'sacred-flame':60,'eldritch-blast':120,
  missile:120,'magic-missile':120,'poker-add':60,'vow-of-enmity':10};
const melee=new Set(['unarmed','martial-arts','flurry-of-blows','pug-jab','pug-one-two','master-help','master-help-action']);
const primary=new Set(['strike','reckless-attack','war-priest','great-weapon-fighting','pug-extra','pug-haymaker',
  'precision-attack','lunging-attack','distracting-strike','goading-attack','trip-attack']);
function limit(s,c,u){
  const q=c.action==='activate-kitty'?s.sheets[c.owner].cards.kitty.spell:c.spell||c.action;
  if(Object.hasOwn(spells,q))return spells[q];
  if(melee.has(q))return 5;
  if(q.startsWith('offhand-'))return u.attacks.find(w=>w.id===q.slice(8))?.reach??5;
  if(!primary.has(q))return Infinity;
  const w=u.primary;
  return w.kind==='ranged'?ranges[w.id]?.[1]??0:(w.reach??5)+(q==='lunging-attack'?5:0);
}
function filter(s,push){
  const k=s.actor,b=board(s),u=C.profile(s.sheets[k]),seen=new Map(),lit=sees(s,k);
  const distance=i=>{
    if(!seen.has(i))seen.set(i,sight(s,b,k,i,false)[0]?.feet||Infinity);
    return seen.get(i);
  };
  return (op,c,...args)=>{
    if(op==='battle'&&sightRule.enabled()&&c.action==='poker-confirm'){
      const menu=s.fight.effects[k].poker;
      if(menu?.targets?.some(i=>!visible(s,k,i)||distance(i)>(menu.first.spell==='missile'?120:60)))return;
    }
    if(op==='battle'&&Number.isInteger(c.key)){
      const d=distance(c.key);
      if(s.fight.effects[k]?.charmedBy===c.key)return;
      if(fields.focused(s,'Levitation')?.target===k&&limit(s,c,u)<=10)return;
      if(!Number.isFinite(d)||d>limit(s,c,u)||Number.isInteger(c.second)&&distance(c.second)>5)return;
      // Only historical menus permitted an audible adjacent strike.
      if(sightRule.enabled()){
        if((fields.obscured(s,s.members[k].position)||fields.obscured(s,s.fight.origins[c.key]))&&
           ['strike','unarmed','shoot'].includes(c.action))return push(op,c,...args);
        if(!visible(s,k,c.key)||Number.isInteger(c.second)&&!visible(s,k,c.second))return;
      }else if(!lit&&!(d===5&&['strike','unarmed'].includes(c.action)))return;
    }
    if(c?.action==='first-aid'&&partyFeet(s,k,c.key)!==5)return;
    push(op,c,...args);
  };
}
function disadvantaged(s,k,i,w){
  if(w?.kind==='ranged'&&feet(s,k,i)>ranges[w.id]?.[0])return true;
  const b=board(s);
  return b.foes.some((cells,j)=>sight(s,b,k,j,false).some(v=>v.feet<=5)&&!invisible(s,k));
}
// Forced movement uses the same footprint, blockers and edges as pursuit.
// No movement debit, doorway transition or opportunity attack.
function pull(s,p,target,apply=false){
  const b=board(s),g=b.g,f=s.fight,P=placement(),to=b.units[s.actor];
  const enemy=Number.isInteger(target),root=b.units[enemy?foeId(target):target];
  if(!root||!to||root===to)return 0;
  const n=enemy?U.field(f,target).footprint:1,blocked=Object.values(b.units).filter(u=>enemy?u.i!==target:u.id!==target);
  const distance=q=>(q.q-to.q)**2+(q.r-to.r)**2;
  let at=root,moved=0;
  for(let i=0;i<2;i++){
    const cells=g.footprint(at,n);
    if(cells.some(c=>g.distance(c,to)<=5))break;
    const next=g.neighbors(at).filter(q=>g.place(q)===g.place(at)&&distance(q)<distance(at)&&
      g.fits(q,n,blocked)&&g.footprint(q,n).every((c,j)=>g.neighbors(cells[j]).some(u=>same(u,c))))
      .sort((a,b)=>distance(a)-distance(b))[0];
    if(!next)break;
    at=next;moved+=5;
    if(apply){
      if(enemy)f.origins[target]=P.world(at);
      else commit(s,target,p,P.world(at));
    }
  }
  return moved;
}
function speed(s,k){
  const a=s.sheets[k],e=s.fight.effects[k],m=s.members[k];
  const fatigue=Math.max(m.exhaustion,a.pugilist?.exhaustion||0);
  // A spirit bond restricts certain crossings (already absent from the
  // approved graph), not ordinary steps inside a permitted area.
  if(!living(s,k)||e.grab||e.frozen||m.fallen||fatigue>=5)return 0;
  const fast=s.buffs?.some(r=>r.target===k&&r.spell==='longstrider'&&r.left>0);
  if(fields.focused(s,'Levitation')?.target===k)return 0;
  const step=s.fight.turns?.lightStep&&s.fight.order[s.fight.index]===k?s.fight.turns.lightStep:0;
  return Math.max(0,Math.floor((e.borrowed?2:1)*(5*C.profile(a).speed+(fast?10:0)+step)/(fatigue>=2?2:1))-(e.frostUntil>=s.fight.round?10:0));
}
function remaining(s,k){
  const f=s.fight,t=f.turns;
  if(f.order[f.index]!==k||f.reaction||f.strikeChoice)return 0;
  const base=speed(s,k);
  return base?Math.max(0,base+(t?.extra||0)-(t?.spent||0)):0;
}
function begin(f){
  f.turns??={spent:0,reacted:{},last:{}};
}
function reset(f){
  const t=f.turns;
  if(!t)return;
  t.spent=0;
  delete t.extra;delete t.disengaged;
  delete t.lightStep;delete t.lightDashes;
  if(f.order[f.index]==='enemies')t.reacted={};
}
function paths(s,k){
  const out=new Map(),budget=remaining(s,k);
  if(!budget)return out;
  const b=board(s),g=b.g,P=placement();
  for(const {at,path,cost} of g.paths(b,k).values()){
    if(!cost||cost>budget||g.occupied(b,at))continue;
    const target=P.world(at);
    out.set(String(target),{target,cost,path:path.map(x=>P.world(x)),at,from:b.units[k]});
  }
  return out;
}
const path=(s,k,at)=>paths(s,k).get(String(at))?.path||[];
function movement(s,choice){
  const f=s.fight,k=s.actor,g=placement().grid(f,s,k);
  if(f.order[f.index]!==k)return;
  for(const {target,cost,from,at} of paths(s,k).values())
    choice('move',target,'Move · '+g.label(from,at)+' · '+cost+' ft');
  if(!f.used&&speed(s,k)){
    choice('dash',k,'Dash · Action · +'+speed(s,k)+' ft');
    if(!f.turns?.disengaged)choice('disengage',k,'Disengage · Action');
  }
  if(!f.used&&!E.canSee(s,k)&&!s.world.smoke?.includes(s.members[k].place))
    for(const [type,name] of E.lights(s,k))choice('light',type,name+' · Action');
}
function action(s,cmd,rows){
  const k=s.actor,f=s.fight;
  check(!f.used&&f.order[f.index]===k);
  if(cmd.action==='light'){
    const name=E.lights(s,k).find(([id])=>id===cmd.key)?.[1];
    check(name);
    E.ignite(s,k,cmd.key);
    if(cmd.key==='magic')f.actionSpell=true;
    placement().travel().notice(s,k,E.canSee(s,k));
    E.effect(rows,'battle.light',k,f.party,s.sheets[k].name+' · '+name+'.');
  }else if(cmd.action==='dash'){
    const t=f.turns;
    t.extra=(t.extra||0)+speed(s,k);
    // A speed increase this turn also applies to each preceding Dash.
    if(!f.bonus&&!t.lightStep&&s.sheets[k].cls==='mystic'&&C.profile(s.sheets[k]).mystic.learning.talents.includes('light-step'))
      t.lightDashes=(t.lightDashes||0)+1;
  }
  else f.turns.disengaged=true;
  f.used=true;
}
// A foe only knows a position it saw, or the far end of a passage it
// saw someone cross. Never follow a live hidden member as a path target.
function spots(s,p,b,cells,i,k,at=b.units[k],reach){
  if(sightRule.enabled()){
    if(!at||!living(s,k))return false;
    const blindsight=p.vision==='blindsight'&&cells.some(from=>b.g.distance(from,at)<=p.visionFeet);
    if(!sightRule.visible(foe(s,i),sightRule.member(s,k),{blindsight}))return false;
    // Perception can update memory without a physical line. Attack and
    // opportunity checks always supply reach and require the clear ray.
    return arguments.length<8||Number.isFinite(reach)&&cells.some(from=>b.g.distance(from,at)<=reach&&b.g.sight(b,from,at).clear);
  }
  reach??=p.visionFeet??60;
  if(!at||!living(s,k)||invisible(s,k)&&p.vision!=='blindsight')return false;
  if(p.vision!=='blindsight'&&s.world.smoke?.includes(b.g.place(at)))return false;
  return cells.some(from=>b.g.distance(from,at)<=reach&&b.g.sight(b,from,{...at,invisible:false}).visible);
}
function release(s){
 const f=s.fight;
 for(const [i,k] of Object.entries(f.grips||{}))
   if(!f.hp[i]||!living(s,k)||f.effects[k].frozen||feet(s,k,Number(i))!==5)delete f.grips[i];
}
function commit(s,k,p,at){
  const f=s.fight,m=s.members[k],P=placement(),b=board(s),g=b.g,travel=P.travel();
  const from=b.units[k],to=P.pos(at),link=g.token(from,to),place=g.place(to);
  travel.land(s,k,at,E.canSee,{place,token:link});if(link)s.crossings++;
  release(s);
  b.foes.forEach((cells,i)=>{
    const observer=U.profile(f,p,i);
    if(spots(s,observer,b,cells,i,k,to)||(!sightRule.enabled()||f.field.unified)&&link&&spots(s,observer,b,cells,i,k,from))f.turns.last[i]=at;
    else if(spots(s,observer,b,cells,i,k,from))f.turns.last[i]=P.world(from);
  });
}
// A reaction suspends this exact step. It cannot use a new destination,
// recharge movement or react twice. The ordinary resolver owns every die.
function walk(s,f,p,rows,opponent,destination){
  const t=f.turns,P=placement(),pending=t.intercept,k=pending?.k??s.actor;
  const route=pending?.route??path(s,k,destination);
  check(route.length&&f.order[f.index]===k);
  let before=t.spent;
  const receipt=()=>{
    const moved=t.spent-before;
    if(moved)E.effect(rows,'battle.move.'+t.spent,k,f.party,s.sheets[k].name+' moves '+moved+' ft.',{feet:moved});
    before=t.spent;
  };
  function interrupt(){
    if(opponent(s,f,p,rows))return true;
    delete t.intercept;
    s.actor=k;
    return false;
  }
  if(pending&&interrupt())return;
  while(route.length&&living(s,k)&&!f.effects[k].frozen&&!f.effects[k].grab&&f.hp.some(Boolean)){
    const b=board(s,k),g=b.g,from=b.units[k],at=route[0],to=P.pos(at);
    const cost=g.stepCost(b,k,to,from);
    const legal=g.neighbors(from).some(point=>same(point,to))&&Number.isFinite(cost);
    if(!legal&&(f.field.unified||T.version()>=4&&pending))break;
    check(legal);
    if(cost>remaining(s,k))break;
    const leaves=!t.disengaged&&!E.affected(s,k,'slippery')?b.foes.findIndex((cells,i)=>cells&&!t.reacted[i]&&!f.disruptions?.[i]&&
      spots(s,U.profile(f,p,i),b,cells,i,k,from,U.field(f,i).reach)&&!spots(s,U.profile(f,p,i),b,cells,i,k,to,U.field(f,i).reach)):-1;
    if(leaves!==-1){
      t.intercept={i:leaves,k,route};
      t.reacted[leaves]=true;
      receipt();
      E.effect(rows,'battle.intercept.'+leaves,k,f.party,foeName(f,p,leaves)+' · Opportunity attack.');
      if(interrupt())return;
      continue;
    }
    t.spent+=cost;
    commit(s,k,p,route.shift());
    if(g.ctx&&U.event(s,f,placement().survey().records,at,g.place(to)))break;
  }
  receipt();
}
// Search only paths the creature can actually occupy. A guard never
// leaves its home. A pursuer may use approved known passages. Looking for
// an unseen member uses the last observation and stops at physical contact.
function plan(s,p,b,i,seen){
  const {g}=b,f=s.fight,P=placement(),field=U.field(f,i),n=field.footprint,guard=field.behavior==='guard';
  const root=b.units[foeId(i)],memory=f.turns.last[i]&&P.pos(f.turns.last[i]);
  if(!seen.length&&!memory)return;
  const blocked=Object.values(b.units).filter(u=>u.i!==i&&(u.i!==undefined||seen.includes(u.id)));
  const sim={units:{[root.id]:root}};
  const home=g.place(root),reach=p.jewels?60:field.reach;
  if(g.ctx){
    const {atlas,allow,blocked:parked}=g.ctx;
    const occupied=new Set([...parked,...blocked.map(q=>String(P.world(q)))]);
    const tree=require('./unified-route.cjs').query(atlas,{from:P.world(root),size:n,occupied,
      diagonal:true,allow,known:at=>!guard||atlas.cell(at).place===home,
      terrain:at=>atlas.cell(at).terrain==='rough'?10:5});
    for(const key of tree.reachable.keys()){
      const at=key.split(',').map(Number),cells=g.footprint(P.pos(at),n);
      const target=seen.find(k=>spots(s,p,b,cells,i,k,b.units[k],reach));
      if(target||!seen.length&&cells.some(c=>same(c,memory)))
        return {target,cost:tree.reachable.get(key),path:tree.route(at).map(q=>({next:P.pos(q.at),step:q.cost}))};
      if(field.fixed||field.behavior==='hold')break;
    }
    return;
  }
  // A journal with a bounded encounter supplies a smaller set of
  // witnessed edges to the same solver. Never run a second pursuit loop.
  const tree=require('./game-runtime.cjs').RouteTree.search(root,at=>{
    if(field.fixed||field.behavior==='hold')return [];
    const cells=g.footprint(at,n),edges=[];
    for(const next of g.neighbors(at)){
      if(guard&&g.place(next)!==home||!g.fits(next,n,blocked))continue;
      if(n>1){
        const moved=g.footprint(next,n);
        if(cells.some((c,j)=>!g.neighbors(c).some(q=>same(q,moved[j]))))continue;
      }
      edges.push({at:next,cost:g.stepCost(sim,root.id,next,at)});
    }
    return edges;
  },{key});
  for(const [id,cost] of tree.reachable){
    const {at}=tree.best.get(id),cells=g.footprint(at,n);
    const target=seen.find(k=>spots(s,p,b,cells,i,k,b.units[k],reach));
    if(target||!seen.length&&cells.some(c=>same(c,memory)))
      return {target,cost,path:tree.route(at).map(q=>({next:q.at,step:q.cost}))};
  }
}
function enemy(s,f,p,i,rows){
  const field=U.field(f,i);
  p=U.profile(f,p,i);
  const b=board(s,foeId(i)),g=b.g,P=placement(),root=b.foes[i],t=f.turns;
  if(!root)return;
  release(s);
  const pinned=f.grips?.[i];
  const held=f.party.find(k=>f.effects[k].grabber===i&&living(s,k));
  const seen=f.party.filter(k=>spots(s,p,b,root,i,k));
  if(held&&seen.includes(held)&&spots(s,p,b,root,i,held,b.units[held],field.reach))return held;
  if(seen.length)t.last[i]=P.world(b.units[seen[0]]);
  // A ranged creature can shoot from a legal square without first closing
  // into melee. Try its free disengagement before consuming the shot.
  const gun=f.shots?.[i];
  if(gun){
    const visible=seen.filter(k=>spots(s,p,b,root,i,k,b.units[k],gun.far));
    if(visible.length){
      const distance=(q,k)=>g.distance(q,b.units[k]);
      const at=root[0];
      if(!pinned&&visible.some(k=>distance(at,k)<=5)){
        const blocked=Object.values(b.units).filter(u=>u.i!==i);
        const safe=g.neighbors(at).find(q=>g.fits(q,1,blocked)&&g.place(q)===g.place(at)&&
          seen.every(k=>distance(q,k)>5)&&spots(s,p,b,[q],i,visible[0],b.units[visible[0]],gun.far));
        if(safe){
          f.origins[i]=P.world(safe);
          E.effect(rows,'foe.escape.'+i,foeId(i),f.party,foeName(f,p,i)+' · Nimble Escape.');
        }
      }
      return visible[0];
    }
  }
  const action=plan(s,p,b,i,seen);
  if(!action)return;
  if(action.target)t.last[i]=P.world(b.units[action.target]);
  const speed=pinned?0:Math.max(0,field.speed-(t.slow?.[i]?10:0));
  if(t.slow)delete t.slow[i];
  let left=speed-(f.prone?.[i]?Math.floor(speed/2):0);
  const dash=action.cost>left;
  if(dash)left+=speed;
  const occupied=Object.values(b.units).filter(u=>u.i!==i);
  let moved=0;
  const before=f.party.filter(k=>living(s,k)&&visible(s,k,i));
  for(const {next,step} of action.path){
    if(step>left||!g.fits(next,field.footprint,occupied))break;
    left-=step;moved+=step;
    f.origins[i]=P.world(next);
    const here=g.footprint(next,field.footprint);
    if(!seen.length&&f.party.some(k=>spots(s,p,b,here,i,k,b.units[k],field.reach)))break;
  }
  const end=g.footprint(P.pos(f.origins[i]),field.footprint);
  if(moved){
    const audience=f.party.filter(k=>living(s,k)&&visible(s,k,i));
    if(audience.length)E.effect(rows,'foe.move.'+i,foeId(i),audience,
      foeName(f,p,i)+(dash?' dashes':' moves')+(audience.every(k=>before.includes(k))?' '+moved+' ft.':' into view.'));
  }
  const target=action.target??f.party.find(k=>spots(s,p,b,end,i,k,b.units[k],field.reach));
  if(target&&spots(s,p,b,end,i,target,b.units[target],field.reach)){
    t.last[i]=P.world(b.units[target]);
    if(!dash)return target;
  }else if(t.last[i]&&end.some(q=>same(q,P.pos(t.last[i]))))delete t.last[i];
}
// Illusions require a currently visible subject from the attacking token,
// independent of what the player sees. Supplemental ability and sense facts
// come from an exact matching 2014 profile, never an assumed generic save.
function observer(f,p,i){
 const base=U.profile(f,p,i);
 if(!f.profiles)return base;
 const fact=require('./shared-world/index.cjs').catalog()?.encounters?.[f.id]?.roster?.[i];
 if(fact?.cls!=='goblin'||![8,14,10,10,8,8].every((n,j)=>base.scores?.[['str','dex','con','int','wis','cha'][j]]===n))return base;
 // https://www.dnd5eapi.co/api/2014/monsters/goblin
 return {...base,intSave:0,chaSave:-1,conSave:0,vision:'darkvision',visionFeet:60};
}
function observes(s,p,i,k){
 const b=board(s,foeId(i)),cells=b.foes[i];
 return !!(cells&&b.units[k]&&spots(s,p,b,cells,i,k,b.units[k],p.visionFeet));
}
module.exports={observer,observes,sees,pull,foeId,foeName,hostile,visibleCells,visible,feet,partyFeet,cover,disadvantaged,filter,
  remaining,speed,commit,path,movement,action,begin,reset,walk,enemy};
