'use strict';
// Standalone assemblies. Every point is local to the item, in half feet.
const {make,top}=require('./parts.cjs');
const carvings=require('./carvings.json');
const sides=[-1,1];
function mount(id,scale,pose,trim) {
  return make(id,'mounted-wolf','floor',({box,insert,reduced})=>{
    const d=13.3*scale;
    box(0,0,0,4,d,.55,'oak-dark');
    box(0,0,.54,4.12,d+.05,.17,trim);
    box(0,0,.7,3.72,d-.33,.91,'oak');
    box(0,0,1.57,4,d,.15,'brass');
    box(0,0,1.72,3.8,d-.2,.26,'charcoal');
    for(const s of sides)box(s*1.87,0,.84,.1,1.92,.55,'brass-light');
    insert(carvings[pose+(reduced?2:0)],([x,y,z])=>[x*scale,y*scale,1.98+z*scale]);
  },[],{source:{type:'original',design:'carved-animal-1',pose,scale}});
}
function trophy({patch,rod,orb},y=0,z=0){
  const plaque=[[0,0],[2.5,1.8],[2.48,5.3],[0,6.55],[-2.48,5.3],[-2.5,1.8]].map(([a,b])=>[a,y,z+b]);
  patch(plaque.slice().reverse(),'oak-dark');
  plaque.forEach((p,i)=>rod(p,plaque[(i+1)%6],.13,'oak-light'));
  orb(0,y+.62,z+2.67,1.24,1.26,2.14,'oak-mid');
  orb(0,y+1.91,z+4.02,1.06,1.19,1.52,'bone');
  rod([0,y+2.06,z+3.83],[0,y+3.27,z+2.83],.76,'oak-light',.54);
  orb(0,y+3.41,z+2.93,.56,.44,.39,'charcoal');
  for(const s of sides){
    orb(s*.77,y+2.65,z+4.08,.16,.16,.16,'charcoal');
    rod([s*.61,y+1.9,z+4.48],[s*2.22,y+1.56,z+5.75],.5,'oak-light',.08);
    let prev=[s*.49,y+1.75,z+5.01];
    const branch=[[1.65,6.36],[2.82,6.94],[3.91,7.81],[4.75,9.2]];
    branch.forEach(([x,h],i)=>{
      const point=[s*x,y+1.41+i*.18,z+h];
      rod(prev,point,.26-i*.044,'bone',.21-i*.055);
      if(i<3)rod(point,[s*(x-.32),y+1.66,z+h+1.55],.145,'parchment',.028);
      prev=point;
    });
  }
}
// Preserve the carving's proportions while fitting the 18-unit cutaway.
// Apply one uniform transform to all vertices including the antler tips.
function wallPiece() {
  const raw=make('stag-plaque','wall-art','wall',a=>trophy(a));
  return make('stag-plaque','wall-art','wall',({insert,reduced})=>
    insert(reduced?raw.far:raw.geometry,p=>p.map(v=>v*.62)));
}
function hearth(decorated){
  const spec=decorated?{mantelZ:11,trophyBaseZ:11.65}:{mantelZ:11};
  return make(decorated?'hearth-antlers':'hearth-plain','hearth','floor',a=>{
    const {box,rod,patch}=a;
    const stones=['slate','stone','stone-light','slate','stone'];
    box(0,-2.1,0,14.8,3.8,decorated?18:10,'mortar');
    for(let j=0;j<(decorated?12:6);j++)for(let i=0;i<4;i++)
      box((i-1.5)*3.69,-.36,j*1.5+.04,3.59,.72,1.43,stones[(i*2+j*3)%5]);
    box(0,.43,.3,10.4,.82,7.4,'charcoal');
    box(0,.41,0,17.3,7.18,.8,'basalt');
    for(let i=0;i<6;i++)box((i-2.5)*2.8,.51,.8,2.71,6.52,.36,stones[i%5]);
    for(const s of sides)for(let i=0;i<4;i++)
      box(s*6.12,.16,1.16+1.37*i,2.38,3.4,1.31,stones[(i+2)%5]);
    const arc=(r,t,d)=>[r*Math.cos(t),d,6.5+r*.524*Math.sin(t)];
    for(let j=0;j<11;j++){
      const t=j*Math.PI/11+.006,u=(j+1)*Math.PI/11-.006;
      const band=d=>[arc(4.9,t,d),arc(7.23,t,d),arc(7.23,u,d),arc(4.9,u,d)];
      a.join(band(1.9),band(-.43),stones[(j+1)%5]);
    }
    for(const [z,w,d,h,c] of [[9.37,15.1,5.9,.63,'oak-shadow'],[10,16,6.3,.56,'oak'],
                               [10.56,17,6.76,.32,'oak-light'],[10.88,17,6.76,.12,'brass']])
      box(0,-4+d/2,z,w,d,h,c);
    if(decorated) {
      const plaque=wallPiece();
      a.insert(a.reduced?plaque.far:plaque.geometry,([x,y,z])=>[x,y-plaque.bounds.min[1]+.03,z+11.65]);
    }
    for(let i=0;i<4;i++)rod([-3.7,1.18+.34*i,1.57],[3.7,1.5,1.54+i*.46],.47,i%2?'copper':'oak-dark');
    for(let j=0;j<9;j++){
      const x=(j-4)*.82,h=(2.8+.68*(j%4))*(1-.12*Math.abs(j-4));
      for(let k=0;k<3;k++){
        const w=.98-k*.22,y=2.5+.13*k;
        patch([[x-w,y,1.52],[x+w,y,1.52],[x+w*.85,y,1.8+h*.32],
               [x+.54*Math.sin(j),y,1.7+h*(1-k*.29)],[x-w*.73,y,2.1]],['ember','honey','flame'][k]);
      }
    }
    for(const s of sides)box(4.1*s,3.03,1.17,.4,.42,2.81,'iron');
    for(let j=0;j<3;j++)box(0,3.04,1.49+j*.66,8.49,.32,.23,'iron');
  },decorated?[]:top(11,14,2,0,1),{measurements:spec,anchors:{firebox:[0,2.8,3.5]}});
}
function cupboard(tall){
  const h=tall?14:7;
  return make(tall?'cabinet-tall':'cabinet-low','cabinet','floor',({box,lathe,orb})=>{
    box(0,0,0,8.2,4.2,.68,'oak-dark');
    box(0,0,.62,7.63,3.81,h-1.31,'oak-shadow');
    box(0,0,.72,8.06,4.24,.26,'oak-light');
    for(const s of sides){
      const x=s*1.74;
      box(x,1.93,1,3.24,.42,h-2.12,'oak-mid');
      box(x,2.2,1.32,2.71,.21,h-2.76,'oak-dark');
      box(x,2.32,1.6,2.18,.12,h-3.33,'oak');
      for(const k of sides){
        box(x+k*1.33,2.35,1.41,.13,.17,h-2.92,'oak-light');
        box(x,2.38,k<0?1.31:h-1.56,2.81,.16,.13,'oak-light');
        box(3.01*s,2.43,k<0?1.31:h-1.73,.8,.16,.32,'iron');
      }
      orb(s*.48,2.59,h*.52,.23,.24,.29,'brass-light');
      for(const v of [-1.66,1.66]){
        lathe(3.76*s,v,.69,.35,h-1.23,'oak-mid',.37,8);
        for(const z of [1,h-1.3])lathe(3.76*s,v,z,.45,.4,'brass',.42,8);
      }
    }
    box(0,0,h-.92,8.19,4.25,.53,'oak-mid');
    box(0,0,h-.39,8.55,4.38,.16,'brass');
    box(0,0,h-.23,8.83,4.61,.51,'oak-dark');
    box(0,0,h+.28,8.14,4.15,.72,'oak-mid');
    if(tall)for(const s of sides)orb(s*3.43,0,h+1.23,.37,.37,.61,'brass');
  },tall?[]:top(8,7,3));
}
// Bake a separate shallow carcass. Leave the front elevation, front axis,
// height and base unchanged. The mantel remains a usable ledge.
function shallow(id,model) {
  const ratio=4/model.size[1];
  const resize=([x,y,z])=>[x,y*ratio,z];
  const anchors=model.anchors?{firebox:resize(model.anchors.firebox)}:{};
  return make(id,model.kind,model.support,({insert,reduced})=>
    insert(reduced?model.far:model.geometry,resize),
    model.surfaces.length?top(11,14,2):[],
    {anchors,...(model.measurements?{measurements:model.measurements}:{})});
}
function collection(){
  return [mount('wolf-high',.691,1,'brass'),mount('wolf-medium',.798,0,'copper'),
    mount('wolf-long',.88,0,'brass-light'),hearth(true),hearth(false),
    wallPiece(),cupboard(true),cupboard(false),
    shallow('cabinet-tall-shallow',cupboard(true)),shallow('hearth-shallow',hearth(false))];
}
module.exports={collection};

