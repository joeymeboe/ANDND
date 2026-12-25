// Hand-built cutaways. Coordinates on the floor are the exact exploration cells,
// with +Y towards the back wall. Furniture sits outside the 5 × 4 walking area.
const Interiors=(()=>{
  'use strict';
  let detach,cache,lastCamera;
  function geometry(w){
    const loft=w.place==='loft', outside=w.place==='tower';
    const signature=[w.place,loft?w.shutter:w.door,loft?w.box:w.cart].join('/');
    if(cache?.signature===signature)return cache;
    // Pick volumes live next to the meshes they describe. Give the open
    // doorway and the gaps between treads the same action as the wood.
    const targets=[];
    const target=(id,x,y,z,width,depth,h)=>targets.push({id,x,y,z,width,depth,h});
    const v=[],timber=0x693e2e,oak=0xb36c39,iron=0x434253,brass=0xf1b557;
    let seed=1841;
    const random=()=>(seed=seed*16807%2147483647)/2147483647;
    const pick=a=>a[Math.floor(random()*a.length)];
    const offset=()=>random()-.5;
    // A warm pool by the hearth and cool reflected light from the loft window.
    function vertex([x,y,z],c,k){
      const flame=outside?0:loft?.62/(1+(x+2.9)**2+(y-1.35)**2+(z-1.58)**2):
        1.55/(1+(x+.32)**2+(y-2.6)**2+(z-.73)**2);
      const sky=loft&&w.shutter?1.9/(1+x*x+(y-2.8)**2+(z-1.6)**2):0;
      v.push(x,y,z,(c>>16)*k/255*(1+flame+sky*.15),((c>>8)&255)*k/255*(1+.37*flame+.68*sky),
        (c&255)*k/255*(1+sky),1);
    }
    function tri(a,b,d,c,k=1){vertex(a,c,k);vertex(b,c,k);vertex(d,c,k)}
    function quad(a,b,d,e,c,k=1){tri(a,b,d,c,k);tri(a,d,e,c,k)}
    function box(x,y,z,width,depth,h,c,yaw=0){
      const u=Math.cos(yaw),t=Math.sin(yaw);
      const face=(i,j)=>[x+width*.5*i*u-depth*.5*j*t,y+width*.5*i*t+depth*.5*j*u,z];
      const p=[face(-1,-1),face(1,-1),face(1,1),face(-1,1)];
      const q=p.map(([a,b])=>[a,b,z+h]);
      quad(...q,c,1.13);
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        quad(p[i],p[j],q[j],q[i],c,[.86,.64,.73,.78][i]);
      }
    }
    // A lathed silhouette. Each pair gives the height and radius of a ring.
    function lathe(x,y,z,profile,c,ratio=1,n=10){
      let last;
      for(const [height,r] of profile){
        const points=[];
        for(let i=0;i<n;i++){
          const a=TAU*i/n;
          points.push([x+r*Math.cos(a),y+r*ratio*Math.sin(a),z+height]);
        }
        if(last)for(let i=0;i<n;i++){
          const j=(i+1)%n;
          quad(last[i],last[j],points[j],points[i],c,.86+.22*Math.cos(TAU*i/n+1.8));
        }
        last=points;
      }
      for(let i=1;i<n-1;i++)tri(last[0],last[i],last[i+1],c,1.15);
    }
    function barrel(x,y){
      lathe(x,y,0,[[0,.34],[.46,.415],[.96,.34]],oak);
      for(const [z,r] of [[.09,.373],[.71,.392],[.9,.355]])lathe(x,y,z,[[0,r],[.065,r]],iron);
      for(const b of [-.16,0,.16])box(x,y+b,.962,.52,.018,.007,timber);
    }
    function lamp(x,y,z){
      lathe(x,y,z,[[0,.16],[.08,.12],[.13,.15]],brass);
      lathe(x,y,z+.13,[[0,.088],[.29,.088]],0xffe9b0);
      lathe(x,y,z+.42,[[0,.048],[.09,.088],[.27,.001]],0xffcc60);
    }
    function base(){
      box(0,.53,-.53,7.76,5.91,.45,outside?0x434e4d:0x473237);
      box(0,.53,-.42,7.79,5.94,.047,outside?0x526467:0x945938);
      box(0,.53,-.09,7.84,5.95,.08,outside?0x4e714d:timber);
      if(outside)return;
      // Staggered joints on the stone and wood floors.
      const rows=loft?17:8;
      for(let r=0;r<rows;r++){
        let x=-3.79;
        while(x<3.78){
          const l=Math.min(3.79-x,loft?1.56+random()*2:.79+random()*.46);
          box(x+l/2,-2.33+(r+.5)*5.72/rows,-.05,l-.018,5.72/rows-.019,.05,
            loft?pick([0x96572f,0x855037,0x905939,0x9c5f3e]):pick([0x756566,0x826e68,0x8c7771,0x756364]));
          if(loft&&l>.2)for(const a of [-1,1])box(x+l/2+a*(l*.5-.072),-2.33+(r+.5)*5.72/rows,0,.03,.04,.006,timber);
          x+=l;
        }
      }
      // Woven carpet with a stepped border and a row of gold lozenges.
      box(0,.04,.006,2.78,3.58,.017,loft?0x2c5d6b:0x9d3534);
      for(const i of [-1,1]){
        box(i*1.28,.04,.025,.03,3.43,.005,brass);
        box(0,.04+i*1.7,.025,2.61,.03,.005,brass);
        for(let j=-5;j<=5;j++)box(i*1.11,.04+j*.295,.026,.116,.116,.005,0xde9552,Math.PI/4);
        for(let j=-9;j<=9;j++)box(j*.133,.04+i*1.83,.008,.046,.15,.01,0xcaa36b);
      }
      for(const size of [1.18,1.05,.46,.32])box(0,.04,.039-size*.007,size,size,.002,
        size===1.18||size===.46?0xca9258:loft?0x245564:0x782930,Math.PI/4);
      // The stripped side wall and back timbers frame the playable floor.
      box(0,3.39,0,7.72,.22,2.97,loft?0x917158:0xbe966b);
      box(-3.74,.55,0,.18,5.65,1.52,0x9f734f);
      for(const x of [-3.72,-1.45,1.45,3.72])box(x,3.24,0,.213,.32,3.19,timber);
      for(const z of [.04,2.83])box(0,3.22,z,7.92,.32,.22,timber);
      for(const y of [-2.18,-.55,1.37])box(-3.74,y,0,.26,.26,1.71,timber);
      box(-3.74,.52,1.49,.27,5.79,.15,timber);
      for(const x of [-2.5,2.5]){
        for(let i=0;i<4;i++)box(x,3.044,.23+i*.25,1.88,.09,.235,timber);
        box(x,3.01,1.22,1.86,.16,.12,oak);
      }
      // Both floors share the same stairwell, landing at (2,2).
      if(loft)box(3.12,.8,.013,1.15,3.32,.04,0x221924);
      for(let i=0;i<10;i++){
        const z=loft?i*.034:.185*i;
        target(loft?'down':'up',3.13,-.63+.314*i,z-.07,1.24,.36,.26);
        box(3.13,-.63+.314*i,z,1.13,.315,.15,i%2?0x965735:0x794427);
        box(3.13,-.78+.314*i,z+.113,1.18,.075,.061,0xc6864d);
        if(i%3===0){
          target(loft?'down':'up',3.68,-.63+.314*i,z,.24,.24,.94);
          box(3.68,-.63+.314*i,z,.14,.14,.89,timber);
          box(3.68,-.63+.314*i,z+.82,.2,.2,.11,brass);
        }
      }
    }
    function bakery(){
      // Brick oven, recessed fire and a voussoir arch.
      box(-.3,2.97,0,2.26,.55,2.53,0x673931);
      for(let i=0;i<8;i++)for(let j=0;j<5;j++){
        const width=(i%2===0?.446:.368);
        box(-.3+width*(j-2),2.698,.25+i*.267,width-.021,.094,.24,
          pick([0xa5543b,0xb16249,0x944b37,0x864136]));
      }
      box(-.3,2.88,2.4,2.44,.79,.2,0xd48b58);
      for(let i=0;i<3;i++)box(-.3,2.93,2.59+.25*i,1.65-.32*i,.56,.24,0x874633);
      box(-.3,2.93,3.32,1.16,.78,.155,0xa26148);
      box(-.3,2.55,.23,2.34,.6,.21,0x7c5950);
      box(-.3,2.625,.43,1.46,.09,.62,0x25161a);
      for(let i=0;i<11;i++){
        const arc=(a,r)=>[-.3+r*Math.cos(a),2.55,1.035+r*Math.sin(a)];
        const a=i*Math.PI/11,b=a+.276;
        tri(arc(a,.75),arc(a+.29,.75),arc(a,0),0x2b171b);
        quad(arc(a,.745),arc(b,.745),arc(b,.976),arc(a,.976),i%2?0xd39767:0x9f7055);
      }
      for(let i=0;i<11;i++){
        const h=.36+random()*.53;
        lathe(-.88+i*.115,2.48,.44,[[0,.112],[.16,.13],[h,.002]],i%2?0xff8d20:0xffdd7a,1,5);
      }
      for(let i=0;i<4;i++)box(-.3,2.41,2.12+i*.057,2.18-i*.06,.38,.061,0x955036);
      // Counter and bread shelves against the left wall.
      target('counter',-3.15,.13,0,1.16,3.36,1.22);
      box(-3.15,.13,0,.77,3.13,.8,timber);
      box(-3.15,.13,.8,1.13,3.34,.14,oak);
      for(let i=0;i<6;i++)box(-2.76,i*.49-1.08,0,.028,.437,.73,0x954d2f);
      for(const z of [1.36,2.04]){
        box(-2.59,2.95,z,1.78,.54,.086,oak);
        for(let j=0;j<3;j++){
          const x=-3.15+j*.55;
          lathe(x,2.89,z+.085,[[0,.193],[.111,.245],[.25,.16],[.3,.064]],0xdb8d3f);
        }
      }
      for(let j=0;j<4;j++){
        const x=-3.33+(j%2)*.43,y=.21+Math.floor(j/2)*.99;
        lathe(x,y,.945,[[0,.133],[.12,.177],[.221,.126],[.26,.06]],0xe7a34d,2.31);
        for(let i=-1;i<=1;i++)box(x,y+i*.135,1.19,.199,.036,.022,0xffdda0,.27);
      }
      lamp(-3.07,-.98,.94);
      barrel(2.08,2.99);barrel(3.05,-1.79);
      // Short cutaway doorway keeps the approach visible.
      target('exit',0,-2.33,0,1.95,.58,.85);
      target('exit',0,-2.73,-.49,1.95,.76,.55);
      for(const x of [-.85,.85])box(x,-2.29,0,.2,.26,.84,timber);
      if(w.door)box(-.85,-2.67,.04,.14,.78,.68,oak);
      else for(let i=0;i<6;i++)box(-.63+i*.25,-2.29,0,.241,.14,.73,oak);
      for(let i=0;i<2;i++)box(0,-2.52-i*.29,-.32-i*.12,1.66,.34,.21,0x956448);
    }
    function attic(){
      // A real pair of hinged boards. Only the open window shows the valley.
      target('shutter',0,3.02,.73,w.shutter?3.97:2.3,.43,2.03);
      if(w.shutter){
        box(0,3.155,.93,2.04,.1,1.66,0x92d0e1);
        for(let i=0;i<7;i++){
          const x=-.77+i*.26;
          tri([x-.45,3.08,1],[x+.48,3.08,1],[x,3.08,1.33+random()*.58],i%2?0x386577:0x4a7f85);
        }
        lathe(.46,3.045,1.88,[[0,.148],[.28,.148]],0xffeaa3,.15);
      }
      for(const x of [-1,1]){
        box(x,3.073,.85,.15,.24,1.9,timber);
        const center=x*(w.shutter?1.5:.455);
        for(let i=-1;i<=1;i++)box(center+i*.295,3.02,.89,.281,.15,1.75,w.shutter?0x316975:0x457d80);
        for(const z of [1.13,2.23])box(center,2.932,z,.886,.092,.138,timber);
      }
      for(const z of [.73,2.57])box(0,3.04,z,2.32,.41,.16,oak);
      for(const [x,y] of [[-3.06,2.22],[-2.05,2.96],[2.04,2.96],[3.11,-1.69]])barrel(x,y);
      box(-3.13,1.23,0,.8,.68,.81,oak);
      lamp(-3.12,1.23,.81);
      target('box',-3.12,0,.03,1.09,1.51,.98);
      box(-3.12,0,.04,.94,1.44,.66,0x85422b);
      for(const y of [-.54,.54]){
        box(-3.12,y,.04,.98,.119,.69,brass);
        box(-3.12,y,.72,.98,.119,.039,brass);
      }
      box(-3.12,0,.708,.804,1.23,.024,0x241612);
      if(w.box){
        target('box',-3.59,0,.72,.16,1.44,.85);
        box(-3.59,0,.72,.112,1.41,.828,oak);
        if(w.coins)for(let i=0;i<17;i++)lathe(-3.09+.52*offset(),.77*offset(),.74,[[0,.08],[.092,.08]],brass);
        if(w.tally==='box')box(-3,0,.851,.17,.65,.057,0xffda80,.24);
      }else{
        box(-3.12,0,.74,.98,1.46,.19,oak);
        for(const y of [-.54,.54])box(-3.12,y,.75,1,.119,.204,brass);
        box(-2.61,0,.537,.09,.25,.298,brass);
      }
      for(let i=0;i<4;i++)lathe(-3.34+.48*(i%2),-1.94+Math.floor(i/2)*.5,0,
        [[0,.21],[.45,.31],[.81,.1],[.92,.15]],0xd5bc8d);
    }
    function tower(){
      // Cobblestone path, grass tufts, pines and the crenellated tower.
      for(let j=0;j<8;j++)for(let i=-2;i<=2;i++)
        box(i*.51+offset()*.06,-2.1+j*.71,-.022,.47,.68,.034,pick([0x898574,0x9a9689,0x858075]),offset()*.09);
      for(let i=0;i<95;i++){
        const x=(i%2?1:-1)*(1.35+random()*2.46),y=.53+offset()*5.8;
        lathe(x,y,0,[[0,.069],[.112+random()*.16,.001]],pick([0x608839,0x9caa50,0xc4be60]),1,4);
      }
      for(const [x,y,h] of [[-3.05,2.18,2.97],[-1.89,2.31,2.18],[2.88,2.2,3.66],[2.88,-1.4,1.45]]){
        box(x,y,0,.31,.29,.94,timber);
        for(let i=0;i<3;i++)lathe(x,y,h*(.15+i*.185),[[0,h*(.293-i*.039)],[h*.47,.01]],
          [0x215249,0x316959,0x49816a][i],1,7);
      }
      for(let i=0;i<10;i++)for(let j=0;j<12;j++){
        const a=TAU*(j+.5*(i%2))/12,r=i===9?1.31:1.18;
        box(Math.cos(a)*r,2.24+Math.sin(a)*r,.411*i,.27,r*.52,.405,
          pick([0x787477,0x928988,0x918b86,0x777377]),a);
        if(i===9&&j%2)box(Math.cos(a)*r,2.24+Math.sin(a)*r,4.1,.28,.64,.44,0x929096,a);
      }
      lathe(0,2.24,3.96,[[0,1.2],[.12,1.2]],iron,1,12);
      box(0,2.24,4,.07,.07,1.59,oak);
      tri([0,2.24,5.52],[0,2.24,4.84],[1.19,2.24,5.28],0xe85b42);
      box(0,.926,0,1.13,.18,1.98,timber);
      for(let i=0;i<6;i++)box(-.44+i*.176,.816,0,.16,.09,1.84,oak);
      for(const z of [.32,1.51])box(0,.79,z,1.02,.07,.103,iron);
      // A child on the threshold, in a blue wool tunic and flour-dusted boots.
      const bx=-.59,by=.52;
      for(const side of [-1,1]){
        box(bx+side*.091,by,.01,.137,.142,.49,0x49352c);
        box(bx+side*.091,by-.04,.01,.16,.23,.14,0xc3ac8e);
        box(bx+side*.196,by-.018,.467,.103,.13,.33,0x6c9fc9,side*.17);
        box(bx+side*.203,by-.027,.412,.088,.117,.068,0xdd875d);
      }
      lathe(bx,by,.34,[[0,.242],[.34,.183],[.48,.21],[.56,.095]],0x3773ab,.8);
      lathe(bx,by,.579,[[0,.207],[.071,.209]],timber,.8);
      lathe(bx,by,.845,[[0,.092],[.112,.167],[.233,.164]],0xde916b,.92);
      lathe(bx,by,1.021,[[0,.198],[.103,.19],[.162,.082]],0x743523,.99);
      for(const side of [-1,1])box(bx+side*.057,by-.146,.968,.026,.017,.039,0x4b3032);
      if(!w.cart)return;
      target('shop',-2.52,-.07,.1,2.22,1.77,2.1);
      target('shop',-1.11,.16,0,.7,.64,1.56);
      box(-2.52,-.07,.32,1.97,1.53,.514,timber);
      box(-2.52,-.07,.83,2.14,1.67,.114,oak);
      for(const x of [-3.47,-1.57])for(const y of [-.77,.63])box(x,y,.78,.09,.09,1.18,oak);
      for(let i=0;i<7;i++){
        const x=-3.46+.312*i,c=i%2?0xf3db9d:0xbc4335;
        box(x,-.05,1.93,.315,1.77,.121,c);
        lathe(x,-.89,1.71,[[0,.07],[.1,.152],[.25,.152]],c,.38);
        box(x,-.32,.952,.245,.72,.21,i%2?0x509494:0xcd8c3a);
      }
    }
    base();
    if(outside)tower();else if(loft)attic();else bakery();
    cache={signature,mesh:new Float32Array(v),targets};
    return cache;
  }
  // Intersect the line from the floor tap to the lens with each object.
  // Parameterize by height to handle the steps below the floor as well.
  function pick(cam,p,targets){
    const dx=(cam.x+cam.s*cam.b*cam.focal-p.x)/(cam.a*cam.focal);
    const dy=(cam.y-cam.c*cam.b*cam.focal-p.y)/(cam.a*cam.focal);
    let best=-Infinity,hit;
    for(const t of targets){
      let low=t.z,high=t.z+t.h;
      const intersects=(offset,slope,radius)=>{
        if(Math.abs(slope)<1e-8)return Math.abs(offset)<=radius;
        const a=(offset-radius)/slope,b=(offset+radius)/slope;
        low=Math.max(low,Math.min(a,b));high=Math.min(high,Math.max(a,b));
        return low<=high;
      };
      if(intersects(t.x-p.x,dx,t.width/2)&&intersects(t.y-p.y,dy,t.depth/2)&&high>best){
        best=high;hit=t.id;
      }
    }
    return hit;
  }
  const point=c=>({x:c.q,y:c.r});
  const validCell=({q,r})=>q>=-2&&q<=2&&r>=-1&&r<=2;
  function unmount(){detach?.();detach=null}
  return {unmount};
})();
