'use strict';
// Surface detail uses only local survey coordinates. The same pebbles and
// silty streaks stay in place when the camera turns, even across floor bands.
const {masonry:opening}=require('./masonry.cjs');
function random(x,y){
  let n=Math.imul(x,374761393)^Math.imul(y,668265263);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y);
  const dx=x-i,dy=y-j;
  const a=random(i,j)*(1-dx)+random(i+1,j)*dx;
  const b=random(i,j+1)*(1-dx)+random(i+1,j+1)*dx;
  return a*(1-dy)+b*dy-.5;
}
function soil(x,y,z,floor){
  if(!floor)return noise((x-y)*37,z*44)*2.4;
  const u=x+.38*y,v=y-.28*x;
  return noise(u*2,v*3)*5+noise(u*9,v*13)*3+noise(u*40,v*42)*4.5;
}

function paving({box,poly},{x0,x1,y0,y1}){
  box((x0+x1)/2,(y0+y1)/2,-.21,x1-x0,y1-y0,.204,'walnut','plinth');
  poly([[x0,y0,0],[x1,y0,0],[x1,y1,0],[x0,y1,0]],'floor','earth');
  // Small chips sit flush with the packed surface. Skip the entire chip
  // at a cut edge so a facet can never project over a gap in the floor.
  for(let i=Math.floor(x0*3);i<x1*3;i++)for(let j=Math.floor(y0*3);j<y1*3;j++){
    const k=random(i,j);
    if(k<.52)continue;
    const x=(i+random(i+4,j-7))/3,y=(j+random(i-1,j+11))/3;
    const w=.018+.04*random(j+5,i),h=w*.6;
    if(x-w<x0||x+w>x1||y-h<y0||y+h>y1)continue;
    const a=[x-w,y,.001],b=[x+w*.5,y-h,.001],c=[x+w,y+.4*h,.001],d=[x,y+h,.001];
    poly([a,b,c],k>.91?'plank':'walnut','chip');
    poly([a,c,d],k>.91?'slab':'oak','chip');
  }
}

// Hewn faces slope in and out along broken strata. Stop exactly at the
// measured opening. The masonry routine still owns the sill, jambs and arch.
function bank({point,course,poly,tall,l,r}){
  const n=Math.ceil((r-l)/.28),top=tall?1.53:.155;
  const origin=point(l,0,0),seed=Math.round(137*origin[0]+317*origin[1]);
  const levels=tall?[-.21,.02,.29,.48,.83,1.12,1.31,top]:[-.21,.016,top];
  course(l,r,-.144,-.05,-.21,top+.17,'shadow','bank');
  let last;
  for(let i=0;i<=n;i++){
    const edge=i===0||i===n;
    const ridge=levels.map((z,j)=>{
      const t=l+(r-l)*(i+(edge?0:.52*(random(i+seed,j)-.5)))/n;
      const lip=j===levels.length-1;
      const height=lip?top-.036*random(i,seed):j&&tall?z+.128*(random(seed-i,j)-.5):z;
      const face=.012+.057*random(seed+i,j+9);
      return {p:point(t,face,height),back:point(t,-.15,height)};
    });
    if(edge)for(let j=1;j<ridge.length;j++){
      const a=ridge[j-1],b=ridge[j];
      const side=[a.p,b.p,b.back,a.back];
      poly(i?side:side.reverse(),'iron','bank');
    }
    if(last){
      for(let j=1;j<ridge.length;j++){
        const a=last[j-1].p,b=last[j].p,c=ridge[j].p,d=ridge[j-1].p;
        const hue=random(seed+i,j+22);
        const rock=j===1?'walnut':j===4?'iron':hue<.24?'iron':hue<.65?'slab':'stone';
        poly([a,b,c],rock,'bank');
        poly([a,c,d],hue>.86?'slab':rock,'bank');
      }
      const a=last.at(-1),b=ridge.at(-1);
      poly([a.p,a.back,b.back,b.p],random(i,seed)>.35?'slab':'stone','ridge');
    }
    last=ridge;
  }
}
function masonry(parts,wall,tall){opening(parts,wall,tall,bank)}
module.exports={paving,masonry,soil};
