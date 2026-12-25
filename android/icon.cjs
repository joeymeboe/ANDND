// Optional artwork step. The finished launcher icons are already in res/.
const sharp = require('sharp');
const path = require('node:path');
process.chdir(__dirname);
const svg = body => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="432" height="432">' + body + '</svg>');
const bg = '#102d35';
async function make() {
  const head = await sharp('../views/hero.png').resize(286,286).png().toBuffer();
  const backdrop = svg(`<defs><radialGradient id="h" cx="50%" cy="23%" r="85%">
    <stop stop-color="#4c9185"/><stop offset="1" stop-color="#0c2632"/>
  </radialGradient></defs><circle cx="216" cy="216" r="124" fill="url(#h)"/>`);
  const mask = svg('<circle cx="216" cy="216" r="121" fill="white"/>');
  const ring = svg('<circle cx="216" cy="216" r="124" fill="none" stroke="#eec584" stroke-width="8"/>');
  const foreground = path.resolve('res/drawable-xxxhdpi/hero.png');
  await sharp(backdrop).composite([
    {input:head, left:73, top:73}, {input:mask, blend:'dest-in'}, {input:ring}
  ]).png().toFile(foreground);
  const full = await sharp({create:{width:432,height:432,channels:4,background:bg}})
    .composite([{input:foreground}]).png().toBuffer();
  await sharp(full).extract({left:72,top:72,width:288,height:288})
    .resize(192,192).png().toFile('res/mipmap-xxxhdpi/ic_launcher.png');
}
make().catch(error => { console.error(error); process.exitCode = 1; });
