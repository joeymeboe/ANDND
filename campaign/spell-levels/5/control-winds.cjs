'use strict';
// XGE p. 152. The host owns the path, line segment and actual fall.
const {rule,check,axis,unit,event,complete,owner,action,prone,entry,active,survey,
  inside,save,has,distance,n,Conditions}=require('../../dm-spell-nature.cjs');
const id='control-winds',level=5;
function inspect(src,site,selection,s,scene){
  check(site.air===true&&site.volumeVisible===true&&src.cells.every(p=>scene.knownPoint(s.turn.active,p)));
  check(['gusts','downdraft','updraft'].includes(selection.mode));
  if(selection.mode==='gusts'){
    check(['calm','moderate','strong'].includes(selection.strength));axis(selection.direction);
  }else check(!selection.direction&&!selection.strength);
}
function change(s,e,scene){
  const {next,link,site}=event(s,e,id,scene);
  owner(s,link,e);action(next,e.actor);
  check(e.turn>link.created);
  if(e.kind==='change'){
    check(!link.halted);
    inspect(link,site,e.selection,s,scene);
    link.choice=structuredClone(e.selection);
  }else{
    check(!e.selection&&(e.kind==='halt'&&!link.halted||e.kind==='restart'&&link.halted));
    link.halted=e.kind==='halt';
  }
  return complete(s,next);
}
function project(s,scene,instance){
  const src=active(s,id,instance);
  if(!src||src.halted)return null;
  survey(s,scene,src);
  const {mode,strength,direction}=src.choice;
  const within=p=>inside(src,p);
  function path(points){
    check(Array.isArray(points)&&points.length>1&&points.every((p,i)=>has(scene.cells,p)&&
      (!i||distance(points[i-1],p)===5)));
  }
  return Object.freeze({
    mode,until:src.until,
    rangedWeapon(points){
      path(points);
      const through=points.slice(1,-1).some(within);
      if(mode==='downdraft')return through||within(points.at(-1));
      return mode==='gusts'&&strength!=='calm'&&(through||within(points[0])!==within(points.at(-1)));
    },
    extraCost(actor,to){
      const from=unit(s,scene,actor).position;
      path([from,to]);
      if(mode!=='gusts'||strength!=='strong'||!within(to)||Conditions.active(s,actor,'freedom-of-movement'))return 0;
      check((from.z??0)===(to.z??0)&&Math.abs(to.q-from.q)+Math.abs(to.r-from.r)===1);
      return (to.q-from.q)*direction.q+(to.r-from.r)*direction.r<0?5:0;
    },
    verticalBonus(actor){
      return mode==='updraft'&&within(unit(s,scene,actor).position)?10:0;
    },
    fallDamage(at,damage){
      check(has(scene.cells,at)&&n(damage)&&damage>=0);
      return mode==='updraft'&&within(at)?Math.floor(damage/2):damage;
    }
  });
}
function flight(s,e,scene,draw){
  const {next,link,die,events}=event(s,e,id,scene,draw);
  const u=unit(s,scene,e.actor);
  check(!link.halted&&link.choice.mode==='downdraft'&&u.flying===true&&n(u.saves?.str));
  entry(s,e,link,u);
  const outcome=save(next,e.actor,'str',link.dc,die,scene,false);
  const down=!outcome.save.passes&&prone(next,e.actor,link);
  events.push({id:e.actor,...outcome,prone:down,reviewFall:down});
  return complete(s,next);
}
module.exports=Object.freeze({...rule({id,level,source:'xge',page:152,range:300,side:100,
  duration:['timed','hour',1],seconds:3600,inspect}),change,project,flight});
