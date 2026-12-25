// Deterministic controls and lettering over the Blender plates.
// All coordinates are in a 360 by 800 design space (or 800 by 360).
const sharp=require('sharp'),fs=require('node:fs'),path=require('node:path');
const args=process.argv.slice(2), test=args.includes('--draft'), src=test?'draft':'views';
const gold='#e5bf80', warm='#ffe2a5', ivory='#fff3d8', soft='#c4d1d3', mint='#8af5da', dim='#97896d', ink='#111e28', muted='#a6b7bf', warn='#ff957f';
const ui='Adwaita Sans',serif='Liberation Serif', display='Cinzel';
let w,h,p,id=0,tag,defs,buf={};
const rgba=(s,a)=>'fill="'+s+'" opacity="'+a+'"';
const dark='url(#obsidian)', bronze='url(#foil)', light='url(#gold)', veil='url(#veil)';
function gradient(name,colors,horiz=false){
  return '<linearGradient id="'+name+'" x2="'+(horiz?1:0)+'" y2="'+(horiz?0:1)+'">'+colors.map(([o,c,a=1])=>'<stop offset="'+o+'" stop-color="'+c+'" stop-opacity="'+a+'"/>').join('')+'</linearGradient>'
}
function begin(x,y){
  id=0;w=x;h=y;p=w<h;tag=p?'p':'l';
  defs=gradient('obsidian',[[0,'#213541'],[.38,'#14242e'],[1,'#08141e']])+gradient('foil',[[0,'#faf2bf'],[.42,'#bf9254'],[.7,'#7f542d'],[1,'#ebc687']])+gradient('gold',[[0,'#ffe8af'],[.46,'#f4cd82'],[1,'#dc9f53']])+gradient('veil',[[0,'#0a1a24',0],[.38,'#091621',.72],[1,'#050c15',.97]])+gradient('copper',[[0,'#ffb35a'],[1,'#7c3424']])+gradient('teal',[[0,'#6bd0b8'],[1,'#398895']])+gradient('night',[[0,'#050b15',.97],[1,'#050a10',0]])+gradient('line',[[0,gold,0],[.5,gold,1],[1,gold,0]],true)+gradient('rule',[[0,gold,.8],[1,gold,0]],true)+gradient('shade',[[0,'#07121e',0],[.32,'#08141f',.93],[1,'#07121c',1]],true)+gradient('dialog',[[0,'#08111c',0],[.25,'#101e2a',.985],[1,'#08141d']])+gradient('red',[[0,'#f89375'],[1,'#a83432']])+
  '<radialGradient id="edge"><stop offset="40%" stop-color="#030a17" stop-opacity="0"/><stop offset="100%" stop-color="#030a17" stop-opacity=".41"/></radialGradient>'+
  '<radialGradient id="flame"><stop stop-color="#ffde86" stop-opacity=".42"/><stop offset=".25" stop-color="#ffb452" stop-opacity=".19"/><stop offset="1" stop-color="#ff821a" stop-opacity="0"/></radialGradient>'+
  '<radialGradient id="halo"><stop stop-color="#81ffec" stop-opacity=".58"/><stop offset="1" stop-color="#45efce" stop-opacity="0"/></radialGradient>'+
  '<radialGradient id="gem"><stop stop-color="#45636c"/><stop offset="1" stop-color="#172834"/></radialGradient>';
}
const g=(s,x=0,y=0,a=1,extra='')=>'<g transform="translate('+x+' '+y+')" opacity="'+a+'" '+extra+'>'+s+'</g>';
const circle=(x,y,r,fill,st='none',sw=1,a=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" '+rgba(fill,a)+' stroke="'+st+'" stroke-width="'+sw+'"/>';
const el=(x,y,rx,ry,c,st='none',sw=1,a=1)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" '+rgba(c,a)+' stroke="'+st+'" stroke-width="'+sw+'"/>';
const box=(x,y,w,h,c,r=0,a=1,st='none',sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" '+rgba(c,a)+' stroke="'+st+'" stroke-width="'+sw+'"/>';
const ln=(d,st=gold,sw=1,c='none',a=1,extra='')=>'<path d="'+d+'" stroke="'+st+'" stroke-width="'+sw+'" '+rgba(c,a)+' stroke-linecap="round" stroke-linejoin="round" '+extra+'/>';
const jewel=(x,y,r,c=gold,st='none',sw=1)=>ln('M'+x+' '+(y-r)+'l'+r+' '+r+' -'+r+' '+r+' -'+r+' -'+r+'Z',st,sw,c);
const label=(x,y,str,sz=14,col=ivory,align='start',weight=500,face=ui,spacing=0,extra='')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+align+'" font-family="'+face+'" font-weight="'+weight+'" font-size="'+sz+'" fill="'+col+'" letter-spacing="'+spacing+'" '+extra+'>'+str+'</text>';
const caps=(x,y,str,sz=10,col=gold,anchor='start',spacing=1.7)=>label(x,y,str.toUpperCase(),sz,col,anchor,700,ui,spacing);
const title=(x,y,str,sz=22,col=ivory,anchor='start')=>label(x,y,str,sz,col,anchor,600,display,.28);
const cut=(x,y,W,H,r=6,c=dark,s=bronze,sw=1,opacity=1)=>g(ln('M0 '+r+'L'+r+' 0H'+(W-r)+'L'+W+' '+r+'V'+(H-r)+'L'+(W-r)+' '+H+'H'+r+'L0 '+(H-r)+'Z',s,sw,c),x,y,opacity);
function plate(name,x=0,y=0,width=w,height=h,attr=''){
 let key=name.includes('/')?name:src+'/'+name+'.png';
 let data=buf[key]??(buf[key]=fs.readFileSync(key).toString('base64'));
 return '<image x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" preserveAspectRatio="xMidYMid slice" xlink:href="data:image/png;base64,'+data+'" '+attr+'/>';
}
function badge(name,x,y,r,edge=gold){
 let ref='portrait'+(++id);
 defs+='<clipPath id="'+ref+'">'+circle(x,y,r-1.6,'white')+'</clipPath>';
 return circle(x,y+1,r+2,'#040a12','none',1,.76)+circle(x,y,r,'url(#gem)',edge,1.75)+plate(name,x-r-1,y-r-1,r*2+2,r*2+2,'clip-path="url(#'+ref+')"')+circle(x,y,r-2,'none',edge,.5,.65);
}
const icons={
  map:'M2 5L8 2l8 3 6-3v17l-6 3-8-3-6 3z M8 2v17 M16 5v17 M4 14l2-3m4-1 3 1m5-1 2-3',
  pause:'M8 5v14M16 5v14',
  journal:'M11.9 6C9 3 5 3 1.8 4v15c3-1 6.8-1 10.2 1.7C15 18 19 18 22 19V4c-4-1-7 0-10 2v14 M15.8 3.9V12l1.7-1.7 1.6 1V3.5M5 8l4 1M5 11l4 1',
  bag:'M8 7V4q4-4 8 0v3M5 9c-2 1-3 9-1 11s14 2 16 0c2-2 1-10-1-11 M6 6h12q3 0 3 4v2l-7 3M3 12v-2q0-4 3-4M3 12l7 3M10 13h4v4h-4z M7 16v4m10-4v4',
  say:'M19.5 11Q21 2 11 2 1 2 1 9q0 4 4 6l-1 4 5-3 3 .1 M14 18q-3-1-3-4 0-4 6-4t6 4q0 2-2 3.5l1 3.5-4-2h-1.5M6 8h7',
  mic:'M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM4.5 10v1a7.5 7.5 0 0 0 15 0v-1M12 19v3M8 22h8',
  voice:'M3 10v4m4-9v14M12 2v20m5-15v10m4-7v4',
  arrow:'M8 5l7 7-7 7',
  back:'M20 12H4m7-7-7 7 7 7',
  skip:'M4 6l7 6-7 6zm9 0 7 6-7 6z',
  close:'M6 6l12 12M18 6 6 18',
  pen:'M5 18Q4 5 21 2l-1 7-5 3h3q-4 5-12 6L2 22M6 18 15 9',
  pin:'M19 9.2C19 14 12 22 12 22S5 14 5 9.2a7 7 0 1 1 14 0M14.5 9.2a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  route:'M5 16a3 3 0 1 1-.01 0M19 2a3 3 0 1 1-.01 0M8 19h9c5 0 5-7 0-7H7c-5 0-5-7 0-7h4',
  undo:'M3 10h11q7 0 7 6t-7 6h-2M9 4l-6 6 6 6',
  plus:'M12 4v16M4 12h16',
  check:'M3 12l6 6L21 5',
  target:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 1v5m0 12v5M1 12h5m12 0h5M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  flag:'M5 22V3q4-2 8 0t8 0v11q-4 2-8 0t-8 0',
  gate:'M2 21V3h3v3h3V3h2v6h4V3h2v3h3V3h3v18h-7v-5q-3-5-6 0v5zM5 10h1m12 0h1',
  people:'M8 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8M1 21q0-7 7-7t7 7M15 5c5 0 5 7 0 7M17 14q5 0 5 6',
  moon:'M21 14A9.4 9.4 0 0 1 10 3 9.2 9.2 0 1 0 21 14ZM18 3v6M15 6h6',
  bell:'M5 13q0-9 7-9t7 9l2 4H3l2-4M10 20q2 4 4 0M11 3V2h2v1',
  zoom:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6M7 12h10M12 7v10',
  square:'M3 3h18v18H3zM3 12h18M12 3v18',
  hex:'M12 1.5l9.2 5.3v10.4L12 22.5l-9.2-5.3V6.8zM3 7l9 5 9-5M12 12v10',
  heart:'M12 21 3 12C-3 4 8-1 12 7c4-8 15-3 9 5z'
};
function icon(n,x,y,s=22,c=gold,t=1.65){
  return '<g transform="translate('+(x-s/2)+' '+(y-s/2)+') scale('+(s/24)+')">'+ln(icons[n],c,n=='pause'?3.25:t,n=='heart'?c:'none')+'</g>';
}
function button(n,x,y,r=22,hot=false){
 return circle(x,y+2,r+1,'#050b13','none',1,.6)+circle(x,y,r,hot?light:dark,bronze,1.4)+circle(x,y,r-3,'none',hot?'#926537':gold,.7,.52)+icon(n,x,y,r*1.04,hot?ink:warm);
}
const divider=(x,y,z)=>box(x-z/2,y,z,.9,'url(#line)')+jewel(x,y+.42,4,ink,gold,.9)+jewel(x,y+.42,1.6,warm);
function mainBtn(x,y,z,n,c){
 return cut(x,y+2,z,50,8,'#000813','none',0,.7)+cut(x,y,z,50,8,light,warm,1.2)+cut(x+3,y+3,z-6,44,6,'none','#825327',.85)+icon(c,x+z/2-31,y+25,22,'#341e16',1.8)+title(x+z/2+14,y+31,n,17,'#331d16','middle');
}
function nameFlag(x,y){
 return g(ln('M-42 -26h84l5 5v16l-5 5H5L0 6 -5 0H-42l-5-5v-16z',gold,.95,'#101c28',.97)+icon('say',-27,-12.8,16,warm)+label(8,-8.2,'Mara',13.4,ivory,'middle',600),x,y);
}
function life(x,y){
 return g(cut(3,-16,110,32,5,'#08121f','#8b754e',.8,.92)+icon('heart',35,-4,10.5,'#ed866c')+label(48,0,'18 / 22',12,ivory,'start',650)+box(30,5,73,4,'#503c3b',1)+box(30,5,60,4,'url(#red)',1)+badge('hero',0,0,23)+jewel(0,23,3.1,gold),x,y);
}
function pad(x,y){
 let s=circle(0,0,58,'#030c1b',ivory,1,.47)+circle(0,0,50,'none',ivory,1,.24);
 for(let a=0;a<360;a+=90) s+=g(ln("M-5 -46L0 -51L5 -46",ivory,1.6),0,0,.85).replace("translate(0 0)","rotate("+a+")");
 return g(s+circle(0,0,28,dark,warm,1.3,.94)+circle(0,0,24,'none',gold,.68,.7)+jewel(0,0,10,'none',gold,1)+jewel(0,0,4,gold),x,y);
}
function travel(x1,y1,x2,y2){
 let d='M'+x1+' '+y1+' Q'+(x2-12)+' '+(y1-30)+' '+x2+' '+y2;
 return ln(d,ink,4,'none',.37,'stroke-dasharray=".1 11"')+ln(d,'#bcffef',3,'none',.97,'stroke-dasharray=".1 11"')+
 el(x2,y2,31,17,'url(#halo)')+el(x2,y2,16,8,'#163643',mint,1.8,.84)+el(x2,y2,22,11,'none',mint,.72,.74)+
 g(ln('M-7 -19 L0 -10 7 -19 0 -26Z','#0e3f3d',1,mint)+jewel(0,-18.7,2.8,'#256261'),x2,y2);
}
function walk(stick){
 let v=JSON.parse(fs.readFileSync(src+'/walk-'+tag+'.json'));
 const [mx,my]=[v.baker[0]*w, v.baker[1]*h-10];
 let s=plate('walk-'+tag)+box(0,0,w,h,'url(#edge)',0,.54)+box(0,0,w,p?137:86,'url(#night)',0,.95)+box(0,h-(p?181:113),w,p?181:113,veil);
 const glows=p?[[58,417],[324,209],[38,207],[210,170]]:[[277,167],[580,240],[520,92],[256,72]];
 for(let [x,y] of glows)s+=circle(x,y,46,'url(#flame)','none',1,.52);
 const cy=p?51:35;
 s+=caps(w/2,cy-7,'Briarwick',9.5,warm,'middle',2.6)+title(w/2,cy+18,'Bell Lane',22,ivory,'middle')+divider(w/2,cy+26,166);
 s+=button('pause',w-38,cy,21)+button('map',38,cy,21)+life(p?37:99,p?116:cy);
 s+=nameFlag(mx,my);
 if(stick)s+=pad(p?83:103,p?609:213);
 else s+=travel(p?136:354,p?404:194,p?109:327,p?305:122);
 const cy2=h-(p?59:48);
 s+=button('journal',p?41:53,cy2,23)+button('bag',p?99:111,cy2,23)+jewel(p?57:69,cy2-16,4,mint,ink,.9);
 s+=mainBtn(w-160,cy2-25,138,'Talk','say')+button('mic',w-(p?47:52),cy2-64,22);
 return s;
}
function reply(x,y,z,msg){
 return cut(x,y,z,48,5,'#21333f','#756c54',.85)+jewel(x+19,y+24,4.4,'none',gold,1.1)+label(x+34,y+29,msg,14.5,ivory,'start',520)+icon('arrow',x+z-20,y+24,15,gold);
}
function speak(x,y,z){
 return cut(x,y,z-60,48,6,'#08151f','#586870',.9)+icon('pen',x+23,y+24,20,warm)+label(x+42,y+29,'Write a reply…',14,soft)+button('mic',x+z-24,y+24,24,true);
}
function talk(){
 let s=plate('talk-'+tag)+box(0,0,w,h,'url(#edge)',0,.44)+box(0,0,w,81,'url(#night)',0,.52);
 s+=button('back',p?37:40,p?53:38,22);
 s+=p?box(0,320,w,480,'url(#dialog)'):box(248,0,552,h,'url(#shade)');
 let x=p?21:406,y=p?412:35,z=w-x-(p?21:32);
 s+=caps(x,y,'Baker',10.5,gold)+title(x,y+29,'Mara Vale',24)+button('voice',x+z-22,y+11,21);
 s+=box(x,y+43,z,.9,'url(#rule)')+jewel(x+2,y+43,2.6,gold);
 s+=label(x,y+71,'“I left the gate unlatched for my boy.',18.5,ivory,'start',400,serif)+label(x,y+95,'Then I heard the wolves.”',18.5,ivory,'start',400,serif);
 let ry=p?572:151;
 s+=reply(x,ry,z,'When did he leave?')+reply(x,ry+57,z,'I’ll go look for him.')+speak(x,ry+(p?130:121),z);
 if(p)s+=divider(180,546,145);
 return s;
}
function turn(x,y){
 return g(cut(2,-20,137,40,5,dark,'#91805d',1)+badge('hero',0,0,25,mint)+caps(33,-4,'Round  2',9.5,gold)+label(33,13,'Your turn',15,ivory,'start',650)+icon('arrow',118,1,15,muted)+badge('wolf',150,0,19,'#e58569'),x,y);
}
function cost(x,y,z,n){
 let count=8,dx=(z+4)/count;
 let s=caps(x,y,'Movement',10,gold)+label(x+z,y,n+' steps',14,ivory,'end',650);
 for(let k=0;k<count;k++)s+=cut(x+k*dx,y+11,dx-4,7,1.8,k<n?mint:'#243d47',k<n?'#c3fdee':'#5b767b',.55);
 return s+label(x,y+40,(8-n)+' left after moving',13.5,soft);
}
function routePanel(x,y,z,n){
 let s='';
 if(p)s+=box(0,y-102,w,h-y+102,'url(#dialog)')+divider(180,y-10,268);
 else s+=cut(x-14,y-18,z+28,277,10,'#091721','#b19461',1,.96);
 s+=title(x,y+22,'Plan move',p?23:20)+cost(x,y+54,z,n);
 if(p){
   s+=cut(x,y+116,125,48,6,dark,'#85775c',1)+icon('pin',x+22,y+24+116,20,gold)+label(x+39,y+145,'Waypoint',14,ivory,'start',550)+button('undo',x+156,y+140,22)+mainBtn(x+192,y+115,z-192,'Move','check');
 }else{
   s+=cut(x,y+117,124,46,6,dark,'#85775c',1)+icon('pin',x+22,y+140,20,gold)+label(x+38,y+145,'Waypoint',14,ivory,'start',550)+button('undo',x+158,y+140,22)+mainBtn(x,y+187,z,'Move','check');
 }
 return s;
}
function board(hex){
 let v=JSON.parse(fs.readFileSync(src+'/board-'+tag+'.json'));
 const cx=w*v.origin[0], cy=h*v.origin[1],side=w*(v.x[0]-v.origin[0]),dy=h*(v.origin[1]-v.y[1]);
 function pt(a,b){return [cx+a*side,cy-b*dy]}
 // All points reference the actual Blender floor projection. Equal cost per edge.
 function poly(a,b){
  const corners=hex?[[0,2/3],[.5,1/3],[.5,-1/3],[0,-2/3],[-.5,-1/3],[-.5,1/3]]:[[-.5,.5],[.5,.5],[.5,-.5],[-.5,-.5]];
  return 'M'+corners.map(([x,y])=>pt(a+x,b+y).join(' ')).join('L')+'Z';
 }
 const route=hex?[[-1,-2],[-1.5,-1],[-1,0],[-.5,1],[0,2],[1,2]]:[[-1,-2],[-1,-1],[-1,0],[-1,1],[-1,2],[0,2],[1,2]],num=route.length-1;
 let s=plate('board-'+tag)+box(0,0,w,h,'#0a1928',0,.35),grid='';
 for(let r=-6;r<=6;r++) for(let q=-3;q<=3;q++){
   let a=hex&&r%2!==0?q+.5:q;
   if(Math.abs(a)>3.01)continue;
   let f=poly(a,r);
   let k=route.findIndex(([u,b])=>u===a&&b===r);
   grid+=ln(f,'#dee7f0',.9,'none',.32);
   if(k>=0)grid+=ln(f,'#a1fff1',1.1,k===num?'#317f79':'#175558',.81);
   if(a===1&&r===0)grid+=ln(f,'#ffa288',1.5,'#88362f',.88);
 }
 s+=grid;
 let pts=route.map(([a,b])=>pt(a,b)),line='M'+pts.map(q=>q.join(' ')).join('L');
 s+=ln(line,'#092429',6,'none',.66)+ln(line,mint,3.4);
 pts.forEach(([x,y],i)=>{
   if(i===num)s+=circle(x,y,33,'url(#halo)')+circle(x,y,14,'#144852',ivory,1.8)+jewel(x,y,7.5,mint)+jewel(x,y,3,'#124544');
   else if(i>0)s+=circle(x,y,4.35,mint,'#0a3437',1.2)+circle(x,y,2,'#194849');
 });
 let [sx,sy]=pts[0],[ax,ay]=pts.at(-1),[tx,ty]=pt(1,0);
 s+=circle(sx,sy,22,'#064549',mint,1.7,.95)+el(tx,ty,26,20,'#762f29',warn,1.45,.91);
 s+=plate('pieces-'+tag);
 s+=box(0,0,w,h,'url(#edge)',0,.9)+box(0,0,w,p?185:91,'url(#night)');
 s+=g(cut(-38,-14,76,25,5,'#05272b',mint,1)+label(0,3,num+' steps',12.4,mint,'middle',650),ax,ay-42);
 s+=g(cut(-33,0,66,22,4,'#251b20','#e08464',1)+label(0,15,'Wolf',12.3,ivory,'middle',650),tx+2,ty+28);
 s+=turn(p?41:54,p?59:42);
 if(p)s+=button('pause',322,57,22)+button('zoom',321,116)+button('target',321,169);
 else s+=button('pause',51,154,22)+button('zoom',51,219)+button('target',51,276);
 let labelX=p?20:68,labelY=p?123:104;
 s+=cut(labelX-4,labelY-19,hex?96:121,29,4,'#0c1c28','none',.6,.87)+icon(hex?'hex':'square',labelX+11,labelY-5,15,gold)+caps(labelX+25,labelY-1,hex?'Hex grid':'Square grid',9.7,ivory,'start',1.1);
 s+=p?routePanel(18,587,324,num):routePanel(583,74,181,num);
 return s;
}
function leadpic(x,y,z,t){
 let ref='gateArt'+(++id);
 defs+='<clipPath id="'+ref+'">'+box(x,y,z,t,'white',8)+'</clipPath>';
 let s=g(plate('walk-p',x,y-z*.161,z,z*800/360)+box(x,y,z,t,veil),0,0,1,'clip-path="url(#'+ref+')"');
 return s+cut(x,y,z,t,8,'none',bronze,.85)+icon('bell',x+22,y+t-52,17,warm)+caps(x+37,y+t-48,'Active lead',10,warm)+title(x+16,y+t-15,'The open gate',21.3);
}
function journal(){
 let s=box(0,0,w,h,dark)+box(0,0,w,h,'url(#edge)',0,.76);
 let hy=p?52:39,m=p?180:187;
 s+=button('back',p?38:49,hy,21)+title(m,hy+8,'Journal',24,ivory,'middle');
 s+=divider(m,hy+19,146);
 let tx=p?22:35, ty=p?115:93;
 ['Leads','People','Notes'].forEach((v,i)=>{s+=label(tx+51+i*105,ty,v,14.4,i?soft:warm,'middle',i?470:680);});
 s+=box(tx,ty+14,315,.8,'#516068')+box(tx+5,ty+13.5,92,1.6,warm)+jewel(tx+51,ty+14.3,4.2,ink,warm,1);
 s+=leadpic(p?20:35,p?155:126,320,p?181:149);
 let x=p?22:400,y=p?368:38;
 s+=icon('pin',p?31:50,p?364:304,17.5,mint)+label(p?47:66,p?369:309,'Bell Lane, Briarwick',14,soft);
 if(p)y+=38;
 s+=caps(x,y,'My promise',10.4,gold)+label(x,y+30,'I told Mara I’d look for her son.',18.4,ivory,'start',400,serif)+label(x,y+54,'She heard wolves near the gate.',18.4,ivory,'start',400,serif);
 const dy=p?101:95;
 s+=caps(x,y+dy,'Next step',10.4,gold)+jewel(x+6,y+dy+23,5.4,'none',mint,1.25)+label(x+21,y+dy+28,'Look for tracks outside the gate.',14.7,ivory);
 let row=p?621:222,z=p?316:358;
 s+=box(x,row-40,z,.8,'url(#rule)')+badge('baker',x+24,row,23)+label(x+62,row-3,'Mara Vale',16,ivory,'start',650)+label(x+62,row+16,'Baker  ·  Bell Lane',13.6,soft)+icon('arrow',x+z-11,row,19,gold);
 let bx=p?21:400,by=p?695:274;
 s+=cut(bx,by,z,49,6,dark,bronze,1)+icon('map',bx+z/2-57,by+24.5,20,warm)+label(bx+z/2+14,by+30,'Show on map',15.1,warm,'middle',620);
 return s;
}
// Review plates use the same controls and actual exported screens.
function heading(wd,ht,head,txt){
 begin(wd,ht);
 return box(0,0,w,h,dark)+box(0,0,w,h,'url(#edge)',0,.8)+
    title(46,66,head,34)+caps(w-46,61,txt,13,gold,'end',2.8)+box(46,91,w-92,1,'#6d6354')+jewel(46,91,3.8,warm)+jewel(w-46,91,3.8,warm);
}
async function sheets(){
 const samples=['01-walk','02-talk','03-squares','04-hexes','05-journal','06-stick'];
 const labels=['Tap to walk','Conversation','Square grid','Hex grid','Journal','Thumbstick'];
 let s=heading(1236,978,'Briarwick','Phone concepts    /    Portrait');
 for(let i=0;i<3;i++){
  const x=46+i*392;
  s+=label(x,130,'0'+(i+1),15,gold,'start',650)+label(x+34,130,labels[i],19,ivory,'start',570);
  s+=box(x-1,149,362,802,'#9e8458',2)+plate('renders/portrait/'+samples[i]+'.png',x,150,360,800);
 }
 await png(s,'Overview.png',w,h,1.5);
 s=heading(1724,974,'Briarwick','Movement options    /    Landscape');
 [0,5,2,3].forEach((i,j)=>{
  let x=46+832*(j%2),y=150+418*Math.floor(j/2);
  s+=label(x,y-17,j<2?'WALK':'PLAN',14,gold,'start',670,ui,1.6)+label(x+70,y-17,labels[i],21,ivory,'start',580);
  s+=box(x-1,y-1,802,362,'#9e8458',2)+plate('renders/landscape/'+samples[i]+'.png',x,y,800,360);
 });
 await png(s,'Movement.png',w,h,1.25);
 s=heading(1104,912,'Briarwick','Touch controls    /    Study 01');
 function row(i,a,b,content){
   const y=126+i*125;
   return caps(50,y+9,'0'+(i+1),12,gold)+label(88,y+11,a,20,ivory,'start',640)+label(88,y+41,b,15,soft)+
   g(content,540,y+23)+box(49,y+85,1006,.8,'#3e4c52');
 }
 s+=row(0,'Travel','Tap a destination or steer with the left thumb.',
     travel(42,17,119,5)+label(246,6,'or',17,soft,'middle',430,serif,0,'font-style="italic"')+g('<g transform="scale(.88)">'+pad(0,0)+'</g>',393,0));
 s+=row(1,'Explore','Keep the street clear between the two thumbs.',
     life(44,0)+button('map',224,0)+button('journal',300,0)+button('bag',376,0)+button('pause',452,0));
 s+=row(2,'Meet a local','The marker identifies who will answer.',
     nameFlag(81,12)+icon('arrow',234,0,21,dim)+mainBtn(318,-25,146,'Talk','say'));
 s+=row(3,'Reply','Choose a line, type your own or use the mic.',
     speak(19,-24,355)+button('voice',443,0,23));
 s+=row(4,'Preview the route','See the active turn and the cost before moving.',
     turn(47,0)+cost(277,-18,192,6));
 s+=row(5,'Make a move','Adjust the path, undo a change or commit.',
     cut(21,-24,140,48,6,dark,'#85775c')+icon('pin',45,0,20,gold)+label(67,5,'Waypoint',15,ivory,'start',550)+button('undo',226,0,22)+mainBtn(319,-25,147,'Move','check'));
 await png(s,'Controls.png',w,h,2);
 for(const f of ['Overview','Movement','Controls'])await sharp(f+'.png').resize(870).toFile('draft/minis/'+f+'.png');
}
