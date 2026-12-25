'use strict';
// Synthetic placement inputs. No mesh, room, permission or gameplay collision.
function freeze(v) {
  if (v && typeof v === 'object') {
    for (const x of Object.values(v)) freeze(x);
    Object.freeze(v);
  }
  return v;
}
const front = ['south','west','north','east'];
const normals = [[0,1],[-1,0],[0,-1],[1,0]];
const turns = [0,1,2,3];
const surface = (z,w,d) => ({id:'top', center:[0,0,z], size:[w,d]});
function item(id,kind,w,d,h,support='floor',surfaces=[],rotations=turns) {
  return {id,kind,footprint:[w,d],height:h,support,surfaces,rotations,
          pivot:[0,0,0],front:[0,1],scale:[1,1]};
}
const catalog = freeze({
  version:1, units:'half-foot', unitsPerSquare:10, authority:'fixture-only',
  front, models:[
    item('cabinet-low','cabinet',9,6,8),
    item('cabinet-tall','cabinet',9,6,16),
    item('chair','chair',6,5,8),
    item('hearth','hearth',18,9,19,'floor',[surface(11,14,2)]),
    item('pitcher','pitcher',2,2,3,'top'),
    item('sofa','sofa',12,6,7),
    item('table-normal','table',10,8,5,'floor',[surface(5,8,6)]),
    item('table-small','table',5,5,4,'floor',[surface(4,3,3)]),
    item('taper','taper',1,1,2,'top'),
    item('wall-art','wall-art',4,1,6,'wall')
  ]
});
const byID = new Map(catalog.models.map(row => [row.id,row]));
function get(id) {
  if (!byID.has(id)) throw new RangeError('Unknown fixture ID');
  return byID.get(id);
}
function byKind(kind) {
  return catalog.models.filter(row => row.kind === kind);
}
function pose(id, center, turn=0) {
  const row = get(id);
  if (!Array.isArray(center) || center.length !== 3 ||
      !Array.from(center).every(Number.isSafeInteger) || !row.rotations.includes(turn))
    throw new RangeError('Invalid placement fixture transform');
  const [x,y,z] = center, [nx,ny] = normals[turn];
  const rotate = ([u,v,h]) => [x+ny*u+nx*v, y-nx*u+ny*v, z+h];
  const swap = ([w,d]) => turn%2 ? [d,w] : [w,d];
  const [w,d] = swap(row.footprint);
  return {id, center:[...center], turn, front:front[turn], normal:normals[turn],
    region:[x-w/2,y-d/2,w,d], height:row.height, support:row.support,
    surfaces:row.surfaces.map(s => ({id:s.id,center:rotate(s.center),size:swap(s.size)}))};
}
function onTop(parent, child) {
  if (child.support !== 'top') return false;
  const [x,y,w,d] = child.region;
  return parent.surfaces.some(s => {
    const [u,v,h] = s.center, [a,b] = s.size;
    return s.id === 'top' && child.center[2] === h &&
      x >= u-a/2 && y >= v-b/2 && x+w <= u+a/2 && y+d <= v+b/2;
  });
}
module.exports = Object.freeze({catalog, get, byKind, pose, onTop});

