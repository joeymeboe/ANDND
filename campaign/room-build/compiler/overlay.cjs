'use strict';
// Local diagnostics for review. Display only stable, validated indicator IDs.
function overlay(data,mask) {
  const {width:w,depth:h,loops,internal=[]}=data.outline;
  const parts=['<svg xmlns="http://www.w3.org/2000/svg" width="960" viewBox="-1 -1 '+(w+2)+' '+(h+2)+'">',
    '<rect x="-1" y="-1" width="100%" height="100%" fill="#ecf0eb"/>'];
  const rect=([x,y,width,height],settings)=>parts.push('<rect x="'+x+'" y="'+y+'" width="'+width+
    '" height="'+height+'" '+settings+'/>');
  parts.push('<path fill="#fefaf2" fill-rule="evenodd" stroke="#38352a" stroke-width=".2" d="'+
    loops.map(loop=>'M '+loop.join(' L ')+' Z').join(' ')+'"/>');
  for(const path of internal)parts.push('<path stroke="#38352a" stroke-width=".2" d="M '+path.join(' L ')+'"/>');
  for(const z of mask.zones)rect(z.rect,'fill="'+(['center','path'].includes(z.type)?'#8dcac0':'#dc8068')+'" opacity=".6"');
  for(const p of data.placements) {
    const tint=p.action?'#255190':p.layer==='floor'?'#683516':'#85671b';
    const id=p.id;
    for(const access of p.access)rect(access,'fill="#458ade" opacity=".3"');
    rect(p.rect,'fill="'+tint+'" fill-opacity=".08" stroke="'+tint+'" stroke-width=".09"');
    parts.push('<text text-anchor="middle" font-family="sans-serif" font-size=".57" x="'+p.at[0]+'" y="'+p.at[1]+'" fill="'+tint+'">'+id+'</text>');
  }
  return parts.join('')+'</svg>';
}
module.exports={overlay};
