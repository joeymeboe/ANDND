'use strict';
const {readingOrder}=require('./native.cjs');
const {hash}=require('./source.cjs');
const label=/^(?:#{1,6}\s*)?(?:steps?|instructions?|procedures?|directions|sequence|options|results?|events?|choices?|actions?|list|order of play|random encounters?)\s*:?$/i;
const tableLabel=/^(?:#{1,6}\s*)?(?:(?:random|roll|table)\b.*|.{0,60}\btable\s*:?|(?:\d*d(?:\d+|%|\?|X)\b|d[%?]).*|.{0,60}\(\d*d[\w%?]+\)\s*:?)$/i;
const numbered=/^(\d+)([.):])\s*(.*)$/;
const face=/^(\d+)(?:\s*[-–—]\s*(\d+))?(?:[.):]\s*|\s+)(\S.*)$/;
const hazard=/\b(?:DC\s*\d+|\d*d\d+|saves?|saving throw|damage|hit points?|hp|traps?|poison\w*|attacks?|checks?|unless|when|if|gains?|loses?|grants?|receives?|suffers?|takes? \d+|die[sd]?|kills?|falls?|spawns?|encounters?|ammo|ammunition|treasure)\b/i;
const same=(a,b)=>b&&a.doc===b.doc&&a.page===b.page&&a.column===b.column;
function wrap(prev,s){
  return same(prev,s)&&s.kind==='prose'&&!s.schema&&
    (s.column?s.box[1]-prev.box[3]<(prev.box[3]-prev.box[1]):s.line===prev.line+1)&&
    !/[.!?]$/.test(prev.text.trim())&&!/^(?:\d|#|\w+\s*:)/.test(s.text.trim())&&
    !label.test(s.text.trim())&&!tableLabel.test(s.text.trim())&&
    (/^\p{Ll}/u.test(s.text.trim())||/^\s+\S/.test(s.text));
}
function apply(d){
  const lines=readingOrder(d.spans),byId=new Map(lines.map(s=>[s.id,s]));
  const tables=new Map(d.candidates.filter(c=>c.kind==='table').map(c=>[c.refs[0],c]));
  const ambiguous=new Map(d.issues.filter(q=>q.reason==='Identify numbered row').map(q=>[q.refs[0],q]));
  const coverage='Check missing or repeated die faces';
  function finish(c,rows){
    for(const id of c.refs)byId.get(id).schema=c.id;
    for(const row of rows){
      const cells=row.refs.map(id=>byId.get(id));
      if(hazard.test(row.outcome))d.hold('Review possible row effect',cells);
    }
  }
  for(let i=0;i<lines.length;i++){
    const head=lines[i],t=head.text.trim(),next=lines[i+1],old=tables.get(head.id);
    if(head.schema)continue;
    // Keep source's native cell pairs. Never cross a keyed title, another
    // header, a column break or a document boundary to complete a die.
    if(old||head.kind==='prose'&&tableLabel.test(t)&&same(head,next)&&
        face.test(next.text.trim())&&(/\btable\b|\b\d*d(?:\d+|[%?X])|^roll\s*:?$/i.test(t))){
      const header=old?old.refs.slice(0,old.refs.length-old.rows.reduce((n,r)=>n+r.refs.length,0)):[head.id];
      const known=new Map(old?.rows.map(r=>[r.refs[0],r]));
      const die=t.match(/(?:^|[\s(:])1?d(\d+|%)(?![\w+–—-]|\s*[+-]\s*\d)/i);
      const n=die?.[1]==='%'?100:Number(die?.[1]);
      const sides=n>=1&&n<=100?n:null;
      const rows=[],faces=[],refs=[...header];
      let invalid=false,j=i+header.length;
      while(same(head,lines[j])){
        const s=lines[j],prior=known.get(s.id);
        if(!prior&&sides&&faces.length>=sides&&ambiguous.has(s.id)&&!/^\d+\s*[-–—]/.test(s.text.trim()))break;
        if(!prior&&!(s.kind==='prose'||ambiguous.has(s.id)))break;
        const cells=prior?prior.refs.map(id=>byId.get(id)):[s];
        const right=lines[j+1];
        if(!prior&&s.column&&same(s,right)&&right.kind==='prose'&&
           /^\d+(?:\s*[-–—]\s*\d+)?[.):]?$/.test(s.text.trim())&&
           Math.abs(s.box[1]-right.box[1])<(s.box[3]-s.box[1])*.5)cells.push(right);
        const m=cells.map(l=>l.text.trim()).join(' ').match(face);
        if(!m&&!prior)break;
        const lo=prior?.lo??+m[1],hi=prior?.hi??+(m[2]||m[1]);
        j+=cells.length;
        let outcome=m?.[3]??cells.map(l=>l.text).join(' ');
        while(lines[j]&&wrap(cells.at(-1),lines[j])){
          outcome+=' '+lines[j].text.trim();
          cells.push(lines[j++]);
        }
        if(lo<1||hi>sides||lo>hi)invalid=true;
        else for(let f=lo;f<=hi;f++)faces.push(f);
        for(const cell of cells)cell.kind='face';
        const ids=cells.map(l=>l.id);
        rows.push({lo,hi,refs:ids,outcome});
        refs.push(...ids);
      }
      if(!old&&!rows.length)continue;
      const data={faces,sides,rows,area:head.area};
      const c=old||d.add('table',refs.map(id=>byId.get(id)),data);
      Object.assign(c,data,{refs,id:hash(['table',refs,data])});
      head.kind='table';
      const check=d.issues.find(q=>q.reason===coverage&&q.refs[0]===head.id);
      const fault=!sides?'Identify table die':invalid||faces.length!==sides||new Set(faces).size!==sides?coverage:null;
      // Only retire a provisional coverage fault after recomputing the
      // complete partition. No other source or mechanics holds are cleared.
      if(check&&!fault)d.issues.splice(d.issues.indexOf(check),1);
      else if(check)Object.assign(check,{reason:fault,refs});
      else if(fault)d.hold(fault,refs.map(id=>byId.get(id)));
      for(const id of refs){
        const q=ambiguous.get(id);
        if(q)q.group=c.id;
      }
      finish(c,rows);
      continue;
    }
    if(!ambiguous.has(head.id))continue;
    const first=t.match(numbered);
    if(!first)continue;
    const banner=lines[i-1],hasLabel=banner&&same(head,banner)&&banner.kind==='prose'&&label.test(banner.text.trim());
    const cells=hasLabel?[banner]:[],rows=[],questions=[];
    let j=i;
    while(same(head,lines[j])){
      const s=lines[j],q=ambiguous.get(s.id),m=s.text.trim().match(numbered);
      if(!q||!m||m[2]!==first[2]||rows.length&&+m[1]!==rows.at(-1).number+1)break;
      const row=q.refs.map(id=>byId.get(id));
      j+=row.length;
      while(lines[j]&&wrap(row.at(-1),lines[j]))row.push(lines[j++]);
      rows.push({number:+m[1],refs:row.map(l=>l.id),outcome:[m[3],...row.slice(1).map(l=>l.text.trim())].join(' ').trim()});
      cells.push(...row);
      questions.push(q);
    }
    if(rows.length<2&&!hasLabel){
      if(hazard.test(rows[0].outcome))d.hold('Review possible row effect',cells);
      continue;
    }
    const c=d.add('numbered-list',cells,{rows,evidenceOnly:true});
    // Keep individual issue claims for disposition and defer deduplication
    // to the normal review grouping pass.
    for(const [k,q] of questions.entries()){
      q.group=c.id;
      q.refs=rows[k].refs.slice();
      if(!k&&hasLabel)q.refs.unshift(banner.id);
    }
    if(hasLabel)for(const q of d.issues){
      if(q.refs.length===1&&q.refs[0]===banner.id&&q.reason==='Classify remaining description or behavior')
        Object.assign(q,{reason:questions[0].reason,choices:questions[0].choices,group:c.id});
    }
    finish(c,rows);
  }
  return d;
}
module.exports={apply};
