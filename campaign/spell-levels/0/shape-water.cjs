// XGE p. 164. A surveyed portion of water has a stable identity distinct
// from its cell. Only instantaneous displacement changes the medium map.
'use strict';
const {check,choice,valid}=require('../../spell-rulings/host.cjs');
const {inTime}=require('../../spell-engine/conditions.cjs');
const {define}=require('../../spell-world/elements.cjs');
const {location}=require('../../spell-world/relocation.cjs');
const {key,distance,graph}=require('../../spell-world/geometry.cjs');
const {restricted}=require('../../spell-world/space.cjs');
const S=require('../../spell-world/surfaces.cjs');
const id='shape-water';
const size=a=>Array.isArray(a)&&a.length===3&&a.every(x=>Number.isFinite(x)&&x>0&&x<=5);
function available(s,place,p){
  return !Object.values(s.surfaceIce??{}).some(x=>x.place===place&&x.until>s.clock&&S.has(x.cells,p))&&
    !s.effects.some(x=>x.spell==='control-water'&&!x.suppressed&&inTime(s,x)&&
      (x.place??x.surface?.place)===place);
}
function occupants(s,place,p){
  return Object.keys(s.units).filter(k=>{
    const u=s.units[k];
    if(u.place!==place||u.kind==='object'||u.dead)return false;
    const width=u.width??1;
    check(Number.isSafeInteger(width)&&width>0);
    const {q,r,z}=S.point(u.position);
    return p.z===z&&p.q>=q&&p.q<q+width&&p.r>=r&&p.r<r+width;
  });
}
function inspect(s,q,scene,o){
  const {place,token,kind}=o,site=location(s,place),water=choice(site.waterVolumes,token);
  const p=S.point(q.point);
  check(water.measured===true&&water.kind==='water'&&valid(water.instance)&&
    water.instance===o.instance&&Number.isSafeInteger(water.revision)&&water.revision>=0&&
    water.revision===o.materialRevision&&size(water.sizeFeet)&&S.same(water.position,p)&&
    site.medium?.[key(p)]==='water'&&available(s,place,p)&&o.waterVisible===true);
  // A suppressed change is still tied to its water. Reject overlapping
  // treatments on this portion until the first ends or is dismissed.
  const snapshot=S.hash(water);
  check(!s.effects.some(t=>t.spell===id&&inTime(s,t)&&t.element?.place===place&&
    t.element.token===token&&t.element.snapshot===snapshot));
  const data={place,token,kind,snapshot,timed:true};
  switch(kind){
    case 'move':
    case 'redirect': {
      const to=S.point(o.to);
      check(o.moveReviewed===true&&o.contactFree===true&&distance(p,to)===5&&
        graph(restricted(s,place)).edge(p,to)?.spread&&available(s,place,to)&&
        !occupants(s,place,p).length&&!occupants(s,place,to).length&&
        Number.isSafeInteger(water.revision+1));
      const material=site.medium[key(to)];
      if(kind==='move'){
        const basin=site.waterCapacity?.[key(to)];
        check(water.flowing===false&&['air','land'].includes(water.bed)&&
          ['air','land'].includes(material)&&size(basin)&&water.sizeFeet.every((x,i)=>x<=basin[i])&&
          !Object.values(site.waterVolumes).some(w=>S.same(w.position,to)));
      }else check(water.flowing===true&&['water','air','land'].includes(material));
      return {...data,timed:false,to,material};
    }
    case 'shape':
      check(['sphere','cube','ring','wave','column'].includes(o.form)&&
        ['still','turn','pulse','ripple'].includes(o.motion));
      return {...data,form:o.form,motion:o.motion};
    case 'color':
      check(o.uniform===true&&typeof o.color==='string'&&/^#[0-9a-f]{6}$/i.test(o.color)&&
        !Object.hasOwn(o,'opacity'));
      return {...data,color:o.color};
    case 'opacity':
      check(o.uniform===true&&Number.isFinite(o.opacity)&&o.opacity>=0&&o.opacity<=1&&
        !Object.hasOwn(o,'color'));
      return {...data,opacity:o.opacity};
    case 'freeze': {
      check(water.occupancyReviewed===true);
      const within=occupants(s,place,p);
      check(!within.some(k=>scene.known(q.actor,k)));
      // Keep the ordinary timed-cap check and visible confirmation even
      // when a concealed creature will prevent freezing after payment.
      return {...data,occupied:within.length>0};
    }
    default:check(false);
  }
}
function apply(s,c,data,link){
  const {place,token,snapshot,kind,to,material}=data;
  const site=location(s,place),water=choice(site.waterVolumes,token);
  check(S.hash(water)===snapshot);
  if(!link){
    if(kind==='move'){
      site.medium[key(water.position)]=water.bed;
      water.position=to;water.bed=material;
      site.medium[key(to)]='water';
    }else{
      check(kind==='redirect');water.flowTo=to;
    }
    water.revision++;return;
  }
  if(data.occupied){
    s.effects=s.effects.filter(t=>t!==link);
    return;
  }
  const {timed,occupied,...change}=data;
  Object.assign(link.element,change);
}
const rule=define({id,range:30,cap:2,inspect,apply});
// Return only the current medium change to the private scene owner. A
// replacement volume, fresh revision, suppression or thaw removes the view
// without modifying the replacement or copying the change to permanent ice.
function project(s,place,token){
  const site=location(s,place);
  if(!valid(token)||!Object.hasOwn(site.waterVolumes??{},token))return null;
  const w=site.waterVolumes[token];
  if(w.kind!=='water'||site.medium?.[key(w.position)]!=='water'||!available(s,place,w.position))return null;
  const live=rule.active(s,place,token).filter(t=>t.element.snapshot===S.hash(w)&&S.same(t.element.position,w.position));
  check(live.length<=1);
  if(!live.length)return null;
  const {element:x,start,until}=live[0];
  const result={kind:x.kind,until};
  if(x.kind==='freeze')return {...result,frozen:true};
  if(x.kind==='color')return {...result,color:x.color};
  if(x.kind==='opacity')return {...result,opacity:x.opacity};
  check(x.kind==='shape');
  return {...result,form:x.form,motion:x.motion,elapsed:s.clock-start};
}
module.exports=Object.freeze({...rule,project});
