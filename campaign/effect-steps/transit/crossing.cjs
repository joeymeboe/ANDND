'use strict';

// Intersect a committed swept footprint with open volumes. A touch is
// insufficient. Every boundary time stays rational up to the clock owner.
module.exports = function(records,input,host) {
  const {fields,list,index,identity,integer,typed,requireValue} = host.inputs;
  const {actor,unit,extent,areas,start,segments} = fields(input,
    ['actor','unit','extent','areas','start','segments'],'path');
  typed(records,'Value',{kind:'ref',id:actor});
  typed(records,'Measure',{unit,atoms:0});
  function axes(a,minimum) {
    requireValue(Array.isArray(a) && a.length===3,'path.axes');
    return a.map(n=>integer(n,'coordinate',minimum));
  }
  const radius = axes(extent,0);
  const boxes = new Map();
  for (const [id,area] of index(areas,'areas')) {
    const lo = axes(area.low), hi = axes(area.high);
    requireValue(lo.every((n,i)=>n<hi.at(i)),'area.empty');
    boxes.set(id,lo.map((n,i)=>[integer(n-radius.at(i),'low'),integer(hi.at(i)+radius.at(i),'high')]));
  }
  function compare(a,b) {
    const l=integer(a[0]*b[1],'cross.product'), r=integer(b[0]*a[1],'cross.product');
    return l<r ? -1 : l>r ? 1 : 0;
  }
  function interval(from,to,box) {
    let enter=[0,1], leave=[1,1];
    for (const [i,[low,high]] of box.entries()) {
      const x=from.at(i), delta=integer(to.at(i)-x,'path.delta');
      if (!delta) {
        if (x<=low || x>=high) return null;
        continue;
      }
      const a=[integer(delta>0 ? low-x : x-high,'near'),Math.abs(delta)];
      const b=[integer(delta>0 ? high-x : x-low,'far'),Math.abs(delta)];
      if (compare(a,enter)>0) enter=a;
      if (compare(b,leave)<0) leave=b;
      if (compare(enter,leave)>=0) return null;
    }
    return {enter,leave};
  }
  function memberships(point) {
    return Array.from(boxes).filter(([,box])=>box.every(([lo,hi],i)=>
      point.at(i)>lo && point.at(i)<hi)).map(([id])=>id).sort();
  }
  let at=integer(start.at,'path.start',0), point=axes(start.point);
  const seen=index(start.receipts,'path.receipts');
  const events=[];
  requireValue(JSON.stringify(memberships(point))===JSON.stringify(start.inside),'path.membership');
  for (const part of list(segments,'segments')) {
    fields(part,['id','actor','from','to','begin','end','origin','committed','allowed'],'segment');
    if (part.committed!==true || part.allowed!==true || !['motion','forced'].includes(part.origin)) continue;
    const key=identity(part.id,'segment');
    requireValue(part.actor===actor,'path.actor');
    const from=axes(part.from),to=axes(part.to);
    const line=JSON.stringify([actor,unit,from,to,part.begin,part.end,part.origin]);
    const payload=host.digestText(line);
    if (seen.has(key)) {
      requireValue(seen.get(key).payload===payload,'path.conflict');
      continue;
    }
    requireValue(part.begin===at && from.every((x,i)=>x===point.at(i)),'path.discontinuous');
    const end=integer(part.end,'path.end',at);
    const before=new Set(memberships(from)),after=new Set(memberships(to));
    const crossed=[];
    for (const [area,box] of boxes) {
      const range=interval(from,to,box);
      if (!range) continue;
      if (!before.has(area)) crossed.push({area,kind:'enter',fraction:range.enter});
      if (!after.has(area)) crossed.push({area,kind:'exit',fraction:range.leave});
    }
    crossed.sort((a,b)=>compare(a.fraction,b.fraction) ||
      (a.kind!==b.kind ? (a.kind==='exit' ? -1 : 1) : a.area<b.area ? -1 : a.area>b.area ? 1 : 0));
    for (const row of crossed) {
      const [n,d]=row.fraction;
      const raw=integer((end-at)*n,'path.duration');
      let left=raw,right=d;
      while(right){const r=left%right;left=right;right=r;}
      const tick=integer(at+Math.floor(raw/d),'path.tick');
      events.push({cause:key,area:row.area,kind:row.kind,tick,part:[(raw%d)/left,d/left]});
    }
    at=end;
    point=to;
    seen.set(key,{id:key,payload});
  }
  return {events,cursor:{at,point,inside:memberships(point),receipts:Array.from(seen.values())}};
};
