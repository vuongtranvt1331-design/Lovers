// Hand-drawn enamel pins. One pictogram per area; the whole button remains tappable.
const art = {
  bed: '<path fill="#ffbf42" d="M13 3a9 9 0 1 0 8 11A8 8 0 0 1 13 3Z"/><path fill="#ffda6c" d="m18 2 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>',
  books: '<path fill="#df8c52" d="M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1Z"/><path fill="#fff6cc" d="M3 4q4-2 9 1 5-3 9-1v13q-4-2-9 1-5-3-9-1Z"/><path d="M12 5v13M5 8h4m6 0h4M5 11h3m7 0h3" />',
  kitchen: '<path fill="#da8b55" d="M4 9h16v8q0 4-4 4H8q-4 0-4-4z"/><path d="M1 12h3m16 0h3M10 5h4" stroke-width="2.4"/><path fill="#ffc074" d="M3 10q1-4 9-4t9 4Z"/><path stroke="#fff2ba" d="M7 13v3"/>',
  bath: '<rect x="2" y="10" width="18" height="10" rx="5" fill="#faa89b"/><path fill="#ffd9c1" d="M7 10h9q6 2 0 5H7q-6-2 0-5Z"/><g fill="#bdeae6"><circle cx="8" cy="8" r="3.5"/><circle cx="15" cy="4" r="2.2"/><circle cx="19" cy="10" r="2.5"/></g>',
  desk: '<rect x="4" y="4" width="16" height="12" rx="2" fill="#597984"/><path fill="#acf0ec" d="M6 6h12v8H6z"/><path fill="#a1bac7" d="M4 16h16l2 3q0 1-2 1H4q-2 0-2-1Z"/><path d="m8 10 2-2" stroke="white"/>',
  sofa: '<rect x="4" y="5" width="16" height="12" rx="4" fill="#91d6ae"/><path fill="#53af94" d="M2 12q2-4 5 0v2h10v-2q3-4 5 0v5q0 2-2 2H4q-2 0-2-2Z"/><path d="M5 19v2m14-2v2"/><path fill="#ffca6a" d="m6 9 5-1 1 5-5 1Z"/>',
  track: '<path fill="#ee8a58" d="M4 6l6 1 3 5 7 2q3 1 2 5H3Q1 12 4 6Z"/><path d="M2 16h20" stroke="#fff7dc" stroke-width="2.2"/><path d="m8 10 3-2m-1 5 3-2"/>',
  pond: '<path fill="#f5a862" d="M17 12Q10 1 3 12q7 11 14 0L22 17V7Z"/><path d="M8 12h.1" stroke-width="2.4"/><circle cx="5" cy="5" r="2" fill="#88dbdc"/><path d="M4 20q3-2 7 0t7 0" stroke="#459eb9"/>',
  bench: '<path d="M6 10v10m12-10v10" stroke-width="2"/><rect x="3" y="5" width="18" height="7" rx="1.5" fill="#f6bb80"/><rect x="2" y="14" width="20" height="3.5" rx="1" fill="#de8055"/>',
  gym:'<g transform="rotate(-30 12 12)" fill="#7898b1"><path d="M1 10h22v4H1Z" fill="#cdc8ac"/><rect x="3" y="5" width="4" height="14" rx="1.5"/><rect x="17" y="5" width="4" height="14" rx="1.5"/></g>',
  coffee:'<path d="M18 11h2q5 1 0 5h-3M8 6q2-1 0-4m5 4q2-2 0-4"/><path fill="#8ec6a0" d="M4 9h14v5a7 6 0 0 1-14 0Z"/><path d="M3 20h17"/><ellipse fill="#9e5934" cx="11" cy="9" rx="7" ry="2"/>',
  classroom:'<path fill="#e8a769" d="M2 4h20v14H2Z"/><path fill="#4b8875" d="M4 6h16v10H4Z"/><path d="m7 13 3-4 3 4Zm8 0h2" stroke="#fcf8dc"/><path d="m6 18-2 3m14-3 2 3"/>',
  meeting:'<g fill="#f9ae81"><circle cx="6" cy="7" r="3"/><circle cx="18" cy="7" r="3"/></g><path fill="#8cbfb7" d="M1 18q0-13 11-4 11-9 11 4Z"/><rect x="3" y="17" width="18" height="3" rx="1" fill="#d89b61"/>',
  shop:'<path fill="#f4ba6e" d="M4 8h16l2 13H2Z"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/><path fill="#ee7977" d="M12 14c-5-4-6 1 0 4 6-3 5-8 0-4Z"/>',
  car:'<circle cx="5" cy="17" r="3" fill="#929a9b"/><circle cx="19" cy="17" r="3" fill="#929a9b"/><path d="M5 17h10l3-7-3-5h-3" stroke-width="2.3"/><path fill="#7acfc2" d="M1 15q3-8 9-5l2 5Zm13-2 3-7q4 2 2 7Z"/><path d="M3 9h7" stroke-width="2.5"/>',
  flowers:'<path fill="#7dbc74" d="M12 22Q3 22 2 13q10 0 10 9 0-9 10-9-2 9-10 9Z"/><path fill="#fcaba1" d="M12 17Q3 14 5 4l4 3 3-5 3 5 4-3q2 11-7 13Z"/>',
  letter:'<rect x="2" y="5" width="20" height="14" rx="2" fill="#fff3c9"/><path d="m3 6 9 7 9-7"/><path fill="#f78383" d="M12 12c-6-5-7 1 0 5 7-4 6-10 0-5Z"/>',
  camera:'<path fill="#78bd9d" d="M2 7h5l2-3h6l2 3h5v13H2Z"/><circle cx="12" cy="13" r="5" fill="#fff6de"/><circle cx="12" cy="13" r="3" fill="#688599"/><path d="M18 10h1"/>',
  album:'<path fill="#eba57e" d="M5 3h16v18H5z"/><path d="M2 7h4m-4 5h4m-4 5h4"/><path fill="#fff7d9" d="M8 6h10v11H8Z"/><path fill="#8abf9c" d="m9 14 3-4 2 2 2-1 1 3Z"/>'
};
const aliases = { breakfast:'kitchen', library:'books', study:'books', cafe:'coffee', desks:'desk', porch:'sofa', picnic:'kitchen' };
export function miniature(key) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="#724d35" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">' +
    (art[aliases[key] || key] || art.flowers) + '</svg>';
}
