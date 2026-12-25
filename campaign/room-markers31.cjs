// Optional, explicitly disclosed decorations for a local review projection.
// A displayed marker can be locked. A hidden marker has no geometry or hit.
'use strict';
const a=require('node:assert/strict'),{same}=require('./room-survey.cjs');
const {shapes}=require('./room-art31.cjs');
function mark(mesh,sockets,rows){
 const visible={faces:mesh.faces.slice(),targets:mesh.targets.slice(),markers:[],hits:[]};
 const covered=new Set(),ids=new Set(),{tube}=shapes(visible);
 for(const {token,at,revealed,enabled} of rows){
   a(typeof token==='string'&&token&&!ids.has(token));ids.add(token);
   a(typeof revealed==='boolean'&&typeof enabled==='boolean');
   if(!revealed)continue;
   a(sockets.some(p=>same(p,at))&&!covered.has(at.join(',')),'Unavailable marker');
   covered.add(at.join(','));
   const [,x,y]=at;
   tube(x+.5,y+.5,.01,.13,.055,'shadow','marker');
   tube(x+.5,y+.5,.065,.115,.17,enabled?'inlay':'stone','marker',.065);
   const point={token,center:[x+.5,y+.5,.235],enabled};
   visible.markers.push(point);if(enabled)visible.hits.push(point);
 }
 return visible;
}
module.exports={mark};
