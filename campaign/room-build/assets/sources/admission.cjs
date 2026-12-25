'use strict';
// Offline authoring only. Never resolve a filename supplied by a mesh.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const check = (ok, what) => { if (!ok) throw new Error('Unapproved asset '+what); };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const identity = 'c0371334ebf2f37e4a954ff26b198f1cb5396be23cfa70f3efffe3a2c7475b9b';

function manifest() {
  const b = fs.readFileSync(path.join(__dirname,'source-index.json'));
  check(sha(b) === identity, 'manifest');
  return JSON.parse(b);
}
function validate(pack) {
  check(pack.distribution === 'public-repository' && pack.edition === '1.0', 'edition');
  check(pack.license === 'CC0-1.0' && pack.notice && pack.files.some(f=>f.file===pack.notice), 'license');
  const approved = manifest().packs.find(p=>p.id===pack.id);
  check(approved && JSON.stringify(pack)===JSON.stringify(approved), 'pin');
}
function read(dir, f) {
  const file = path.join(dir, f.file);
  const stat = fs.lstatSync(file);
  check(stat.isFile() && stat.nlink===1 && stat.size===f.size, 'file');
  const b = fs.readFileSync(file);
  check(sha(b)===f.sha256, 'digest');
  const git = crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
  check(git===f.blob, 'upstream blob');
  return b;
}
function field(b, key) {
  const rows = b.toString('utf8').split(/\r?\n/).filter(line=>line.startsWith(key+' '));
  check(rows.length===1,'material binding');
  return rows[0].slice(key.length+1).trim();
}
function open(directory) {
  const dir=path.resolve(directory);
  check(fs.realpathSync(dir)===dir && fs.statSync(dir).isDirectory(), 'archive');
  const models=new Map();
  for(const pack of manifest().packs) {
    validate(pack);
    const entries=new Map(pack.files.map(f=>[f.file,f]));
    const data=new Map(pack.files.map(f=>[f.file,read(dir,f)]));
    const notice=data.get(pack.notice).toString('utf8');
    check(notice.includes('CC0') && notice.includes('publicdomain/zero/1.0/') &&
          notice.includes(pack.author) && notice.includes('('+pack.edition+')'), 'notice');
    const png=data.get(pack.texture);
    check(png.readUInt32BE(0)===0x89504e47 && png.readUInt32BE(4)===0x0d0a1a0a &&
          png.readUInt32BE(16)<=2048 && png.readUInt32BE(20)<=2048,'texture');
    for(const {stem,role} of pack.models) {
      const name=stem+'.obj', mtllib=stem+'.mtl';
      const obj=data.get(name), material=data.get(mtllib);
      check(!models.has(stem) && field(obj,'mtllib')===mtllib &&
            field(material,'map_Kd')===pack.texture &&
            field(obj,'usemtl')===field(material,'newmtl'), 'mesh dependency');
      const sources=[name,mtllib,pack.texture,pack.notice].map(k=>entries.get(k));
      const source={pack:pack.id,edition:pack.edition,revision:pack.revision,
                    author:pack.author,license:pack.license,sources};
      models.set(stem,{stem, role, obj, material, png, source});
    }
  }
  return models;
}
module.exports=Object.freeze({manifest,validate,open,identity});

