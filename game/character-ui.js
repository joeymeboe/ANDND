const CharacterUI=(()=>{
 'use strict';
 const sigils={
   pugilist:'M10 24V12a4 4 0 0 1 8 0V8a4 4 0 0 1 8 0V10a4 4 0 0 1 8 0V14a4 4 0 0 1 8 0V28l-7 8v8H14v-7L5 25a4 4 0 0 1 5-6l8 6H28a4 4 0 0 1 0 8h-8M18 10v8m8-10v10m8-6v7',
   wizard:'M24 2L35 14 24 29 13 14Z M24 2V29 M13 14H35 M17 8L24 14 31 8 M20 31H28 M21 35H27 M23 35V46H25V35 M6 15H1 M42 15H47 M5 4L10 9 M38 9L43 4 M6 27L11 22 M37 22L42 27',
   fighter:'M24 3Q34 10 43 10L41 24Q38 38 24 45Q10 38 7 24L5 10Q14 10 24 3Z M24 9L37 14 35 25Q32 33 24 39Q16 33 13 25L11 14Z M24 9V39 M15 18L24 23 33 18 M17 26L24 30 31 26'
 };
 const crest=cls=>'<svg aria-hidden="true" viewBox="0 0 48 48"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" d="'+sigils[cls]+'"/></svg>';
 return Object.freeze({});
})();
