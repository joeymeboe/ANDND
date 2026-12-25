'use strict';
// Only reviewed wall fragments and floor bands reach this module. Stone is
// a finish, never evidence for a new aperture, emitter, destination or prop.
function paving({box,poly},{x0,x1,y0,y1}){
  box((x0+x1)/2,(y0+y1)/2,-.21,x1-x0,y1-y0,.195,'lead','plinth');
  // Broken bond flagstones. Clip each course to the approved floor interval,
  // including at inside corners. Keep the upper surface at floor zero.
  for(let row=Math.floor(y0*2);row<2*y1;row++){
    const start=(row%2)*.37;
    for(let j=Math.floor((x0-start)/.74);start+j*.74<x1;j++){
      const seam=start+j*.74;
      const x=Math.max(x0,seam+.008),u=Math.min(x1,seam+.732);
      const y=Math.max(y0,row*.5+.009),v=Math.min(y1,row*.5+.491);
      if(u-x<.01||v-y<.01)continue;
      const k=Math.abs(j*13+row*7),bevel=Math.min(.013,(u-x)/10,(v-y)/10);
      const corner=Math.min(bevel*(k%3+1),(u-x)/5,(v-y)/5);
      const rim=[[x,y+corner],[x+corner,y],[u-bevel,y],[u,y+bevel],
        [u,v-bevel],[u-bevel,v],[x+bevel,v],[x,v-bevel]];
      const top=rim.map(([a,b])=>[a+((x+u)*.5-a)*.04,b+((y+v)*.5-b)*.045,0]);
      poly(top,k%4===1?'stone':'slab','flagstone');
      for(let i=0;i<8;i++){
        const n=(i+1)%8;
        poly([[...rim[i],-.012],[...rim[n],-.012],top[n],top[i]],i<4?'stone':'iron','chamfer');
      }
    }
  }
}

function masonry({box,poly},wall,tall,bank){
  const {x,y,len,dx,dy,nx,ny,cut}=wall;
  const point=(t,n,z)=>[x+dx*t+nx*n,y+dy*t+ny*n,z];
  function course(l,r,back,face,z,h,material,kind='ashlar'){
    if(r-l<.001)return;
    const [u,v]=point((l+r)/2,(face+back)/2,z);
    box(u,v,z,dx?r-l:face-back,dx?face-back:r-l,h,material,kind);
  }
  function run(l,r){
    if(r-l<.001)return;
    if(bank)return bank({point,course,poly,tall,l,r});
    course(l,r,-.135,.007,-.21,tall?1.65:.32,'lead','mortar');
    course(l,r,-.144,.026,-.153,.073,'slate','foundation');
    course(l,r,-.152,.077,-.024,.098,'iron','foot');
    if(tall){
      for(let row=0;row<6;row++){
        const off=row%2?-.25:0;
        for(let i=0;off+i*.5<r;i++){
          const a=Math.max(l,off+i*.5),b=Math.min(r,off+(i+1)*.5);
          const k=Math.abs(Math.round((x+2*y)*5)+3*i+7*row);
          const face=.032+.006*(k%3),z=.085+row*.224;
          course(a+.007,b-.007,-.13,face,z,.207,k%5===0?'slab':k%5===1?'iron':'stone');
          course(a+.017,b-.017,face,face+.003,z+.19,.012,'slab');
        }
      }
      course(l,r,-.141,.061,1.425,.049,'iron','cornice');
    }
    const z=tall?1.474:.081;
    const count=Math.max(1,Math.round((r-l)*2));
    for(let j=0;j<count;j++){
      const a=l+(r-l)*j/count,b=l+(r-l)*(j+1)/count;
      course(a+.006,b-.006,-.157,.076,z,.056,'slate','coping');
      course(a+.014,b-.014,-.147,.065,z+.056,.018,'stone','coping');
    }
  }
  if(!cut){run(0,len);return}
  const [a,b]=cut;
  // Recess the masonry under each jamb, keeping their inner planes distinct.
  const recess=tall ? .015 : 0;
  run(0,a-recess);run(b+recess,len);
  course(a,b,-.16,.31,-.21,.232,'slate','threshold');
  course(a,b,-.15,.287,.022,.015,'velvet','threshold');
  for(const n of [-.117,.176])course(a,b,n,n+.05,.037,.012,'threshold','threshold');
  const radius=Math.min(.4,(b-a)/2),spring=1.18-radius,mid=(a+b)/2;
  for(const [l,r] of [[a-.091,a],[b,b+.091]]){
    const count=tall?4:1,h=tall?spring/count:.16;
    for(let i=0;i<count;i++)course(l,r,-.16,.087,i*h,h-.009,i%2?'stone':'slab','jamb');
    course(l-.015,r+.015,-.166,.105,h*count-.015,.045,'slab','impost');
  }
  if(!tall)return;
  // The reveal is opaque to the next room. A shallow elliptical arch fits
  // the supplied span, including a narrow cut at the end of a segment.
  // A single backing plane avoids coplanar triangles on the jamb sides.
  poly([point(a,-.148,0),point(b,-.148,0),point(b,-.148,1.46),point(a,-.148,1.46)],'lead','reveal');
  const at=(angle,d,n)=>point(mid+Math.cos(angle)*((b-a)/2+d),n,spring+Math.sin(angle)*(radius+d));
  for(let i=0;i<9;i++){
    const alpha=i*Math.PI/9,beta=(i+1)*Math.PI/9;
    const start=alpha+.012,end=beta-.012,key=i===4,r=key ? .143 : .095;
    const upper=(t)=>{const [u,v]=at(t,.089,.028);return [u,v,1.45]};
    poly([at(alpha,.089,.028),at(beta,.089,.028),upper(beta),upper(alpha)],'stone','spandrel');
    const front=key ? .117 : .09;
    poly([at(start,0,front),at(end,0,front),at(end,r,front),at(start,r,front)],
      key?'plaster':i%2?'stone':'slab','arch');
    poly([at(start,0,-.14),at(end,0,-.14),at(end,0,front),at(start,0,front)],'iron','arch');
  }
  course(a,b,-.15,.068,1.444,.086,'slate','coping');
}
module.exports={paving,masonry};
