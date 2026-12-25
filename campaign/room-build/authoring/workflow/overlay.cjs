'use strict';
const {pin} = require('./review.cjs');
const {unitsPerSquare:step} = require('../../placement/coordinates.cjs');

// Desktop review artifact only. Deliberately shows the entire supplied room.
// Never send an overlay to a player or use its regions as object footprints.
const ink='#193737', muted='#526868', sand='#faf8f1', paper='#fffef9';
const green='#176858', blue='#245667', red='#a43f34', gold='#986019';
const esc = s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const trim = (s,n)=>s.length>n ? s.slice(0,n-1)+'…' : s;
function overlay(report,outline) {
  if (report.pins.outline!==pin(outline) || report.pins.file!==pin(report.file))
    throw new Error('Mismatched review inputs');
  const {account,queue,contacts,mandatory} = report;
  const issues = new Set(queue.map(q=>q.id));
  const marks = new Map(report.file.objects.map(m=>[m.id,m]));
  const held = queue.length>0;
  const h = Math.max(690,218+account.length*65)+ (held ? 47+queue.length*29 : 0);
  const s = Math.min(485/outline.width,395/outline.depth);
  const left = 293-outline.width*s/2, top = 352-outline.depth*s/2;
  const xy = ([x,y])=>[left+x*s,top+y*s];
  const buf = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1140" height="'+h+'" viewBox="0 0 1140 '+h+'">',
    '<title>Room review · '+esc(report.room)+'</title>',
    '<desc>Search areas, review numbers and source disagreements in local half feet. No exact positions.</desc>',
    '<rect width="100%" height="100%" fill="'+sand+'"/>',
    '<g font-family="DejaVu Sans, sans-serif">'
  ];
  const push = item=>buf.push(item);
  const text=(x,y,value,size=14,color=ink,bold=false,anchor='start')=>
    push(`<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" font-weight="${bold?700:400}" fill="${color}">${esc(value)}</text>`);
  const rect=(x,y,w,d,color,r=0)=>push(`<rect x="${x}" y="${y}" width="${w}" height="${d}" fill="${color}" rx="${r}"/>`);
  const line=(a,b,color,width=1)=>push(`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${color}" stroke-width="${width}"/>`);
  const paths=outline.loops.map(loop=>'M'+loop.map(p=>xy(p).join(',')).join('L')+'Z').join('');
  rect(0,0,1140,96,ink);
  text(36,32,'ROOM REVIEW    /    V1',13,'#a6d9ca',true);
  text(35,73,trim(report.room,28),30,paper,true);
  text(607,57,mandatory.present+' of '+mandatory.total+' required markers present',16,paper);
  rect(912,26,192,44,held?'#ffcbad':'#bce8d3',6);
  text(1008,54,held?'HELD  ·  '+queue.length+' OPEN':'CANDIDATE',15,ink,true,'middle');
  text(36,130,'SEARCH AREAS',13,green,true);
  text(546,130,'N ↑     E →',14,ink,true,'end');
  text(603,130,'MARKERS    /    SOURCE AND SUPPORT',13,green,true);
  push(`<path d="${paths}" fill="${paper}" fill-rule="evenodd"/>`);
  const spacing = step*Math.max(1,Math.ceil(32/(step*s)));
  for (let x=0;x<=outline.width;x+=spacing) {
    const a=xy([x,0]);
    line(a,xy([x,outline.depth]),'#d8dfd8');
    text(a[0],top-9,x,11,muted,false,'middle');
  }
  for (let y=0;y<=outline.depth;y+=spacing) {
    const a=xy([0,y]);
    line(a,xy([outline.width,y]),'#d8dfd8');
    text(left-10,a[1]+4,y,11,muted,false,'end');
  }
  function region([x,y,w,d],color,dash=false) {
    const [u,v]=xy([x,y]), inset=Math.min(color===gold ? 10 : 4,w*s/5,d*s/5);
    push(`<rect x="${u+inset}" y="${v+inset}" width="${w*s-inset*2}" height="${d*s-inset*2}" rx="3" stroke="${color}" stroke-width="2.5" stroke-dasharray="${dash?'7 4':'none'}" fill="${color}" fill-opacity="${dash?0.04:0.12}"/>`);
  }
  const labels=[], taken=[];
  for (const [i,item] of account.entries()) {
    const m=marks.get(item.id), n=String(i+1).padStart(2,'0'), y=150+i*65;
    const color=issues.has(item.id) ? red : m?.certainty==='artistic' ? gold : m ? blue : muted;
    if (m) {
      const [x,v,w,d]=m.region;
      const art=m.certainty==='artistic';
      region(m.region,art ? gold : color,art);
      // Offset coincident labels within the same broad search area.
      const point = xy([x+w/2,v+d/2]);
      for (let k=1;k<=account.length && taken.some(p=>Math.abs(p[0]-point[0])<33 &&
          Math.abs(p[1]-point[1])<31);k++)
        point[0]=left+(x+w/2)*s + (k%2===1 ? 1 : -1)*Math.ceil(k/2)*35;
      taken.push(point);
      labels.push({point,n,color});
    }
    rect(602,y,504,57,paper,6);
    rect(612,y+10,38,36,color,5);
    text(631,y+34,n,15,paper,true,'middle');
    text(662,y+22,trim(item.id,24),16,ink,true);
    text(1094,y+21,m ? m.certainty : 'absent',13,color,true,'end');
    const support = m ? typeof m.support==='string' ? m.support : 'on '+m.support.parent : 'no marker';
    const detail = item.kind+'  /  '+support+'  /  '+(m?.source || item.refs[0])+
      (item.required?'  /  required':'  /  optional');
    text(662,y+43,trim(detail,55),13,muted);
  }
  for (const q of queue) for (const c of q.alternatives||[]) {
    if (String(marks.get(q.id)?.region)!==String(c.region)) region(c.region,red,true);
  }
  push(`<path d="${paths}" fill="none" stroke="${ink}" stroke-width="3"/>`);
  for (const [a,b] of outline.internal||[]) line(xy(a),xy(b),ink,3);
  for (const c of contacts) line(...c.edge.map(xy),'#0e9c86',7);
  for (const {point:[x,y],n,color} of labels) {
    rect(x-15,y-14,30,28,color,5);
    text(x,y+5,n,14,paper,true,'middle');
  }
  text(36,588,'Local half feet    /    One square = 10 units',14,muted);
  text(36,612,'Solid outline · sourced',14,blue,true);
  text(243,612,'Dashed amber · artistic choice',14,gold,true);
  if (contacts.length) text(36,637,'Teal edge · surveyed contact only',14,green,true);
  if (held) {
    const start = h-queue.length*29-70;
    text(36,start,'REVIEW QUEUE    /    RED DASHES SHOW OTHER SOURCE REGIONS',13,red,true);
    for (const [i,q] of queue.entries()) {
      const y=start+29+i*29;
      text(36,y,trim(q.id,22),15,ink,true);
      text(280,y,q.code+' · '+q.field,14,red);
      text(639,y,trim(q.refs.join('  /  '),54),14,muted);
    }
  }
  line([36,h-40],[1105,h-40],'#d0d6cb');
  text(36,h-15,'Desktop review only     /     Search regions do not establish positions, visibility or access.',13,muted);
  text(1104,h-15,report.pins.file.slice(0,12),13,muted,false,'end');
  return buf.join('\n')+'\n</g></svg>\n';
}
module.exports = {overlay};
