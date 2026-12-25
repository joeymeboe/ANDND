'use strict';
const {shape,check,unpack}=require('../conversions/mesh.cjs');
const {palette}=require('./finish.cjs');
const tau=2*Math.PI;
const unit=v=>v.map(x=>x/Math.hypot(...v));
const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]);
const ring=(n,point)=>Array.from({length:n},(_,i)=>point(i*tau/n));
const top=(z,w,d,x=0,y=0)=>[{id:'top',center:[x,y,z],size:[w,d]}];

function make(id,kind,support,draw,surfaces=[],extra={}) {
  function generate(reduced) {
    const faces=[], colors={...palette};
    function patch(points,material){
      check(Object.hasOwn(colors,material),'Unknown finish '+material);
      for(let i=2;i<points.length;i++)
        faces.push({material,points:[points[0],points[i-1],points[i]]});
    }
    function join(a,b,m,caps=true){
      if(caps){patch(a.slice().reverse(),m);patch(b,m);}
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length;
        patch([a[i],a[j],b[j],b[i]],m);
      }
    }
    function box(x,y,z,w,d,h,m){
      check(w>0&&d>0&&h>0,'Nonpositive dimensions');
      const r=q=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[x+i*w/2,y+j*d/2,q]);
      join(r(z),r(z+h),m);
    }
    function lathe(x,y,z,r,h,m,r2=r,n=10){
      if(reduced) n=Math.max(6,Math.ceil(n/2));
      const disk=(s,q)=>ring(n,a=>[x+s*Math.cos(a),y+s*Math.sin(a),q]);
      join(disk(r,z),disk(r2,z+h),m);
    }
    function rod(a,b,r,m,r2=r,n=7){
      if(reduced) n=5;
      const axis=unit(b.map((x,i)=>x-a[i]));
      const u=unit(cross(axis,Math.abs(axis[2])>.93?[0,1,0]:[0,0,1]));
      const v=cross(axis,u);
      const disk=(p,s)=>ring(n,t=>p.map((x,i)=>x+s*(u[i]*Math.cos(t)+v[i]*Math.sin(t))));
      join(disk(a,r),disk(b,r2),m);
    }
    function orb(x,y,z,w,d,h,m,n=8){
      if(reduced) n=5;
      const row=t=>ring(n,a=>[x+w*Math.cos(a)*Math.cos(t),y+d*Math.sin(a)*Math.cos(t),z+h*Math.sin(t)]);
      let prior=row(-1.48);patch(prior.slice().reverse(),m);
      for(const t of (reduced?[-.5,.5,1.48]:[-.73,0,.73,1.48])){const next=row(t);join(prior,next,m,false);prior=next;}
      patch(prior,m);
    }
    function taper(x,y,z,h){
      lathe(x,y,z,.38,.18,'brass',.44);
      lathe(x,y,z+.15,.21,h-.15,'linen',.19);
      orb(x,y,z+h+.33,.18,.16,.43,'flame',6);
    }
    function insert(geometry,transform){
      Object.assign(colors,geometry.colors);
      for(const f of unpack({kind,geometry})) patch(f.points.map(transform),f.material);
    }
    draw({reduced,patch,join,box,lathe,rod,orb,taper,insert});
    return shape({id,kind,support,surfaces,source:{type:'original',design:'woodwork-1'},...extra},faces,colors);
  }
  const near=generate(false),far=generate(true);
  return {...near,far:far.geometry};
}
module.exports={make,top};

