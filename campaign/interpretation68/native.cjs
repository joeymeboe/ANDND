'use strict';
// A numeric run alone is insufficient. Accept an exact #63 map-to-text link
// or a repeated typeset title at the same margin, never an isolated list item.
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function evidence(input,p,line){
  const {box,method,boldPrefix,bold,size,role}=line;
  if(method!=='native'||!Array.isArray(box)||box.length!==4)return;
  const style={method,boldPrefix,bold,size,role};
  const m=line.text.trim().match(/^(\d+)[.):]\s*(.*)$/);
  if(!m)return style;
  const key=m[1],text=m[2];
  const conflict=(input.conflicts||[]).some(x=>String(x.key)===key);
  const anchored=(input.locations||[]).filter(x=>{
    const d=x.description;
    return d?.doc===p.doc&&d.page===p.page&&d.box?.[0]===box[0]&&d.box[1]===box[1];
  });
  if(conflict||anchored.length>1||anchored.some(x=>String(x.key)!==key||x.contextConflict)||
     ['marker','table','legend','caption'].includes(role))return {...style,conflict:true};
  const link=anchored[0];
  if(link?.reasons?.includes('exact key')&&input.pages.some(page=>page.doc===link.doc&&page.page===link.page&&
    page.labels?.some(l=>l.panel===link.panel&&equal(l.box,link.box)&&l.text?.trim()===key))){
    return {...style,basis:'exact map key',title:link.title,anchor:{doc:link.doc,page:link.page,panel:link.panel,box:link.box}};
  }
  // The style must distinguish the title from ordinary body text.
  function heading(l){
    if(l.method!=='native'||!l.box||['marker','table','legend','caption'].includes(l.role))return;
    const prefix=l.boldPrefix?.trim()||(l.bold?l.text.trim():'');
    if(!l.text.trim().startsWith(prefix))return;
    const h=prefix.match(/^(\d+)[.):]\s*([\p{Lu}][\p{L} ’'\-]{1,58})[.:–—-]?$/u);
    if(h&&h[2].trim().split(/\s+/).length<=8)return {key:h[1],title:h[2].trim()};
  }
  const here=heading(line);
  if(here&&text.startsWith(here.title)){
    const height=box[3]-box[1];
    const peers=(p.sourceLines||p.lines).filter(l=>l.box&&Math.abs(l.box[0]-box[0])<=height*.7&&
      Math.abs(l.box[3]-l.box[1]-height)<=height*.5&&heading(l));
    if(new Set(peers.map(l=>heading(l).key)).size>=2)
      return {...style,basis:'recurring bold title',title:here.title,peers:peers.map(l=>l.box)};
  }
  return style;
}
module.exports={evidence};

// Preserve the source sequence in spans. This second view orders only the
// positioned text. A gutter must separate actual blocks on both sides.
function readingOrder(spans){
  const result=[];
  let column=0;
  function block(lines){
    if(!lines.length)return;
    const height=lines.map(s=>s.box[3]-s.box[1]).sort((a,b)=>a-b)[Math.floor(lines.length/2)];
    const rows=lines.slice().sort((a,b)=>a.box[1]-b.box[1]);
    const across=lines.slice().sort((a,b)=>a.box[0]-b.box[0]);
    const rowOrder=(a,b)=>Math.abs(a.box[1]-b.box[1])<height*.45?a.box[0]-b.box[0]:a.box[1]-b.box[1];
    // A short centered masthead may bridge an otherwise clear gutter.
    // Require separated blocks below it and no text alongside or through it.
    const mid=(across[0].box[0]+Math.max(...lines.map(l=>l.box[2])))/2;
    for(const banner of rows){
      if(banner.box[1]-rows[0].box[1]>height*5)break;
      if(banner.box[0]>=mid||banner.box[2]<=mid||Math.abs((banner.box[0]+banner.box[2])/2-mid)>height||
         banner.box[2]-banner.box[0]>height*12)continue;
      const above=rows.filter(l=>l.box[3]<banner.box[1]);
      const below=rows.filter(l=>l.box[1]>banner.box[3]);
      if(above.length+below.length!==rows.length-1)continue;
      const left=below.filter(l=>l.box[2]<=mid-height*.4),right=below.filter(l=>l.box[0]>=mid+height*.4);
      if(left.length>=2&&right.length>=2&&left.length+right.length===below.length){
        block(above);block([banner]);block(left);block(right);return;
      }
    }
    let right=-Infinity;
    for(let i=0;i<across.length;i++){
      if(i&&across[i].box[0]-right>=height*.8){
        const left=across.slice(0,i),other=across.slice(i);
        // Aligned number and value fragments form rows, not two columns.
        const labels=left.every(s=>/^(?:1?d\d+|\d+(?:\s*[-–—]\s*\d+)?[.):]?)$/i.test(s.text.trim()));
        if(!labels){block(left);block(other);return}
      }
      right=Math.max(right,across[i].box[2]);
    }
    // A spanning banner can obscure a gutter. Separate top and bottom
    // matter only when it spans both columns and is on its own baseline.
    const x0=across[0].box[0],width=right-x0;
    for(const s of [rows[0],rows.at(-1)]){
      if(rows.length<3||s.box[2]-s.box[0]<width*.8)continue;
      const rest=rows.filter(l=>l!==s);
      if(rest.some(l=>Math.abs(l.box[1]-s.box[1])<height*.6)||
        !rest.some(l=>l.box[0]>x0+width*.45))continue;
      if(s===rows[0]){block([s]);block(rest)}else{block(rest);block([s])}
      return;
    }
    column++;
    for(const s of rows.sort(rowOrder)){s.column=column;result.push(s)}
  }
  let positioned=[];
  for(const s of spans){
    if(s.box?.length===4&&s.box.every(Number.isFinite)&&s.box[3]>s.box[1]&&!/^Map:/.test(s.text)){
      if(positioned.length&&(positioned[0].page!==s.page||positioned[0].doc!==s.doc)){
        block(positioned);positioned=[];
      }
      positioned.push(s);
    }else{block(positioned);positioned=[];result.push(s)}
  }
  block(positioned);
  return result;
}
module.exports.readingOrder=readingOrder;
