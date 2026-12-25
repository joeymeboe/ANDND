'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const crypto=require('node:crypto'),{inflateRawSync}=require('node:zlib');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
module.exports=function pinned(version){
const [expected,document]=require('./production-dm-releases.cjs')[version];
const apk=path.resolve(__dirname,'../ANDND-'+version+'.apk');
const signed=fs.readFileSync(apk);
assert.equal(hash(signed),expected);
// The signed artifact has one pinned deflated document. Read its ZIP
// header in memory so the check never invokes an extractor or writes files.
const name='assets/ANDND-Play.html',header=signed.indexOf(name)-30;
assert.equal(signed.readUInt32LE(header),0x04034b50);
assert.equal(signed.readUInt16LE(header+8),8);
assert.equal(signed.readUInt16LE(header+26),name.length);
const offset=header+30+name.length+signed.readUInt16LE(header+28);
const html=inflateRawSync(signed.subarray(offset,offset+signed.readUInt32LE(header+18)),{maxOutputLength:16*1024*1024});
assert.equal(hash(html),document);
return html.toString('utf8');
};
