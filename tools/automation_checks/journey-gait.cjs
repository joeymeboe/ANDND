'use strict';
// This callback is serialized into the disposable page before the renderer
// creates its program. Uniform locations have object identity, even when
// different programs use the same numeric slot.
function watchGait(proto,observe){
  const {getUniformLocation,uniform4f}=proto,slots=new WeakSet();
  proto.getUniformLocation=function(program,name){
    const location=getUniformLocation.call(this,program,name);
    if(location&&name==='gait')slots.add(location);
    return location;
  };
  proto.uniform4f=function(location,...values){
    if(slots.has(location))observe(...values);
    return uniform4f.call(this,location,...values);
  };
  return ()=>{proto.uniform4f=uniform4f;proto.getUniformLocation=getUniformLocation};
}
module.exports={watchGait};
