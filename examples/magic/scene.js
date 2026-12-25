// A fixed, synthetic mountain overlook. Render once and keep it outside
// the effect canvas when comparing alpha masks or empty observer views.
const GalleryScene=(()=>{
  'use strict';
  let seed=541;
  const rnd=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const plate=document.createElement('canvas');
  plate.width=960;plate.height=390;
  const c=plate.getContext('2d');
  c.scale(3,3);
  function gradient(y,stop,colors){
    const g=c.createLinearGradient(0,y,0,stop);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  }
  function path(points,color,stroke=false,width=.25){
    c.beginPath();c.moveTo(...points[0]);
    for(const point of points.slice(1))c.lineTo(...point);
    if(stroke){c.strokeStyle=color;c.lineWidth=width;c.stroke()}
    else{c.fillStyle=color;c.fill()}
  }
  function glow(x,y,r,color){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  function pine(x,y,h,col){
    path([[x-.63,y],[x,y-h],[x+.63,y]],col);
    for(let i=1;i<9;i++){
      const z=i/10,base=y-h*(1-z);
      const a=(.026+.157*z)*h;
      path([[x-a,base+h*.08],[x-.4*a,base],[x,base-h*.19],[x+.9*a,base+h*.05],
        [x+.3*a,base+h*.03],[x+a,base+h*.126],[x,base+h*.094]],col);
    }
  }
  function landscape(){
    c.fillStyle=gradient(0,78,['#0b1424','#22314c','#625172','#d99369']);
    c.fillRect(0,0,320,130);
    glow(86,12,48,'#63538253');glow(208,57,72,'#ac7d942b');
    for(let i=0;i<256;i++){
      const x=320*rnd(),y=55*rnd(),r=.13+.47*rnd()**5;
      c.fillStyle='rgba(227,234,255,'+(.19+.67*rnd())+')';c.fillRect(x,y,r,r);
      if(r>.55)glow(x,y,2,'#96bfff73');
    }
    glow(253,21,24,'#ffdea444');
    c.fillStyle='#fae0b0';
    c.beginPath();c.arc(253,21,8,-.91,2.82);
    c.bezierCurveTo(252,27,261,22,257.9,14.7);c.fill();
    for(let i=0;i<18;i++){
      const x=320*rnd(),y=25+rnd()*29;
      path([[x-24,y],[x,y-rnd()*2],[x+5,y-.5],[x+26,y],[x+4,y+.3]],'#eeafaa23');
    }
    for(const [j,peaks] of [
      [[-5,38],[17,46],[36,35],[48,41],[61,30],[84,48],[111,39],[151,55],[179,49],[187,51],[218,33],[230,42],[240,38],[250,46],[263,32],[282,42],[315,26],[326,43]],
      [[-4,31],[13,38],[37,53],[52,47],[70,58],[86,51],[99,60],[132,68],[161,63],[200,67],[233,53],[250,58],[279,40],[291,46],[309,36],[325,28]]
    ].entries()){
      for(let i=0;i<peaks.length-1;i++){
        const [x,y]=peaks[i],[u,v]=peaks[i+1],ridge=[];
        for(let t=0;t<1;t+=.072)ridge.push([x+(u-x)*t,y+(v-y)*t-1.7*rnd()]);
        ridge.push([u,v]);
        const col=j?['#18253d','#273650']:['#324164','#4d5073'];
        path([[x,82],...ridge,[u,82]],gradient(Math.min(y,v),76,[col[Number(y<v)],j?'#152535':'#695b75']));
        if(!j&&y<v)path([[x,y],...ridge.slice(1,8),[x+4,y+4],[x+7,y+10]],'#dfc6d265');
      }
    }
    for(let j=0;j<3;j++){
      const col=['#263852','#192b43','#112038'][j];
      for(let x=0;x<322;x+=1+rnd()*1.4){
        const y=72+j*3-8*Math.cos(x/50+j*2);
        const h=3+rnd()*8+12*(Math.abs(x-160)/160)**2;
        pine(x,y,h,col);
        c.fillStyle=col;c.fillRect(x,y-1,4,17);
      }
    }
    c.fillStyle=gradient(48,83,['#748ab700','#5972994d','#233550']);c.fillRect(0,48,320,38);
    for(let i=0;i<30;i++){
      const a=i%2?1:-1,x=a<0?rnd()*53:320-rnd()*53;
      pine(x,83,10+rnd()*23+Math.max(0,Math.abs(x-160)-112)*.64,'#0b1424');
    }
    // Broken slate at the edge of the terrace, with hand-cut inlay.
    c.fillStyle=gradient(76,130,['#1e2a3b','#101c29','#080f1b']);c.fillRect(0,76,320,55);
    for(let j=0;j<4;j++){
      const y=76+[0,6,15,29][j],h=[6,9,14,26][j],w=15+11*j;
      for(let x=-w*rnd();x<320;x+=w){
        const u=x+(x-160)*.068,a=1+rnd()*1.6;
        const slab=[[x,y],[x+w-1,y],[u+w-2,y+h-1],[u+2,y+h-1]];
        path(slab,gradient(y,y+h,['#39465b68','#0c182677']));
        path([[x,y],[x+w*.7,y],[x+w-1,y+a*.4]],'#8297ad41');
        if(rnd()>.55)path([[x+w*.3,y],[x+w*.56,y+h*.45],[x+w*.47,y+h*.57],[x+w*.67,y+h]],'#0d1422aa',true,.58);
      }
    }
    for(let i=0;i<840;i++){
      c.fillStyle=i%3?'#0d13265a':'#a4b4cb2b';c.fillRect(320*rnd(),76+54*rnd(),2.1*rnd(),.4*rnd());
    }
    for(const radius of [88,95,98]){
      c.beginPath();c.ellipse(160,92,radius,radius*.237,0,0,Math.PI*2);
      c.strokeStyle='#b7a37854';c.lineWidth=.44;c.stroke();
    }
    for(let j=0;j<48;j++){
      const a=j*Math.PI/24;
      path([[160+89*Math.cos(a),92+21.15*Math.sin(a)],[160+94*Math.cos(a),92+22.3*Math.sin(a)]],'#bea77367',true,.55);
    }
    for(let i=0;i<120;i++){
      const a=i%2?1:-1,x=160+a*(95+rnd()*65),y=130-rnd()*14*((Math.abs(x-160)-91)/69+.3);
      path([[x-2,132],[x-6,y-4],[x,y],[x+2,y-8],[x+3,y+4],[x+7,y+1],[x+4,132]],'#080e17');
    }
    c.fillStyle='#070b1426';c.fillRect(0,0,320,130);
    const vignette=c.createRadialGradient(160,70,60,160,70,172);
    vignette.addColorStop(0,'#01061300');vignette.addColorStop(1,'#01061377');c.fillStyle=vignette;c.fillRect(0,0,320,130);
  }
  landscape();
  function marker(ctx,pt){
    ctx.save();ctx.translate(pt.x,pt.y);
    ctx.fillStyle='#07081699';ctx.beginPath();ctx.ellipse(0,10,15,4,0,0,Math.PI*2);ctx.fill();
    ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(9,-6);ctx.lineTo(6,7);ctx.lineTo(0,12);ctx.lineTo(-7,7);ctx.lineTo(-9,-6);ctx.closePath();
    ctx.fillStyle='#20293e';ctx.fill();ctx.strokeStyle='#f4d49d';ctx.lineWidth=.8;ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,-16);ctx.lineTo(0,12);ctx.lineTo(6,7);ctx.lineTo(9,-6);ctx.closePath();
    ctx.fillStyle='#424763';ctx.fill();
    ctx.fillStyle='#ffe4a0';ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(3,-3);ctx.lineTo(0,3);ctx.lineTo(-3,-3);ctx.fill();
    ctx.restore();
  }
  return {paint:c=>c.drawImage(plate,0,0,320,130),marker};
})();
