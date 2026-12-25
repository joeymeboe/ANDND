'use strict';
const {make,top}=require('../models/parts.cjs');
const sides=[-1,1];
function coffin(small){
  const kind=small?'coffin-small':'coffin';
  return make(kind,kind,'floor',({join,box,rod,reduced})=>{
    const contour=[[1,-3],[.68,-5.74],[-.68,-5.74],[-1,-3],[-.55,5.74],[.55,5.74]];
    const ring=(z,k)=>contour.map(([x,y])=>[x*(small?1.81:2.73)*k,y*(small?.58:1)*k,z]);
    join(ring(0,.89),ring(2.32,.94),'oak-shadow');
    join(ring(2.3,1),ring(2.57,1),'brass');
    join(ring(2.56,1),ring(2.97,.86),'oak-mid');
    box(0,-.88,2.97,1.07,1.42,.08,'bronze');
    if(!reduced)for(let i=0;i<6;i++)rod(ring(2.94,.87)[i],ring(2.94,.87)[(i+1)%6],.049,'bone');
  });
}
function relief(kind,draw){return make(kind,kind,'wall',draw);}
function collection(){
  return [coffin(false),coffin(true),
    make('stone-altar','altar','floor',({box,lathe})=>{
      box(0,0,0,9,4,.51,'slate');
      for(const x of [-3,0,3]){
        lathe(x,0,.51,1.32,.61,'basalt',1.12);
        lathe(x,0,1.1,1.1,3.28,'stone');
        lathe(x,0,4.35,1.05,.64,'slate',1.43);
      }
      box(0,0,4.96,8.69,3.79,.37,'basalt');
      box(0,0,5.32,9,4,.68,'stone-light');
    },top(6,8,3)),
    make('stone-column','pillar','floor',({lathe,box})=>{
      for(const z of [0,16])box(0,0,z,4,4,2,'basalt');
      lathe(0,0,1.91,1.73,14.19,'stone',1.39,12);
      for(const z of [2,15.17])lathe(0,0,z,1.94,.83,'slate',1.98,12);
    }),
    make('wooden-wheel','wheel','floor',({rod,reduced})=>{
      const pt=t=>[3.6*Math.sin(t),0,4+3.6*Math.cos(t)];
      const n=reduced?12:24;
      for(let i=0;i<n;i++)rod(pt(i*Math.PI*2/n),pt((i+1)*Math.PI*2/n),.24,'oak-mid');
      for(let j=0;j<8;j++)rod([0,0,4],pt(j*Math.PI/4),.16,'oak-light');
      rod([0,-.72,4],[0,.72,4],.58,'bronze');
    }),
    relief('chain',({rod,reduced})=>{
      for(let j=0;j<9;j++){
        const p=t=>[Math.cos(t)*(j%2?.18:.39),Math.cos(t)*(j%2?.39:.18),.61+j+.67*Math.sin(t)];
        const n=reduced?6:10;
        for(let i=0;i<n;i++)rod(p(i*Math.PI*2/n),p((i+1)*Math.PI*2/n),.11,'iron');
      }
    }),
    relief('shield',({patch,box,orb})=>{
      // Painted heraldry only.
      box(0,0,1.96,4.93,.3,4.98,'oak-dark');
      for(const [s,y,col] of [[1,.17,'brass'],[.89,.24,'dusk']])
        patch([[-2.75*s,y,6.93],[-2.36*s,y,2.58],[0,y,3.71-3.71*s],[2.36*s,y,2.58],[2.75*s,y,6.93]],col);
      orb(0,.3,4.14,1.27,.18,1.27,'brass');
      orb(.36,.46,4.51,1.13,.071,1.11,'dusk');
    }),
    make('guardian-display','guardian-display','floor',({box,rod,lathe,orb})=>{
      box(0,0,0,4.99,3.98,1,'basalt');
      for(const k of sides){
        rod([k*.87,0,1],[k*.83,0,5.3],.63,'slate',.79);
        orb(k*1.69,0,8.03,.93,1.16,.91,'stone');
        rod([k*1.74,0,8],[k*1.38,1,5.98],.58,'stone');
      }
      lathe(0,0,4.82,1.77,1.13,'iron',1.37);
      lathe(0,0,5.95,1.38,2.58,'slate',1.87);
      lathe(0,0,5.8,1.64,.29,'brass');
      orb(0,0,9.73,1.04,1.08,1.46,'stone');
      box(0,.97,9.62,1.54,.24,.32,'charcoal');
    }),
    make('straw-broom','broom','floor',({rod,lathe})=>{
      lathe(0,0,0,.91,2.43,'bone',.48);
      lathe(0,0,1.94,.61,.33,'wine');
      rod([0,0,2.38],[.36,.28,9.5],.159,'oak-light');
    })
  ];
}
module.exports={collection};

