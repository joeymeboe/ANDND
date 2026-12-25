async function png(content,file,width=w,height=h,scale=3){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+width*scale+'" height="'+height*scale+'" viewBox="0 0 '+width+' '+height+'"><defs>'+defs+'</defs>'+content+'</svg>';
 const dir=path.dirname(file);fs.mkdirSync(dir,{recursive:true});
 await sharp(Buffer.from(svg),{limitInputPixels:false}).png().toFile(file);
 console.log(file);
}
async function build(){
 if(!args.includes('--sheets')){
 for (let port of [true,false]){
 const dir=(test?'draft/':'renders/')+(port?'portrait':'landscape')+'/';
 const shots=['01-walk','02-talk','03-squares','04-hexes','05-journal','06-stick'];
 for(let i=0;i<shots.length;i++){
   if(args.some(x=>!x.startsWith('--'))&&!args.includes(String(i+1)))continue;
   begin(port?360:800,port?800:360);
   let s=[()=>walk(false),()=>talk(),()=>board(false),()=>board(true),()=>journal(),()=>walk(true)][i]();
   await png(s,dir+shots[i]+'.png',w,h,test?1:3);
   if(!test)await sharp(dir+shots[i]+'.png').resize(w,h).toFile('draft/minis/'+tag+shots[i]+'.png');
 }
 }}
 if(!test&&!args.some(x=>!x.startsWith('--')))await sheets();
}
build().catch(e=>{console.error(e);process.exitCode=1});
