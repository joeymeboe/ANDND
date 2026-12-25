const icons={
  map:'M2 5L8 2l8 3 6-3v17l-6 3-8-3-6 3z M8 2v17 M16 5v17 M4 14l2-3m4-1 3 1m5-1 2-3',
  pause:'M8 5v14M16 5v14',
  journal:'M11.9 6C9 3 5 3 1.8 4v15c3-1 6.8-1 10.2 1.7C15 18 19 18 22 19V4c-4-1-7 0-10 2v14 M15.8 3.9V12l1.7-1.7 1.6 1V3.5M5 8l4 1M5 11l4 1',
  bag:'M8 7V4q4-4 8 0v3M5 9c-2 1-3 9-1 11s14 2 16 0c2-2 1-10-1-11 M6 6h12q3 0 3 4v2l-7 3M3 12v-2q0-4 3-4M3 12l7 3M10 13h4v4h-4z M7 16v4m10-4v4',
  say:'M19.5 11Q21 2 11 2 1 2 1 9q0 4 4 6l-1 4 5-3 3 .1 M14 18q-3-1-3-4 0-4 6-4t6 4q0 2-2 3.5l1 3.5-4-2h-1.5M6 8h7',
  mic:'M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0zM4.5 10v1a7.5 7.5 0 0 0 15 0v-1M12 19v3M8 22h8',
  voice:'M3 10v4m4-9v14M12 2v20m5-15v10m4-7v4',
  arrow:'M8 5l7 7-7 7',
  back:'M20 12H4m7-7-7 7 7 7',
  skip:'M4 6l7 6-7 6zm9 0 7 6-7 6z',
  close:'M6 6l12 12M18 6 6 18',
  pen:'M5 18Q4 5 21 2l-1 7-5 3h3q-4 5-12 6L2 22M6 18 15 9',
  pin:'M19 9.2C19 14 12 22 12 22S5 14 5 9.2a7 7 0 1 1 14 0M14.5 9.2a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  route:'M5 16a3 3 0 1 1-.01 0M19 2a3 3 0 1 1-.01 0M8 19h9c5 0 5-7 0-7H7c-5 0-5-7 0-7h4',
  undo:'M3 10h11q7 0 7 6t-7 6h-2M9 4l-6 6 6 6',
  plus:'M12 4v16M4 12h16',
  check:'M3 12l6 6L21 5',
  target:'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 1v5m0 12v5M1 12h5m12 0h5M10 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  flag:'M5 22V3q4-2 8 0t8 0v11q-4 2-8 0t-8 0',
  gate:'M2 21V3h3v3h3V3h2v6h4V3h2v3h3V3h3v18h-7v-5q-3-5-6 0v5zM5 10h1m12 0h1',
  people:'M8 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8M1 21q0-7 7-7t7 7M15 5c5 0 5 7 0 7M17 14q5 0 5 6',
  moon:'M21 14A9.4 9.4 0 0 1 10 3 9.2 9.2 0 1 0 21 14ZM18 3v6M15 6h6',
  bell:'M5 13q0-9 7-9t7 9l2 4H3l2-4M10 20q2 4 4 0M11 3V2h2v1',
  zoom:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6M7 12h10M12 7v10',
  square:'M3 3h18v18H3zM3 12h18M12 3v18',
  hex:'M12 1.5l9.2 5.3v10.4L12 22.5l-9.2-5.3V6.8zM3 7l9 5 9-5M12 12v10',
  heart:'M12 21 3 12C-3 4 8-1 12 7c4-8 15-3 9 5z'
};
const icon=n=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(n==='heart'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(n==='pause'?3.4:1.65)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[n]+'"/></svg>';
icons.combat='M12 1l3.2 6.8L22 11l-6.8 3.2L12 22l-3.2-7.8L2 11l6.8-3.2z M3 2l2.5 2.5M21 2l-2.5 2.5M3 21l2.5-2.5M21 21l-2.5-2.5';
icons.bolt='M14.5 1 4 13h7l-2 10 11-13h-7z';
icons.pulse='M12 2v4m0 12v4M2 12h4m12 0h4M4 4l3 3m10 10 3 3m0-16-3 3M7 17l-3 3M12 7l5 5-5 5-5-5z';
icons.shield='M12 2C9 5 6 5 3 5q0 13 9 17 9-4 9-17-6 0-9-3zM8 12l3 3 5-6';
icons.end='M5 2h14M5 22h14M7 2v4q0 3 5 6-5 3-5 6v4M17 2v4q0 3-5 6 5 3 5 6v4M10 7h4m-4 11 2-2 2 2';
icons.updates='M12 2v13m-6-6 6 6 6-6M3 15v6h18v-6';
icons.list='M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5';
icons.up='M12 21V4M5 11l7-7 7 7';
