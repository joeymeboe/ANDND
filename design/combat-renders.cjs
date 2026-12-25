// Static studies. Uses the project's SVG primitives and palette from draw.cjs.
// All four views share one 412 × 892 phone canvas and one 2014 wizard turn.
const spells = [
  ['Fire Bolt', 'Cantrip', '1d10 fire on hit', 'Action', '#ffa464'],
  ['Ray of Frost', 'Cantrip', '1d8 cold, −10 ft speed', 'Action', '#87d5ff'],
  ['Magic Missile','Level 1', '3 darts, 1d4 + 1 each','Action', '#d6a9ff'],
  ['Misty Step', 'Level 2', 'Teleport up to 30 ft','Bonus action', '#80e9ca'],
];
const navy='#070f1c', fog='#c6d4e3', cream='#fff6e3', brass='#dcb579', topaz='#ffdf9a', aqua='#89f2df';
const center=(x,y,t,z,col=cream,weight=600)=>label(x,y,t,z,col,'middle',weight);
const word=(x,y,t,z,col=cream,weight=600,a='start')=>label(x,y,t,z,col,a,weight);
const face=(x,y,t,z,col=cream,a='start')=>label(x,y,t,z,col,a,700,serif,.1);
const shade=(x,y,ww,hh,fill,a=1)=>box(x,y,ww,hh,fill,0,a);
const radial=(id,main,alpha,end)=>'<radialGradient id="'+id+'"><stop stop-color="'+main+'" stop-opacity="'+alpha+'"/><stop offset="1" stop-color="'+end+'" stop-opacity="0"/></radialGradient>';
const gradientBox=(id,x,y,ww,hh,a=1)=>shade(x,y,ww,hh,'url(#'+id+')',a);
const rotate=(deg,s)=>'<g transform="rotate('+deg+')">'+s+'</g>';
const root='views/combat/', out='renders/combat/', mini='draft/minis/combat-';
const photos=[];
function assets(){
  defs+=gradient('topFog',[[0,navy,1],[.36,navy,1],[.61,navy,.73],[1,navy,0]])+
    gradient('wheelFog',[[0,navy,0],[.15,navy,.88],[.28,navy,.69],[.75,navy,.82],[1,navy,1]])+
    gradient('stage',[[0,navy,0],[.45,navy,.91],[.8,navy,1],[1,navy,1]])+
    gradient('brushed',[[0,'#26384d'],[.09,'#1b2a3e'],[.8,'#101b2c'],[1,'#0d1524']])+
    gradient('status',[[0,'#162537'],[.72,'#0f1c2b'],[1,'#0e1929']])+
    gradient('goldButton',[[0,'#ffdf9b'],[.55,'#eac078'],[1,'#d39c56']])+
    gradient('active',[[0,'#916238',.52],[1,'#cd8c34',0]])+
    gradient('hp',[[0,'#ff9b87'],[.4,'#e75c57'],[1,'#c33d45']])+
    gradient('enamel',[[0,'#283b53'],[1,'#0a1421']])+
    radial('sun','#ffbf64',.58,'#ff741a')+radial('rim','#8ffbea',.58,'#39ddec')+
    radial('ruby','#ff785d',.47,'#ea2d21')+radial('blackdrop','#000812',1,'#00050e');
  spells.forEach((sp,i)=>{defs+=radial('spell'+i,sp[4],.36,sp[4]);});
  icons.bookstar='M2 4Q8 3 12 7Q16 3 22 4V20Q17 18 12 21Q7 18 2 20Z M12 7V21 M7 8l.9 2.6L10 12l-2.1 1L7 16l-1-3-2-1 2-1.4Z M15 10l4-1M15 14l4-1';
  icons.feet='M4 10q-2-4 0-7 2-2 4 0t1 8l-4 .4Z M5 14l4-.5q1 5-3 4Z M15 16q-1-6 1-8t4 1q1 3-1 8Z M15 19l4 1q-1 4-4 2Z';
  icons.moves='M5 16L16 5l5-2-2 5L8 19M3 14l7 7M3 21l3-3M12 9 8 5 3 3l2 5 4 4M12 15l4 4M15 12l4 4M14 21l7-7M18 18l3 3';
  icons.time='M5 2h14M5 22h14M7 2v4q0 3 5 6-5 3-5 6v4M17 2v4q0 3-5 6 5 3 5 6v4M10 7h4m-4 11 2-2 2 2';
  icons.flare='M11 4Q12 12 19 13Q12 14 11 22Q10 14 3 13Q10 12 11 4Z M19 1v6M16 4h6 M4 3v4M2 5h4';
}
function inset(data,x,y,R,r=R,stroke=brass){
  const clip='inset'+(++id);
  const rect=(d,c,s='none',sw=1)=>box(x-R-d,y-R-d,2*(R+d),2*(R+d),c,r+d,1,s,sw);
  defs+='<clipPath id="'+clip+'">'+rect(0,'#fff')+'</clipPath>';
  return rect(2,navy,stroke,1.05)+'<image x="'+(x-R)+'" y="'+(y-R)+'" width="'+(2*R)+'" height="'+(2*R)+'" clip-path="url(#'+clip+')" xlink:href="data:image/png;base64,'+data+'"/>'+rect(0,'none',stroke,.4);
}
function crest(x,y){
  const p='M0 -20 Q5 -13 15 -13 L14 3 Q13 12 0 20 Q-13 12 -14 3 L-15 -13 Q-5 -13 0 -20Z';
  return g(ln(p,brass,1,'#102635')+ln('M0 -15L11 -10L10 4Q9 10 0 16Q-9 10 -10 4L-11 -10Z',brass,.6,'none',.6)+
      ln('M0 -11L2.6 -2L9 0L2.6 2L0 11L-2.6 2L-9 0L-2.6 -2Z',topaz,.65,light)+jewel(0,0,2.5,ink),x,y);
}
function topBar(){
  return gradientBox('topFog',0,0,412,136)+crest(35,46)+
    caps(63,32,'Round 1',11.7,topaz,'start',1.55)+jewel(140,28,2.4,brass)+
    caps(153,32,'Your turn',11.7,aqua,'start',1.55)+
    face(62,64,'Defeat the wolf',27.7)+
    circle(371,45,21,'#0a1423','#bc9b68',1,.94)+icon('pause',371,45,19,cream)+
    gradientBox('rule',22,84,373,1,.72)+jewel(21,84.5,2.55,brass);
}
// Each elliptical boundary stops behind the feet to keep the subjects grounded.
function ground(x,y,rx,ry,c,halo,lock){
  const stroke='M-'+rx+' 0a'+rx+' '+ry+' 0 0 0 '+(2*rx)+' 0';
  let v=el(0,4,rx+15,ry+12,'url(#'+halo+')','none',0,.45);
  v+=ln(stroke,'#080f16',5,'none',.42)+ln(stroke,c,5,'none',.2)+ln(stroke,c,1.35);
  v+=g(ln(stroke,c,.75,'none',.7),0,3.8);
  for(const k of [-1,1]){
    v+=jewel(k*rx,0,2,c);
    if(lock)v+=g(ln('M'+4*k+' -7L'+(-2*k)+' 0L'+4*k+' 7',warm,2),k*(rx+7),0);
  }
  v+=jewel(0,ry+1.6,4,ink,c,.85)+jewel(0,ry+1.6,1.65,c);
  return g(v,x,y);
}
function stage(mode){
  const cast=mode===3;
  let s=shade(0,0,w,h,navy)+plate(root+'bridge.png',0,48,412,618)+gradientBox('edge',0,48,412,618,.6);
  s+=ground(299,238,68,23,cast?topaz:'#ff9079','ruby',cast)+ground(121,442,78,31,aqua,'rim',false);
  s+=topBar();
  const name=cast?'Wolf  ·  15 ft':'Wolf';
  const width=cast?118:80;
  s+=g(cut(-width/2,0,width,26,5,'#190f19',cast?topaz:'#c18174',.85,.96)+
    center(0,17,name,14,'#fff5ee',650)+box(-width/2+5,23,width-10,3.5,'url(#hp)',1)+
    ln('M-4 31L0 35L4 31Z','#341d22',1,cast?topaz:'#ffa188'),302,105);
  if(mode!==0) s+=g(cut(-25,0,50,22,5,'#072331','#68cabc',.95)+center(0,15,'You',13,aqua,700)+ln('M-4 25L0 29L4 25Z',navy,.5,aqua),121,260);
  return s;
}
function bottom(){
  let s=gradientBox('status',0,708,412,90)+shade(0,708,412,1,'#917e5a')+gradientBox('line',0,708,412,1);
  const y=743;
  s+=circle(47,y,32,navy,brass,.85)+inset(photos[4],47,y,27.8)+jewel(47,y+31.5,4.35,ink,brass,.9)+jewel(47,y+31.5,2.1,topaz);
  s+=face(91,738,'Elara',21.5)+icon('heart',195,732,13,'#ff8979')+word(279,737,'16 / 20 HP',13.6,cream,600,'end');
  s+=box(91,745,188,8,'#050d16',3,1,'#574756',.65)+box(92,746,149,6,'url(#hp)',2);
  s+=cut(295,720,102,49,9,'#111d2c','#988360',1)+icon('time',313,744,16,brass)+center(355,749,'End turn',13.8,cream);
  s+=icon('feet',53,785,16,aqua)+word(68,790,'30 ft left',13.3,fog)+jewel(166,785,5,aqua)+word(178,790,'Action',13.3,fog)+jewel(267,785,5,'#b7b7ff')+word(279,790,'Bonus action',13.3,fog);
  s+=shade(0,805,412,87,'#091320')+shade(0,805,412,1,'#415064');
  for(const [i,[name,key]] of [['Move','feet'],['Actions','moves'],['Spells','bookstar'],['Items','bag'],['Ask DM','say']].entries()){
    const x=43+i*81.5,active=i===2;
    if(active)s+=gradientBox('active',x-41,805,82,80)+shade(x-40,805,80,2,topaz)+jewel(x,806,4,light);
    if(i)s+=shade(x-41,823,.65,43,'#364559');
    s+=icon(key,x,833,active?28:25,active?topaz:'#ded9cc',1.6)+center(x,865,name,14,active?topaz:cream,active?700:550);
  }
  return s;
}
function head(y){
  return g(icon('flare',28,0,19,topaz)+word(47,5,'Tap a spell to preview',15.1,cream,600)+
    word(371,5,'All spells',14.6,topaz,600,'end')+icon('arrow',386,0,15,topaz,2.1),0,y);
}
function ringMenu(){
  let s=gradientBox('wheelFog',0,231,412,477)+head(289);
  let wheel=circle(0,3,192,'url(#blackdrop)')+circle(0,0,179,'#050d19',brass,.7,.97)+circle(0,0,175,'url(#brushed)',bronze,2.1);
  for(let i=0;i<4;i++){
    const x=i%2?75:-75, y=i>=2?77:-77;
    wheel+=circle(x,y-10,83,'url(#spell'+i+')','none',1,.53);
  }
  wheel+=circle(0,0,168,'none','#b09463',.75,.87);
  for(let a=0;a<360;a+=3) wheel+=rotate(a,ln('M0 -173v'+(a%15===0?'4':'1.9'),brass,a%15===0?1:.55,'none',.79));
  for(let a=0;a<360;a+=90) wheel+=rotate(a,ln('M0 -166V-37','#050d18',3.5)+ln('M0 -166V-37',brass,.85,'none',.86)+
    ln('M0 -182L6 -173L0 -161L-6 -173Z',brass,.9,navy)+jewel(0,-173,3.4,topaz));
  for(let i=0;i<4;i++){
    const x=i%2?75:-75, y=i>=2?70:-75;
    const [name,cost,,,accent]=spells[i];
    wheel+=inset(photos[i],x,y-20,27,27,accent)+center(x,y+28,name,15,cream,660)+center(x,y+47,cost,13.3,accent,580);
  }
  wheel+=circle(0,0,39,'#060d16',brass,1)+circle(0,0,35,'url(#enamel)',brass,.65)+icon('close',0,-7,22,cream,2.2)+center(0,15,'Close',12.5,cream);
  return s+g(wheel,206,511);
}
function tray(y,handle){
  let s=gradientBox('stage',0,y-50,412,108,.72);
  s+=g(ln('M0 16L16 0H396L412 16V335H0Z',brass,.95,'url(#status)')+
     ln('M4 20L20 4H392L408 20',brass,.55,'none',.51),0,y);
  if(handle)s+=box(184,y+10,44,3,'#909dad',1.5);
  return s;
}
function actionBar(){
  let s=tray(515,false)+head(543);
  for(let i=0;i<4;i++){
    const x=59+i*98;
    const [name,cost,,,accent]=spells[i];
    s+=cut(x-46,566,92,130,8,'#0b1525','#44556b',.85)+
       el(x,608,44,42,'url(#spell'+i+')','none',0,.65)+
       inset(photos[i],x,604,27,7,accent);
    const halves=name.split(/ (?!.* )/);
    s+=center(x,653,halves[0],14.6)+center(x,669,halves[1],14.6)+center(x,687,cost,12.75,accent);
  }
  return s;
}
function spellList(){
  let s=tray(409,true)+head(446);
  for(let i=0;i<4;i++){
    const y=493+i*60;
    const [name,cost,effect,action,accent]=spells[i];
    s+=shade(19,y-30,374,.8,'#415065')+inset(photos[i],41,y,20,5,accent)+
      word(77,y-2,name,16.8,cream,670)+word(77,y+17,effect,13.4,fog,450)+
      word(366,y-3,cost,13.8,accent,630,'end')+word(366,y+16,action,13.3,fog,500,'end')+icon('arrow',386,y,16,brass,2.1);
  }
  return s;
}
function preview(){
  const aim='M172 290Q204 235 248 224';
  let s=ln(aim,navy,3.3,'none',.42)+ln(aim,'#ffe1a6',2.3,'none',1,'stroke-dasharray="1 7"')+
    ln('M241 220L251 223L244 231',topaz,1.6);
  s+=tray(506,false)+inset(photos[0],53,551,27,7,'#ffb56c')+
    caps(97,539,'Cantrip',11,topaz)+jewel(175,535,2.3,brass)+caps(188,539,'1 action',11,aqua)+
    face(96,571,'Fire Bolt',27)+
    icon('target',286,556,21,topaz)+word(305,561,'Wolf',16.7)+
    shade(22,592,368,.8,'#485465')+
    word(23,615,'1d10 fire damage on hit',16.3,cream,650)+word(389,615,'15 ft away',14.5,aqua,570,'end')+
    word(23,635,'Ranged spell attack',14.4,fog,480)+word(389,635,'Range 120 ft',14.4,fog,480,'end');
  s+=cut(19,647,118,49,8,'#111d2c','#8c9aab',.9)+center(78,677,'Cancel',16,cream,590)+
    cut(148,647,245,49,8,'url(#goldButton)','#ffe5aa',1)+cut(151,650,239,43,6,'none','#96662f',.65)+
    icon('flare',205,671,19,'#302013',1.85)+center(285,677,'Cast Fire Bolt',17,'#2a1c14',710);
  return s;
}
const studies=['01-wheel','02-bar','03-sheet','04-preview'];
const framed=(content,W,H,scale)=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+W*scale+'" height="'+H*scale+'" viewBox="0 0 '+W+' '+H+'"><defs>'+defs+'</defs>'+content+'</svg>');
async function comparison(images){
  begin(1320,1000);
  let s=shade(0,0,w,h,'#101927');
  const names=['Radial wheel','Action bar','Slide-up list'];
  for(let i=0;i<3;i++){
    const x=24+i*430;
    s+=face(x+4,50,names[i],26,cream)+
      caps(x+408,48,'0'+(i+1),13,brass,'end',2.3)+
      box(x-1,78,414,894,navy,1,1,'#806c53',1);
  }
  const back=await sharp(framed(s,w,h,2)).png().toBuffer();
  const parts=await Promise.all(images.slice(0,3).map(async (img,i)=>({input:await sharp(img).resize(824).png().toBuffer(),left:(24+i*430)*2,top:158})));
  const sheet=await sharp(back).composite(parts).png().toBuffer();
  if(!test)await sharp(sheet).toFile(out+'compare.png');
  await sharp(sheet).resize(1320).toFile(mini+'compare.png');
  if(!test) await sharp(sheet).resize(1620).png().toFile(out+'overview.png');
}
async function renders(){
  const source=sharp(root+'spells.png');
  const {width,height}=await source.metadata();
  const tile=width/2;
  if(width!==height||!Number.isInteger(tile))throw new Error('Expected 2 × 2 spell atlas');
  for(let i=0;i<4;i++){
    const buff=await source.clone().extract({left:(i%2)*tile+4,top:(i>>1)*tile+4,width:tile-8,height:tile-8}).resize(240).png().toBuffer();
    photos[i]=buff.toString('base64');
  }
  photos[4]=(await sharp(root+'elara.png').resize(240,240).png().toBuffer()).toString('base64');
  const imgs=[];
  for(const [i,menu] of [ringMenu,actionBar,spellList,preview].entries()){
    begin(412,892);assets();
    const s=stage(i)+menu()+bottom();
    const img=await sharp(framed(s,w,h,test?2:3)).png().toBuffer();
    if(!test)fs.writeFileSync(out+studies[i]+'.png',img);
    await sharp(img).resize(412).toFile(mini+studies[i]+'.png');
    imgs.push(img);
  }
  await comparison(imgs);
}
renders().catch(e=>{console.error(e);process.exitCode=1;});
