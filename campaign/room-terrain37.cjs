// Desktop terrain authoring. A source window is an address, never an
// occupancy grant. Require an independently reviewed rectangular floor.
// The shared engine retains all collision, height, sight and cost decisions.
'use strict';
const {digest,check,fields}=require('./rules-expansion/record.cjs');
// Measurement records include native subpixel coordinates. Keep them out
// of the game's integer-only save serializer.
const tag=x=>digest(JSON.stringify(x,(_key,v)=>{
 if(typeof v==='number')check(Number.isFinite(v));
 return v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v;
}));
const pair=p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isSafeInteger(n)&&n>=0);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const key=(q,r)=>q+','+r;
const at=(q,r)=>({q,r});

// Inputs come from an editor-owned registry. The digest is a revision check,
// not an authority to add a terrain sheet or to hand anything to a player.
function bind(role,record,grid,expected){
 check(role==='editor'&&hash(expected)&&tag(record)===expected);
 fields(record,['source','floor','first','rows','heights','survey','register']);
 const {source,floor,first,rows,heights,survey,register}=structuredClone(record);
 check(hash(source)&&hash(survey)&&pair(first)&&grid.id===floor);
 check(!register.surveyed&&register.permissions.length===0&&register.seams.length===0);
 const w=grid.columns,h=grid.rows,version=grid.revision;
 check(Number.isSafeInteger(version)&&version>0);
 check([w,h].every(n=>Number.isSafeInteger(n)&&n>=3&&n<=512));
 check(Array.isArray(rows)&&rows.length===h&&rows.every(r=>typeof r==='string'&&r.length===w&&/^[.#lf~]+$/.test(r)));
 check(Array.isArray(heights)&&heights.length===h&&heights.every(r=>Array.isArray(r)&&r.length===w&&
   r.every(z=>Number.isInteger(z)&&z>=0&&z<=60&&z%5===0)));
 const index=new Map(),refs=new Set(),tiles=new Set();
 const {windows,sections,comparisons}=register;
 check(windows.length&&sections.length&&Array.isArray(comparisons));
 const level=sections[0].frame.level,units=sections[0].frame.feet,north=sections[0].frame.north;
 check(typeof level==='string'&&level&&[5,10].includes(units)&&['up','right','down','left'].includes(north));
 for(const [j,window] of windows.entries()){
   check(Number.isInteger(window.section)&&pair(window.first)&&pair(window.extent)&&window.extent.every(n=>n>=3&&n<=16));
   const {frame,cut}=sections[window.section],m=units/5;
   // Match room_seams36.review. The two inherited unsplit views carry a
   // historical limit of four, but every fit must still be within three.
   const inherited=frame.tolerance===4&&sections.length===1&&units===5&&Math.max(...frame.extent)<=16;
   check(frame.level===level&&frame.feet===units&&frame.north===north&&Number.isFinite(frame.residual)&&
     (frame.tolerance===3||inherited)&&frame.residual>=0&&frame.residual<=3);
   check(Array.isArray(cut)&&cut.length===4&&cut.every(n=>Number.isInteger(n)&&n>=0&&n<=512));
   for(let k=0;k<2;k++){
     check(frame.extent[k]===cut[k*2+1]-cut[k*2]);
     check(window.first[k]>=cut[k*2]*m&&window.first[k]+window.extent[k]<=cut[k*2+1]*m);
   }
   for(let y=0;y<window.extent[1];y++)for(let x=0;x<window.extent[0];x++){
     const id=key(window.first[0]+x,window.first[1]+y);
     check(!index.has(id));index.set(id,[j,x,y]);
   }
 }
 const coord=([tile,u,v])=>{
   const win=windows[tile];
   check(Number.isInteger(tile)&&win&&pair([u,v])&&u<win.extent[0]&&v<win.extent[1]);
   return [win.first[0]+u,win.first[1]+v];
 };
 for(const row of comparisons){
   check(Array.isArray(row)&&row.length===6&&row[0]!==row[3]);
   const [q,r]=coord(row.slice(0,3)),[x,y]=coord(row.slice(3));
   check((x===q+1&&y===r)||(x===q&&y===r+1));
   const id=row.join(',');
   check(!refs.has(id));refs.add(id);
 }
 // Reject a gap even if a row would otherwise allow the step. Surveyed
 // wall squares must be owned too. A crop never inherits adjacent cells.
 const lookup=(q,r)=>index.get(key(q+first[0],r+first[1]));
 const terrain={'.':'open','#':'wall','~':'rough',l:'low',f:'fence'};
 function verifiedCell(q,r){
   const cell=grid.cell(null,at(q,r)),code=rows[r][q],id=lookup(q,r);
   check(id&&cell?.q===q&&cell.r===r&&cell.terrain===terrain[code]&&grid.height(at(q,r))===heights[r][q]);
   check(cell.block==='#lf'.includes(code)&&cell.opaque===(code==='#')&&
     cell.cover===(code==='#'?Infinity:code==='l'?2:code==='f'?5:0));
   return id;
 }
 // A review can stay open across an editor change. The underlying adapter
 // owns mutable cells. An intervening wall or cost change invalidates even
 // a query whose two endpoints still match the retained survey.
 function current(){
   check(grid.id===floor&&grid.revision===version&&grid.columns===w&&grid.rows===h);
 }
 function verifySurface(){
   current();
   for(let r=0;r<h;r++)for(let q=0;q<w;q++)verifiedCell(q,r);
 }
 let sides=0;
 for(let r=0;r<h;r++)for(let q=0;q<w;q++){
   const id=verifiedCell(q,r);
   tiles.add(id[0]);
   for(const [x,y] of [[q+1,r],[q,r+1]]){
     if(x>=w||y>=h)continue;
     const next=lookup(x,y);check(next);
     if(next[0]===id[0])continue;
     check(refs.has([...id,...next].join(',')));sides++;
   }
 }
 const revision=tag([expected,grid.revision]);
 const checkAt=p=>{
   check(Number.isInteger(p.q)&&Number.isInteger(p.r)&&p.q>=0&&p.r>=0&&p.q<w&&p.r<h);
   return p;
 };
 function address(p){
   current();
   const {q,r}=checkAt(p),[window,u,v]=verifiedCell(q,r);
   return {revision,window,local:[u,v]};
 }
 function restore(ref){
   fields(ref,['revision','window','local']);
   check(ref.revision===revision&&pair(ref.local));
   const [x,y]=coord([ref.window,...ref.local]);
   const p=checkAt(at(x-first[0],y-first[1]));
   check(tag(address(p))===tag(ref));
   return p;
 }
 function inspect(from,to,units={}){
   const a=restore(from),b=restore(to);
   verifySurface();
   if(!grid.walkable(a))return {visible:false,cover:'full',clear:false,adjacent:false};
   const sight=grid.sight({units},a,b);
   return {visible:sight.visible,cover:Number.isFinite(sight.cover)?sight.cover:'full',clear:sight.clear,
     adjacent:grid.neighbors(a).some(t=>t.q===b.q&&t.r===b.r)};
 }
 // Preview only. Reusing the original board for every step preserves prone,
 // occupied and difficult terrain costs. No crossing event per window.
 function preview(board,actor,destination){
   const goal=restore(destination),unit=board.units[actor];
   verifySurface();
   check(unit?.id===actor&&!unit.dead&&unit.hp>0&&grid.walkable(checkAt(unit)));
   for(const u of Object.values(board.units))checkAt(u);
   const route=grid.route(board,actor,goal);
   if(!route)return null;
   let prev=unit,feet=0,changes=0;
   const steps=[{point:address(unit),feet:0}];
   for(const p of route.path){
     check(grid.neighbors(prev).some(t=>t.q===p.q&&t.r===p.r));
     const step=grid.stepCost(board,actor,p,prev);
     check(Number.isSafeInteger(step)&&step>0);
     const point=address(p);feet+=step;
     changes+=Number(point.window!==steps.at(-1).point.window);
     steps.push({point,feet});prev=p;
   }
   check(feet===route.cost&&prev.q===goal.q&&prev.r===goal.r);
   return {revision,actor,steps,feet,changes};
 }
 return Object.freeze({revision,windows:tiles.size,sides,address,restore,inspect,preview});
}
module.exports={bind,tag};
