'use strict';
// One table square = five feet = ten library units. Recipes use the
// front of a support (+Y). Turn the entire group including its lights.
const turns=['S','W','N','E'],basis=[[1,0],[0,1],[-1,0],[0,-1]];
function furnish(room,asset){
  const {role,door,objects,stair,upper}=room.interior,width=room.grid[0].length,height=room.grid.length;
  const measured=room.interior.dimensions==='measured';
  if(measured!==(room.interior.outline!==undefined))throw Error('Incomplete measured interior');
  const {doorFace}=room.interior;
  if(!measured&&doorFace!==undefined)throw Error('Unmeasured frontage');
  const fit=measured?require('../interiors74/fit.cjs'):null;
  const outline=measured?fit.measure({rows:room.interior.outline,door,face:doorFace},[width,height]).rows:null;
  const lights=[],occupied=new Set();
  let table=0;
  function cluster({x,y,w,h,kind,face='S',action,bundle}){
    const turn=turns.indexOf(face);
    if(turn<0||![x,y,w,h].every(Number.isInteger)||w<1||h<1)throw Error('Invalid furniture registration '+kind);
    for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++){
      const k=i+','+j;
      if(occupied.has(k)||room.grid[j]?.[i]!=='#'||outline&&outline[j][i]!=='.')
        throw Error('Unreserved fitting '+kind);
      occupied.add(k);
    }
    const [a,b]=basis[turn],pieces=[],joinery=[];
    const pos=(t,q,z)=>[x+w/2+a*t-b*q,y+h/2+b*t+a*q,z];
    function piece(id,t=0,q=0,z=0,scale=.1,spin=0){
      const [X,Y]=pos(t,q,z),r=(turn+spin)%4;
      const size=asset(id).size;
      if(Math.abs(X-x-w/2)+scale*size[r%2]/2>w/2+.0001||
         Math.abs(Y-y-h/2)+scale*size[1-r%2]/2>h/2+.0001)throw Error(id+' exceeds '+kind);
      pieces.push([id,X,Y,z,scale,r]);
    }
    function board(t,q,z,W,D,H,c,top=c){
      joinery.push([...pos(t,q,z),a?W:D,a?D:W,H,c,top]);
    }
    function light(t,q,z,r){lights.push([...pos(t,q,z),r,1])}
    function bottle(t,q,z,i){
      const c=['448079','853643','a85832','566d40','5d7497'][i%5],n=.13+i%3*.03;
      board(t,q,z,.108,.108,n,c);
      board(t,q,z+n,.052,.052,.066,c,'ebbf79');
      if(i%2)board(t,q,z+.04,.111,.111,.053,'e8b678');
    }
    let keeper;
    switch(kind){
      case 'catalog': {
        // The note compiler emits local half-foot coordinates. Rotate
        // the group, surface details and light anchors with its owner.
        if(!bundle?.length)throw Error('Missing measured furniture');
        const lib=require('../room-build/assets/accessories/index.cjs').open();
        const {unitsPerSquare:U}=require('../room-build/placement/coordinates.cjs');
        for(const [id,u,v,z,spin] of bundle){
          const model=lib.get(id);
          piece(id,u/U,v/U,z/U,1/U,spin);
          const wick=model.anchors.wick;
          if(wick){
            const [i,j]=basis[spin];
            light((u+i*wick[0]-j*wick[1])/U,(v+j*wick[0]+i*wick[1])/U,(z+wick[2])/U,2.5);
          }
        }
        break;
      }
      case 'hearth':
        piece('hearth-antlers');
        light(0,.28,.35,3.8);light(0,.44,.6,2.5);
        break;
      case 'table-with-seats':
        piece('long-table');
        table++;
        if(table%3===2){
          board(0,0,.5,.5,.98,.008,'276661');
          piece('table-games',0,0,.508,.078);
        }else if(table%3===0){
          board(0,0,.5,1.973,.38,.008,'9a3044');
          for(const s of [-1,1])board(0,s*.16,.508,1.973,.02,.004,'f0be65');
        }
        for(const s of [-1,1])for(const d of [-1,1]){
          piece('chair',.6*s,.747*d,0,.102,d===1?2:0);
          piece(table%3===2?'cup-set':'service-place',.59*s,.3*d,.5,.105);
        }
        if(table%3!==2)piece('earthen-pitcher',-.31,0,table%3?.5:.508,.12);
        const t=table%3===2?.72:.18;
        piece(table%3?'table-candles':'oil-lamp',t,0,table%3?.5:.508,.118);
        light(t,0,.84,2.5);
        break;
      case 'barrels':
        for(const t of [-1,1])for(const q of [-1,1])piece('small-cask',.24*t,.24*q,0,.16);
        board(0,0,.326,.74,.422,.039,'654133');
        piece('small-cask',0,0,.365,.16);
        break;
      case 'shelves':
        for(const side of [-1,1]){
          const t=side*.5;
          piece((x+y+side+1)%4?'bookcase':'blanket-shelf',t,-.235);
          piece('braced-crate',t,.19,0,.12);
          piece(side>0?'painted-box':'small-service',t,.19,.48,.114);
        }
        break;
      case 'crates':
        for(const t of [-1,1])for(const q of [-1,1])piece('braced-crate',.244*t,.244*q,0,.119);
        piece('small-chest',0,-.02,.476,.16);
        break;
      case 'stove':
        piece('stove',0,-.131,0,.132);
        piece('wood-rack',0,.313,0,.246);
        light(0,.219,.616,2.75);
        break;
      case 'desk':
        piece('writing-desk',0,-.188);
        piece('papers',0,-.13,.50,.118);
        piece('oil-lamp',-.30,-.235,.5);
        piece('chair',0,.223,0,.107,2);
        light(-.30,-.235,.736,3);
        break;
      case 'trunk':
        piece('banded-trunk',0,0,0,.135);
        break;
      case 'wardrobe':
        piece('arched-wardrobe',0,-.139);
        break;
      case 'bed':
        piece('turned-bed',0,-.013,0,.136);
        break;
      case 'partition':
        for(let j=-1;j<=1;j++){
          board(0,j,0,.243,1,1.21,'58322e');
          board(0,j,.21,.26,.716,.863,'92604a');
          board(0,j,.291,.268,.607,.714,'724335');
          board(0,j,1.21,.334,1,.091,'ad764e');
          for(const s of [-1,1])board(0,j+s*.438,0,.323,.1,1.39,'52312c','d39d61');
        }
        break;
      case 'shrine':
        piece('stone-altar',0,-.03);
        board(0,-.276,.48,.114,.094,1.042,'976030','ffce84');
        board(0,-.28,1.117,.683,.126,.126,'dba157');
        for(const s of [-1,1])piece('table-candles',.253*s,-.042,.6,.128);
        light(0,.16,1,3);
        break;
      case 'settee':
        piece('sofa',0,0,0,.112);
        for(const s of [-1,1]){
          piece('small-stand',s*.809,0,0,.088);
          piece(s<0?'oil-lamp':'bound-books',s*.809,0,.44,.083);
        }
        light(-.809,0,.742,2.8);
        break;
      case 'armchair':
        piece('armchair',0,0,0,.116);
        lights.push([...pos(.319,.317,1.74),3.6,0]);
        break;
      case 'bier':
        board(0,0,0,.785,1.605,.188,'4c2930','a93951');
        for(const t of [-1,1])board(.35*t,0,.19,.045,1.571,.02,'e4b768');
        piece('coffin',0,0,.188,.111);
        for(const s of [-1,1]){
          for(const q of [-1,1])piece('table-candles',.277*s,.861*q,0,.119);
          light(0,.817*s,.46,2.6);
        }
        for(let j=0;j<8;j++){
          const dx=Math.cos(j*Math.PI/4)*.168,dy=Math.sin(j*Math.PI/4)*.212-.147;
          board(dx,dy,.526,.116,.122,.044,'356345');
          board(dx,dy,.568,.081,.079,.061,j%2?'f8e5c8':'c95563');
        }
        break;
      case 'counter':
      case 'bar':
        board(0,.22,0,2.84,.38,.68,'55312a');
        for(let i=-5;i<=5;i++)board(i*.25,.22,.07,.22,.4,.51,i%2?'8b4a36':'754333');
        for(const z of [.045,.575])board(0,.22,z,2.9,.48,.065,'bc8150');
        board(0,.22,.68,3,.55,.078,'c5874e','cd8756');
        for(let j=-1;j<=1;j++)board(0,.22+.17*j,.758,2.99,.158,.012,'ad6843');
        if(kind==='counter'){
          piece('bound-books',.784,.25,.77,.148);
          piece('papers',.229,.201,.77,.135);
          piece('bell',-.566,.25,.77,.122);
        }else{
          piece('cup-set',.78,.27,.77,.12);
          piece('earthen-pitcher',.51,.12,.77,.124);
          for(let i=0;i<3;i++)bottle(-.72+i*.19,.09,.77,i);
        }
        piece('oil-lamp',-1.18,.21,.77,.126);
        light(-1.18,.21,1,2.6);
        keeper=[...pos(0,-.237,0).slice(0,2),turn,kind];
        light(0,.174,1.43,1.5);
        break;
      case 'backbar':
        board(0,-.36,0,2.94,.1,1.86,'402931');
        for(const t of [-1.42,-.5,.5,1.42])board(t,-.15,0,.1,.55,1.88,'845037');
        for(let j=0;j<4;j++){
          const z=.68+j*.38;
          board(0,-.12,z,3,.58,.066,'b4774c','d99a57');
          if(j<3)for(let i=0;i<15;i++)if((i+j)%5!==1)bottle((i-7)*.178,-.04,z+.066,i+j*3);
        }
        for(let i=-1;i<=1;i++)piece('panel-low',i,.193,0,.099);
        for(const t of [-1,1]){
          piece('oil-lamp',t,.039,1.886,.098);light(t,.07,1.976,1.25);
        }
        break;
      default: throw Error('Unsupported interior furniture '+kind);
    }
    return {x,y,w,h,kind,solid:true,pieces,joinery,...(keeper?{keeper}:{}),...(action?{action}:{})};
  }
  const fittings=objects.map(cluster);
  // A blocked cell can now denote a solid on the floor or absent floor.
  // Check the exact partition independently of the number of blocked cells.
  if(outline){
    for(const [y,row] of outline.entries()){
      const expected=[...row].map((c,x)=>occupied.has(x+','+y)?'#':c).join('');
      if(room.grid[y]!==expected)throw Error('Interior mask mismatch '+room.id);
    }
    const [x,y]=fit.landing(door,doorFace);
    if(stair||String(room.spawn)!==String(door)||room.grid[y][x]!=='.')
      throw Error('Interior landing mismatch '+room.id);
  }
  if(!outline&&occupied.size!==room.grid.join('').split('#').length-1||
    (upper?!stair||door:!outline&&door[1]!==height-1||room.grid[door[1]][door[0]]!=='.'))
    throw Error('Incomplete interior footprint '+room.id);
  return {objects:fittings,...(doorFace&&{normal:fit.directions[doorFace]}),
    interior:{role,width,height,lights,...(outline&&{outline}),
    ...(door?{door}:{}),...(stair?{stair,upper:!!upper}:{})}};
}
module.exports={furnish};
