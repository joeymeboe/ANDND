'use strict';
// Translate checked public content into the session's existing survey and
// offer vocabulary. No player, clock, command interpreter or save lives here.
const {check}=require('../rules-expansion/record.cjs');
const E=require('../dm-house-events43.cjs');
const {compile}=require('../consequences/core.cjs');
const declarations=require('./declarations.json');
const same=(a,b)=>String(a)===String(b);
const catalogs=new Map();
function catalog(){
  const current=require('../dm-house-crossings43.cjs').version()>=6;
  if(catalogs.has(current))return catalogs.get(current);
  let cached;
  const data=require('./data.cjs').load();
  if(data===null)return null;
  const {pack,environment,revision}=data;
  const land=current&&require('./extension.cjs').attach(data);
  check(environment.revision===pack.revision&&declarations.version===1);
  const rooms={},locations={},places={},floors={},profiles={},encounters={},nodes={},effects=compile(pack.rules);
  const identity=E.tag([revision,declarations]);
  const adventure=require('./mine.cjs').compile(E.tag);
  pack.areas.push(...adventure.areas);
  pack.links.push(...adventure.links);
  Object.assign(environment.areas,adventure.environment);
  const conditions=new Map(pack.gameplay.actions.map(v=>[v.id,v]));
  const token=id=>E.tag([identity,id]);
  const rows=[...pack.events,...pack.npcs,...pack.encounters,pack.objective,...adventure.events];
  const records=new Map(rows.map(v=>[v.id,v]));
  for(const [i,a] of pack.areas.entries()){
    const env=environment.areas[a.id],layer=100+i,w=a.grid[0].length,h=a.grid.length;
    const floor=token(a.id),frame=(a.sourceId?adventure.source.pack.id:pack.id)+'.'+a.id;
    const at=([x,y])=>[layer,y,w-1-x];
    const index=new Map(env.cells.map(q=>[String(q),at(q)]));
    const walls=new Set(env.walls.map(String));
    const cells=env.cells.map(([x,y])=>({
      at:index.get(String([x,y])),solid:false,
      neighbors:[[0,-1],[1,0],[0,1],[-1,0]].flatMap(([dx,dy])=>{
        const q=index.get(String([x+dx,y+dy]));
        return !q||walls.has(String([x,y,dx,dy]))||walls.has(String([x+dx,y+dy,-dx,-dy]))?[]:[q];
      })
    }));
    const byAt=new Map(cells.map(c=>[String(c.at),c]));
    const width=env.land?.tiles?w-env.land.bounds[0]:w;
    floors[floor]={frame,layer,additional:true,anchor:[w-1,0,layer],fit:{extent:[h,width],feet:5},
      ...(width!==w?{originalWidth:w}:{})};
    places[a.id]={source:a.id,floor,frame,cluster:floor,status:'measured',cells,barriers:[],hold:null};
    locations[a.id]={place:a.id,floor,frame,traversable:true};
    rooms[a.id]={name:a.name,line:a.text,rules:[],level:frame};
    const xy=q=>[w-1-q[2],q[1]];
    const sight=require('./extension.cjs').sight(env.land,xy);
    nodes[a.id]={at,byAt,xy,sight,env,actions:Object.keys(env.anchors).filter(id=>records.has(id))};
  }
  for(const row of pack.encounters){
    const v=declarations.profiles[row.foe.name],id='enc-'+row.id;
    check(v&&['ac','hp','attack','damage'].every(k=>row.foe[k]===v[k]));
    const dice=/^(\d+)d(\d+)([+-]\d+)?$/.exec(v.damage);
    check(dice);
    const mods=Object.fromEntries(Object.entries(v.scores).map(([k,n])=>[k,Math.floor((n-10)/2)]));
    profiles[id]={label:row.foe.name,count:1,ac:v.ac,hp:v.hp,speed:v.speed,attack:v.attack,
      damage:[+dice[1],+dice[2],+(dice[3]||0)],type:'physical',damageType:v.damageType,
      multi:1,dex:mods.dex,wisSave:mods.wis,strSave:mods.str,immune:[],resist:[],special:'',
      size:v.size,canStand:true,proneImmune:false,blindImmune:false,seesThrough:false,vision:'normal',
      visionFeet:0,scores:v.scores,passive:v.passive,reach:v.reach};
    encounters[id]={place:row.area,at:nodes[row.area].at(row.at),action:row.id};
  }
  for(const roster of adventure.source.encounters){
    const place=adventure.source.pack.id+'-'+roster.id,id='enc-'+place+'-'+roster.count;
    const members=roster.list.map(v=>{
      const [attack,n,d,b,damageType]=adventure.source.attacks[v.cls];
      const scores=Object.fromEntries(['str','dex','con','int','wis','cha'].map(k=>[k,v[k]]));
      const mod=k=>Math.floor((scores[k]-10)/2);
      return {label:v.name,count:1,ac:v.ac,hp:v.hp,speed:v.speed,attack,damage:[n,d,b],type:'physical',damageType,
       multi:v.multi??1,dex:mod('dex'),wisSave:mod('wis'),strSave:mod('str'),immune:[],resist:[],special:'',
       size:v.flying||v.rifle||v.blunderbuss?'small':'medium',canStand:!v.flying,proneImmune:!!v.flying,
       blindImmune:!!v.flying,seesThrough:false,vision:v.flying?'blindsight':'normal',visionFeet:v.flying?30:0,scores,passive:10+mod('wis'),reach:5,...(v.cls==='mage'?{jewels:adventure.source.jewels}:{})};
    });
    profiles[id]={...members[0],count:members.length};
    const origins=roster.list.map(v=>nodes[place].at(v.at));
    encounters[id]={place,at:origins[0],origins,members,roster:roster.list,action:place};
  }
  const initial={revision:identity,done:[],used:[],state:effects.create()};
  function visible(s,row){
    const b=s.journey??initial,rule=conditions.get(row.id);
    if(s.campaign){
      check(b.revision===adventure.revision);
      if(row.from)return !row.gate||!!b.flags[row.gate];
      return !!require('./components.cjs').describe(s,cached,row);
    }
    check(b.revision===identity);
    if(row.requires.some(id=>!b.done.includes(id))||row.when&&!effects.test(b.state,row.when))return false;
    if(row.from)return true;
    if(rule?.actor&&rule.actor!=='active'&&s.actor!==rule.actor)return false;
    if(rule?.visible&&!effects.test(b.state,rule.visible))return false;
    return rule?.repeat==='repeat'||!b.used.includes(row.id);
  }
  cached={data,land,adventure,identity,initial,effects,conditions,visible,records,token,nodes,locations,rooms,places,floors,profiles,encounters};
  catalogs.set(current,cached);
  return cached;
}
function extend(base,atlas,prior=false){
  const src=prior?null:catalog();
  if(!src)return {x:{...base,original:base,content:{missing:true,nodes:{},joins:{},links:{},profiles:{},encounters:{}}},geo:atlas};
  const {pack}=src.data,{token,nodes}=src;
  const i=base.inventory,r=base.rules;
  const geo={...atlas,floors:{...atlas.floors,...src.floors},places:{...atlas.places,...src.places},endpoints:{...atlas.endpoints}};
  const inventory={...i,places:{...i.places,...src.locations},routes:{...i.routes},endpoints:{...i.endpoints}};
  const rules={...r,rooms:{...r.rooms,...src.rooms},gates:{...r.gates}};
  const links={},joins={};
  function add(key,edge,label,anchor,row){
    const {origin,destination,route,reverse,mode,source}=edge;
    check(!geo.endpoints[key]&&edge.at&&edge.landing);
    geo.endpoints[key]={...edge,status:'named',permissions:[]};
    inventory.endpoints[key]={origin,destination,route,reverse};
    inventory.routes[route]={mode};rules.gates[route]={mode:'free',source,...(row?.gate?{requires:row.gate}:{})};
    links[key]={label,anchor,row};
  }
  for(const row of pack.links){
    const opposite=pack.links.find(q=>q.from===row.to&&q.to===row.from&&same(q.arrival,row.at)&&same(q.at,row.arrival));
    const at=nodes[row.from].at(row.at),landing=nodes[row.to].at(row.arrival);
    const alternatives=nodes[row.to].byAt.get(String(landing)).neighbors;
    check(nodes[row.from].byAt.has(String(at))&&alternatives.length);
    const route=token([row.id,opposite?.id??row.id].sort());
    add(token(row.id),{origin:row.from,destination:row.to,route,reverse:opposite?token(opposite.id):null,
      mode:'passage',source:route,at,landing,alternatives},row.name,row.id,row);
  }
  for(const join of declarations.joins){
    const action=src.records.get(join.anchor),node=nodes[action.area];
    const [out,edge]=Object.entries(atlas.endpoints).find(([,e])=>e.route===join.route&&e.destination===i.entry);
    const entry=atlas.endpoints[edge.reverse],at=node.at(action.at),next=node.at(join.approach);
    const seats=node.byAt.get(String(at)).neighbors;
    check(seats.some(p=>same(p,next))&&same(edge.at,entry.landing));
    const key=token(['return',join.anchor]);
    joins[out]={place:action.area,at,seats:[next,...seats.filter(q=>!same(q,next))],key};
    add(key,{origin:action.area,destination:entry.destination,route:key,reverse:null,mode:'passage',
      source:key,at,landing:entry.landing,alternatives:entry.alternatives},join.returnLabel,join.anchor,null);
  }
  return {x:{...base,original:base,inventory,rules,content:{...src,links,joins}},geo};
}
module.exports={catalog,extend};
