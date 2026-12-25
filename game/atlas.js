const Atlas=(()=>{
 'use strict';
 let current=null;
 function unmount(){current?.destroy();current=null}
 return {unmount};
})();
