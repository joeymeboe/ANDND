// Original, deterministic miniatures. Nothing is sampled from the device.
// A shared 12 second phrase keeps the two beds aligned through a crossfade.
const SceneScore=(()=>{
 'use strict';
 const rate=16000,length=12*rate,tau=2*Math.PI;
 const themes={
   still:{bass:[45,40,43,38],line:[0,7,14,12,7,3,14,7],air:.025,wind:2},
   open:{bass:[38,45,41,43],line:[12,19,21,14,17,12,7,14],air:.14,wind:3},
   stone:{bass:[38,34,36,33],line:[0,12,7,15,14,7,12,3],air:.012,wind:1},
   fire:{bass:[41,43,45,36],line:[12,16,19,24,21,16,19,7],air:.055,wind:5},
   clash:{bass:[38,38,39,33],line:[12,7,12,24,13,12,7,3],air:.085,wind:8}
 };
 function cue({place,encounter}){
   if(encounter)return 'clash';
   const label=typeof place==='string'?place.slice(0,120):'';
   if(/\b(street|road|yard|gate|outside|garden|courtyard|porch|balcony|path|woods?|village|outdoors?)\b/i.test(label))return 'open';
   if(/\b(cellar|stone|tunnel|crypt|basement|cave|underground|vault|well|stairs?|dungeon)\b/i.test(label))return 'stone';
   if(/\b(hearth|kitchen|bedroom|dining|library|study|parlor|hall|lounge|inn|den|fireplace|nursery)\b/i.test(label))return 'fire';
   return 'still';
 }
 function render(theme,layer){
   const {bass,line,air,wind}=themes[theme],battle=theme==='clash',data=new Float32Array(length);
   function chime(start,key,duration,level,attack=.03){
     const phase=tau*440*2**((key-69)/12)/rate,offset=Math.round(start*rate),n=Math.round(duration*rate);
     // Second-order oscillators avoid several million sine calls on a phone.
     const c=2*Math.cos(phase),d=2*Math.cos(phase*2.005),e=2*Math.cos(phase*3);
     let a=0,b=-Math.sin(phase),u=0,v=-Math.sin(phase*2.005),m=0,l=-Math.sin(phase*3);
     for(let j=0;j<n;j++){
       const x=1-j/n,env=Math.min(1,j/(rate*attack))*x*x*x;
       data[(offset+j)%length]+=level*env*(a+.24*u+.09*m);
       let z=c*a-b;b=a;a=z;z=d*u-v;v=u;u=z;z=e*m-l;l=m;m=z;
     }
   }
   if(layer==='music'){
     for(let bar=0;bar<4;bar++){
       const t=bar*3,root=bass[bar];
       chime(t,root,5,.17,.24);
       chime(t+.38,root+7,4.25,.085,.42);
       for(let j=0;j<(battle?8:4);j++){
         const note=line[(bar*3+j)%8];
         chime(t+j*(battle?.375:.75),root+note+(battle?0:12),battle?.65:2.45,j%2?.065:.103);
         if(battle&&j%2===0)chime(t+j*.375,root-10,.38,.17,.008);
       }
     }
   }else{
     // One-pole filtered breeze. Warm the filter with the end of the
     // cyclic noise before the first sample, so there is no cold join.
     let seed=1951+wind,low=0,drift=0;
     for(let i=0;i<length;i++){
       seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed/2147483648-1;
     }
     for(let i=-rate;i<length;i++){
       low+=air*(data[(i+length)%length]-low);drift+=.002*(low-drift);
       const a=tau*i/length;
       if(i>=0)data[i]=(low-drift)*(.052+.018*Math.sin(wind*a)+.012*Math.sin(7*a))/Math.sqrt(air);
     }
     if(theme==='stone')for(const t of [1,7.3,7.68])chime(t,85,.8,.042,.004);
     if(theme==='open')for(const t of [2.1,2.25,9.6])chime(t,93+t%1*8,.21,.024,.02);
     if(theme==='fire')for(let j=0;j<32;j++)chime((j*4.831)%12,48+j%9,.055,.046,.002);
     if(battle)for(let j=0;j<16;j++)chime(j*.75,33,.52,.125,.018);
   }
   return data;
 }
 return {cue,render,rate,length};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=SceneScore;
