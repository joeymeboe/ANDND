'use strict';
// Scenic dimensions below are in five-foot squares. All joinery is decorative.
const crown=1.53,base=-.21;
function boards({box,poly},{x0,x1,y0,y1}){
  box((x0+x1)/2,(y0+y1)/2,base,x1-x0,y1-y0,-base-.012,'shadow','plinth');
  function strip(l,r,t,b,z,m){
    if(r>l&&b>t)poly([[l,t,z],[r,t,z],[r,b,z],[l,b,z]],m,'board');
  }
  for(let i=Math.floor(y0*6);i<y1*6;i++){
    const top=Math.max(y0,i/6),bottom=Math.min(y1,(i+1)/6);
    const start=(i%4)*.47;
    for(let j=Math.floor((x0-start)/1.83);start+j*1.83<x1;j++){
      const seam=start+j*1.83,l=Math.max(x0,seam),r=Math.min(x1,seam+1.83);
      strip(l,r,top,bottom,0,(i+2*j)%3?'floor':'plank');
    }
  }
}

// Lower a return if a tall wall would cover another branch of a concave floor.
// Test the horizontal sweep between the wall foot and the projected crown.
function fullHeight(w,bands,camera){
  const {sin,cos,pitch}=camera;
  if(w.partition||w.nx*sin+w.ny*cos<=0)return false;
  const distance=crown/Math.tan(pitch);
  const axes=[[1,0],[0,1],[cos,-sin]];
  for(const b of bands){
    const overlap=axes.every(([dx,dy])=>{
      const a=w.x*dx+w.y*dy,end=w.u*dx+w.v*dy,d=-distance*(sin*dx+cos*dy);
      const lo=Math.min(a,end)+Math.min(0,d),hi=Math.max(a,end)+Math.max(0,d);
      const left=Math.min(dx*b.x0,dx*b.x1)+Math.min(dy*b.y0,dy*b.y1);
      const right=Math.max(dx*b.x0,dx*b.x1)+Math.max(dy*b.y0,dy*b.y1);
      return Math.min(hi,right)-Math.max(lo,left)>1e-6;
    });
    if(overlap)return false;
  }
  return true;
}

function joinery({box,poly},wall,tall){
  const {x,y,dx,dy,nx,ny,len,cut}=wall;
  function point(t,n,z){return [x+t*dx+n*nx,y+t*dy+n*ny,z]}
  function block(l,r,back,front,z,h,material,kind='trim'){
    if(r-l<.00001)return;
    const [u,v]=point((l+r)/2,(back+front)/2,z),a=r-l,b=front-back;
    box(u,v,z,dx?a:b,dx?b:a,h,material,kind);
  }
  function diamond(t,z,w,h,offset,material){
    poly([point(t-w,offset,z),point(t,offset,z+h),point(t+w,offset,z),
      point(t,offset,z-h)],material,'marquetry');
  }
  function panel(l,r){
    const span=r-l;
    if(span<.00001)return;
    block(l,r,-.13,.004,base,.22,'lead','foot');
    block(l,r,-.143,.005,-.117,.038,'walnut');
    block(l,r,-.144,.006,-.067,.012,'inlay');
    block(l,r,-.135,.012,0,tall?1.47:.103,'oak','wall');
    // Floor border and the cut face of the near wall.
    block(l,r,.006,.075,0,.012,'oak');
    block(l,r,.079,.101,0,.013,'inlay');
    block(l,r,.105,.144,0,.01,'oak');
    if(span>.35)block(l+span/2-.027,l+span/2+.027,.05,.131,.014,.006,'inlay');
    if(!tall){
      block(l,r,-.151,.024,.103,.027,'walnut','sill');
      block(l,r,-.114,-.097,.13,.007,'inlay');
      const w=Math.min(.063,span/3);
      block(l,l+w,-.16,.034,.13,.038,'wood','sill');
      return;
    }
    // Stepped crown, picture rail and wainscot.
    for(const [z,h,m,n] of [[.004,.09,'walnut',.036],[.095,.023,'wood',.05],
        [.49,.04,'walnut',.038],[.536,.012,'inlay',.043],[1.342,.022,'inlay',.035],
        [1.374,.05,'walnut',.044],[1.428,.022,'wood',.054]]){
      block(l,r,-.01,n,z,h,m);
    }
    block(l-.065,r+.065,-.165,.068,1.45,crown-1.45,'shadow','crown');
    block(l,r,.068,.073,1.466,.014,'inlay');
    const sections=Math.ceil(span/1.03);
    for(let j=0;j<sections;j++){
      const a=l+j*span/sections,b=l+(j+1)*span/sections,c=(a+b)/2;
      if(b-a>.22){
        for(const [z,h] of [[.14,.31],[.593,.705]]){
          block(a+.063,b-.063,.012,.024,z,h,'shadow','inset');
          block(a+.076,b-.076,.024,.031,z+.014,h-.028,'wood','inset');
          block(a+.091,b-.091,.031,.036,z+.029,h-.058,'walnut','inset');
        }
        if(b-a>.44){
          diamond(c,.95,.117,.181,.037,'oak');
          diamond(c,.95,.08,.142,.038,'wood');
          diamond(c,.95,.064,.124,.039,'walnut');
          diamond(c,.95,.02,.038,.04,'inlay');
        }
      }
      for(const p of [a,b]){
        block(p-.031,p+.031,-.02,.062,0,1.45,'oak','stile');
        block(p-.012,p+.012,.062,.069,.112,1.235,'wood','stile');
        for(const z of [.092,.504,1.343])block(p-.04,p+.04,.05,.078,z,.032,'inlay');
      }
    }
  }
  if(!cut){panel(0,len);return}
  const [a,b]=cut;
  panel(0,a);panel(b,len);
  block(a,b,-.169,.32,base,.228,'slate','threshold');
  block(a,b,-.151,.293,.018,.012,'velvet','threshold');
  for(const n of [-.149,-.057,.222])block(a,b,n,n+.044,.03,.009,'threshold','threshold');
  for(const t of [a,b-.018])block(t,t+.018,-.159,.295,.04,.008,'inlay','threshold');
  for(const [l,r] of [[a-.083,a],[b,b+.083]]){
    block(l,r,-.167,.084,0,tall?1.175:.197,'oak','jamb');
    block(l+.019,r-.019,.084,.096,.036,tall?1.07:.114,'wood','jamb');
    for(const z of tall?[.053,1.076]:[.158])block(l-.006,r+.006,-.18,.108,z,.044,'inlay','jamb');
  }
  if(tall){
    // A deep reveal stops at this room. No neighboring scenery or implied route.
    block(a,b,-.147,-.143,.018,1.126,'lead','reveal');
    block(a,b,-.136,-.132,1.028,.116,'shadow','reveal');
    block(a-.09,b+.09,-.15,.09,1.137,.131,'walnut','lintel');
    block(a-.103,b+.103,-.163,.109,1.237,.038,'wood','lintel');
    block(a,b,-.133,.012,1.274,.195,'oak','lintel');
    block(a,b,-.165,.068,1.45,crown-1.45,'shadow','crown');
    diamond((a+b)/2,1.184,.053,.086,.113,'inlay');
  }
}
// A continuous wall should not turn into a series of disconnected towers
// when only a portion of it would block the view down another aisle.
function elevations(slice,camera){
  const key=(x,y,w)=>[x,y,w.dx,w.dy].join(',');
  const perimeter=slice.walls.filter(w=>!w.partition);
  const starts=new Map(perimeter.map(w=>[key(w.x,w.y,w),w]));
  const ends=new Set(perimeter.map(w=>key(w.u,w.v,w)));
  const high=new Set();
  for(const first of perimeter){
    if(ends.has(key(first.x,first.y,first)))continue;
    const chain=[];
    for(let w=first;w;w=starts.get(key(w.u,w.v,w)))chain.push(w);
    if(chain.every(w=>fullHeight(w,slice.bands,camera)))for(const w of chain)high.add(w);
  }
  return high;
}

function build(art,slice,camera){
  const model={faces:[]},parts=art.shapes(model),standing=[];
  const {paving,masonry}=slice.earth?require('./earth.cjs'):
    slice.stone?require('./masonry.cjs'):{paving:boards,masonry:joinery};
  for(const band of slice.bands)paving(parts,band);
  const high=elevations(slice,camera);
  for(const w of slice.walls){
    const tall=high.has(w);
    if(tall)standing.push(w);
    masonry(parts,w,tall);
  }
  return {faces:model.faces.concat(slice.faces),standing};
}
module.exports={build,crown,base};
