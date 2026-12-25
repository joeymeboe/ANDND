'use strict';
// Only the fitted orthographic transform and visible surfaces are available here.
// Invert the same pixel-center projection that the depth rasterizer uses.
function shade({pixels,depth},view,camera,{lamps,contacts,stone,earth},standing){
  const soil=earth&&require('./earth.cjs').soil;
  const {width:w,height:h,scale}=view,[ox,oy]=view.project([0,0,0]);
  const {sin,cos,pitch}=camera,s=Math.sin(pitch),c=Math.cos(pitch);
  const out=Buffer.alloc((w/2)*(h/2)*4);
  const byte=x=>x<0?0:x>255?255:Math.round(x);
  const sq=x=>x*x;
  for(let row=0;row<h;row+=2)for(let col=0;col<w;col+=2){
    let red=0,green=0,blue=0;
    for(let j=0;j<2;j++)for(let i=0;i<2;i++){
      const px=col+i,py=row+j,k=py*w+px,d=depth[k];
      if(d===-Infinity){
        const sky=Math.max(0,1-3.55*(sq(px/w-.5)+sq(py/h-.39)));
        red+=6+14*sky;green+=19+27*sky;blue+=28+25*sky;
        continue;
      }
      const u=(px+.5-ox)/scale,v=(py+.5-oy)/scale,a=v*s+d*c;
      const x=u*cos+a*sin,y=-u*sin+a*cos,z=d*s-v*c;
      const floor=Math.abs(z)<.002;
      // Finish follows the board direction. Restrict variation to a few values
      // per channel so it survives indexed delivery without stochastic dither.
      const grain=earth?soil(x,y,z,floor):stone?Math.sin((x+z)*41+y*13)*Math.sin(y*39-z*11+x*8):floor?Math.sin(y*186+Math.sin(x*4.8+y*17)*1.7):Math.sin((x+y)*99+z*2.2);
      let ambient=(floor ? .81 : z<-.01 ? .66 : .92)+grain*.037;
      if(floor&&!stone&&!earth){
        // Filter the fine gaps across a pixel instead of punching subpixel
        // holes in the geometry, which made distant boards appear stippled.
        const line=Math.floor(y*6),u=(x-(line%4)*.47)/1.83;
        const gap=Math.min(Math.abs(y-Math.round(y*6)/6),Math.abs(u-Math.round(u))*1.83);
        ambient*=1-.52*Math.max(0,1-gap*scale*.74);
      }
      if(floor){
        // Evaluate distance to actual standing runs, excluding the doorway.
        let edge=.38;
        for(const f of standing){
          const n=(x-f.x)*f.nx+(y-f.y)*f.ny;
          if(n<0||n>edge)continue;
          const t=(x-f.x)*f.dx+(y-f.y)*f.dy;
          if(t<0||t>f.len||(f.cut&&t>f.cut[0]&&t<f.cut[1]))continue;
          edge=n;
        }
        ambient*=1-.53*sq(1-edge/.38);
        let shade=0;
        for(const b of contacts){
          const dx=Math.max(0,b.left-x,x-b.right),dy=Math.max(0,b.top-y,y-b.bottom);
          shade=Math.max(shade,.66/(1+125*(dx*dx+dy*dy)));
        }
        ambient*=1-shade;
      }
      // A small depth discontinuity beneath a raised lip gives a tight occlusion
      // shadow. Ignore clear sky and objects too far away to be in contact.
      const neighbor=depth[k-w*3];
      if(py>=3&&neighbor>d+.048&&neighbor<d+.26)ambient*=.80;
      let warm=0,cool=0;
      for(const l of lamps){
        const dx=x-l.at[0],dy=y-l.at[1],dz=z-l.at[2];
        const d2=(dx*dx+dy*dy+dz*dz)/(l.radius*l.radius);
        if(d2>=1)continue;
        const fall=sq(1-d2)/(1+5.5*d2);
        if(l.warm)warm+=fall;else cool+=fall;
      }
      const r=pixels[k*4],g=pixels[k*4+1],b=pixels[k*4+2];
      red+=byte(7+ambient*(r*.96+(r*1.45+73)*warm+(r*.23+15)*cool));
      green+=byte(4+ambient*(g*.91+(g*.98+42)*warm+(g*.76+44)*cool));
      blue+=byte(10+ambient*(b*.99+(b*.47+12)*warm+(b*1.67+87)*cool));
    }
    const dest=row*w+col*2;
    out[dest]=Math.round(red/4);out[dest+1]=Math.round(green/4);
    out[dest+2]=Math.round(blue/4);out[dest+3]=255;
  }
  return out;
}
module.exports={shade};
