'use strict';
// Only the shared cost search belongs in the phone's presentation code.
// Leave the tactical maps and their controls in the rules reader.
const {readFileSync}=require('node:fs');
const {createHash}=require('node:crypto');
module.exports=function routeTreeSource(){
 const text=readFileSync(require.resolve('./tactics-map.js'),'utf8');
 const parts=text.split('// Bell Lane combat');
 if(parts.length!==2||createHash('sha256').update(parts[0]).digest('hex')!==
    'd5274fb4b3c8329941e963a39144f9302bab2833ee0441d37e18573e090dbed9')
   throw Error('Review shared route search before assembly');
 return parts[0];
};
