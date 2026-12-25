'use strict';
// Convert the licensed map and components to the same cell/anchor/offer
// declarations as the other packs. No state reducer or renderer here.
const {check}=require('../rules-expansion/record.cjs');
const source=require('./mine-data.json');
function compile(tag){
 const {pack,entries}=source,prefix=pack.id+'-',revision=tag(source);
 const areas=[],environment={},links=[],events=[];
 const edges=new Map(),directions=[[0,1],[0,-1],[1,0],[-1,0]];
 for(const [sourceId,a] of Object.entries(pack.areas)){
  const id=prefix+sourceId,anchors={},cells=[],openings=[],objects=[];
  const taken=new Set(a.props.map(p=>String(p.at)));
  for(const [y,line] of a.grid.entries())for(const [x,ch] of [...line].entries())
   if(ch==='.'&&!taken.has(String([x,y])))cells.push([x,y]);
  const allowed=new Set(cells.map(String));
  for(const p of a.props){
   const [x,y]=p.at,delta=directions.find(([dx,dy])=>allowed.has(String([x-dx,y-dy])));
   check(delta);
   const at=[x-delta[0],y-delta[1]],base={at,object:p.at,prop:p.id};
   if(p.to){
    const key=id+'-'+p.id;
    anchors[key]={...base,kind:'link'};openings.push([...at,...delta]);
    const link={id:key,from:id,to:prefix+p.to,at,name:p.name,requires:[],cost:0,gate:p.gate??null};
    edges.set(id+'/'+link.to,link);links.push(link);
   }else objects.push({...p,x,y,w:1,h:1,solid:true});
   for(const [op,name] of entries[sourceId][p.base]??[]){
    const key=id+'-'+p.id+'-'+op;
    const point=source.approach[op]??source.approach[p.id]??at;
    check(allowed.has(String(point)));
    anchors[key]={...base,at:point,kind:'event'};
    const peers=a.props.filter(q=>q.base===p.base);
    const label=peers.length===1?name:name+' · '+p.name+' '+(peers.indexOf(p)+1);
    events.push({id:key,area:id,at:point,prop:p.id,op,name:label,requires:[],cost:6});
   }
  }
  areas.push({...a,id,sourceId});
  environment[id]={art:'mine-2014',outdoor:false,walls:[],openings,objects,cells,anchors,stairs:[],layer:areas.length,rotation:0,pin:tag(a)};
 }
 for(const row of links)row.arrival=edges.get(row.to+'/'+row.from).at;
 return {areas,environment,links,events,source,revision,start:prefix+pack.start};
}
module.exports={compile};
