const shapes = {
  drop: '<path fill="#84d8ff" stroke="#aeeaff" d="M12 2Q4.8 12 4.8 15a7.2 7.2 0 0 0 14.4 0Q19 11 12 2Z"/>',
  rays: '<g stroke="#ffcb59"><circle cx="12" cy="12" r="4.3" fill="#ffd35b"/><path d="M12 2v1m0 18v1M2 12h1m18 0h1M5 5l.8.8M19 19l-.8-.8M5 19l.8-.8M19 5l-.8.8"/></g>',
  moon: '<path fill="#ffdc85" stroke="#ffefaf" stroke-width="1" d="M11 2A10 10 0 1 0 22 15 9 9 0 0 1 11 2Z"/><path stroke="none" fill="#faf6e7" d="m18 2 1.2 3L22 6l-2.8 1.1L18 10l-1.1-2.9L14 6l2.9-1Z"/>',
  clouds:
    '<path stroke="#c6e2ff" fill="#e3f3fc" d="M5 18.5a4 4 0 1 1 .4-8A6.4 6.4 0 0 1 18 11a3.8 3.8 0 1 1 .2 7.5Z"/>',
  drizzle:
    '<path stroke="#c5e2f6" fill="#e4f5ff" d="M5 13a3.6 3.6 0 1 1 .5-7A6 6 0 0 1 17 6a3.6 3.6 0 1 1 1 7Z"/><path stroke="#83ddff" d="m6 17-2 4m9-4-2 4m9-4-2 4"/>',
  storm:
    '<path stroke="#99b7d9" fill="#c7e0fb" d="M5 13a3.6 3.6 0 1 1 .5-7A6 6 0 0 1 17 6a3.6 3.6 0 1 1 1 7Z"/><path fill="#ffcb47" stroke="#ffec85" stroke-width="1" d="M12 8h5l-4 6h4L8 23l2-7H6Z"/>',
  settings:
    '<path d="M3 7h6m4 0h8M3 17h11m4 0h3"/><circle cx="10" cy="7" r="2.7"/><circle cx="16" cy="17" r="2.7"/>',
  pause: '<path stroke-width="4.6" d="M8 5v14m8-14v14"/>',
  down: '<path stroke-width="3" d="m6 9 6 6 6-6"/>',
  sound: '<path fill="currentColor" d="M3 9h4l5-4v14l-5-4H3z"/><path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>',
  mute: '<path fill="currentColor" d="M3 9h4l5-4v14l-5-4H3z"/><path d="m16 9 6 6m-6 0 6-6"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  pin: '<path d="M20 10c0 5.2-8 12-8 12S4 15.2 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.4" fill="currentColor"/>',
  check: '<path stroke-width="3" d="m4 12 5 5L20 6"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  heart:
    '<path fill="#ff6286" stroke="#fff8eb" stroke-width="1.5" d="M12 22 3.2 13C-3 5 7 0 12 6 17 0 27 5 20.8 13Z"/>',
  rotate:
    '<rect x="3" y="7" width="18" height="11" rx="2.4"/><path d="M6 11v3m2-10q8-5 12 0m-3 .3H20V1M4 21q8 5 12 0M4 24v-3h3" stroke-width="1.5"/>',
  weather:
    '<g stroke="#ffcd4f" stroke-width="2"><circle cx="10.8" cy="10.5" r="5.9" fill="#ffbd32"/><path d="M10.8 1v1M4 3.7l.8.8M1 10.5h1M17.8 3.7l-.8.8M20.6 10h-1M4 17.5l.8-.8M10.8 20v-1"/></g><path d="M7.7 21a3.4 3.4 0 1 1 1.9-6.2 5.6 5.6 0 0 1 10.8.4c4.9-.3 5.1 5.8.4 5.8Z" fill="#b8dff4" stroke="none"/><path d="M7.6 19.7a2.9 2.9 0 1 1 2-5 5.4 5.4 0 0 1 10.8.4c4-.2 4.5 4.6.3 4.6Z" fill="#fff" stroke="none"/>'
};
const lens = (plus) => `
  <g stroke="#fffdf3">
    <path d="M24 24l9 9" stroke-width="13"/>
    <circle cx="16" cy="16" r="12" stroke-width="7"/>
  </g>
  <path d="M23 23l10 10" stroke-width="9"/>
  <path d="M24 24l9 9" stroke="#ee8b39" stroke-width="4.7"/>
  <path d="M25 24l8 8" stroke="#ffdb72" stroke-width="2.6"/>
  <circle cx="16" cy="16" r="12" fill="#70cde4" stroke-width="2.8"/>
  <circle cx="15.6" cy="14.5" r="9" fill="#bff4fa" stroke="none"/>
  <path d="M8.6 12.2Q10.2 8.8 14 8" stroke="#fff" stroke-width="2.3"/>
  <path d="M10.3 16h11.4${plus ? 'M16 10.3v11.4' : ''}" stroke-width="3.4"/>`;
const art = {
  zoomIn: lens(true),
  zoomOut: lens(false),
  locate: `
    <path d="M4 17 36 4 23 36l-5-13Z" stroke="#fffdf3" stroke-width="7.5"/>
    <path d="M4 17 36 4 23 36l-5-13Z" fill="#ffd656" stroke-width="3"/>
    <path d="m19 22 14-15-9.9 24.6Z" fill="#f39635" stroke="none"/>
    <path d="m11 16.6 12-5" stroke="#fff5bc" stroke-width="2.1"/>`,
  garden:
    '<path fill="#b36d47" d="M18 26q9-6-2-10l3-6h4l-2 5 5 3 3-4 2 2-4 5-5 6z"/><path fill="#61c489" d="M6 18a5 5 0 0 1 3-9q1-6 8-3 8-9 13 1 8 4 1 8H17q-5 6-11 3Z"/><path fill="#80da91" d="M27 22q-7-6 2-8 3-5 7 0 6 7-3 8z"/><path fill="#ff909e" d="M5 25h30l-4 10H9Z"/><rect x="4" y="24" width="32" height="5" rx="2" fill="#ffc6ae"/><path stroke="#ffe692" stroke-width="3" d="M12 11h1m8-3h1m8 10h1"/>',
  notes:
    '<rect x="7" y="4" width="28" height="33" rx="4" fill="#9774d9"/><rect x="7" y="2" width="28" height="31" rx="4" fill="#c8acff"/><path fill="#fff9db" d="M13 7h17v20H13z"/><path d="M4 9h6m-6 8h6m-6 8h6M17 12h9m-9 5h6"/><path fill="#ffcf57" d="m19 30 1-6 13-13 5 5-13 13z"/><path fill="#ff8e94" d="m30 14 3-3 5 5-3 3z"/>',
  home: '<path fill="#f4aa69" d="M28 4h6v12h-6z"/><path fill="#ffe5a6" d="M6 18 20 5l14 13v17H6Z"/><path fill="#ec6250" d="M2 17 18 3q2-2 4 0l16 14-3 4L20 9 5 21z"/><path fill="#a25d44" d="M15 35V25a5 5 0 0 1 10 0v10"/><circle fill="#75d2de" cx="20" cy="15.5" r="3"/><path fill="#7ad36e" d="M3 35q-2-7 4-7 4-5 7 7zm24 0q1-9 6-6 7-1 4 6z"/>',
  park: '<ellipse fill="#87ce61" cx="20" cy="34" rx="17" ry="3"/><path fill="#bd8050" d="M12 33V18h5v15zm15 0V20h4v13z"/><path fill="#46b788" d="M24 25q-5-5-1-10 2-11 10-6 5 4 5 11 0 8-14 5z"/><path fill="#68c956" d="M7 24q-8-4-2-12Q5 2 15 2q9 0 10 10 6 8-1 12-5 4-9 1-3 2-8-1z"/><path stroke="#c2e979" stroke-width="3" d="M9 12q1-5 6-5"/><path d="M14 30V18m0 5-4-4m4 6 5-5"/>',
  school:
    '<path fill="#ffd578" d="M3 16h34v19H3z"/><path fill="#75ceda" d="M6 20h5v6H6zm23 0h5v6h-5z"/><path fill="#fe8156" d="M3 11h34l2 6H1z"/><path fill="#fff1c2" d="M13 13 20 6l7 7v22H13z"/><path fill="#ee5f49" d="M10 13 20 3l10 10-2 3-8-7-8 7z"/><circle fill="white" cx="20" cy="18" r="4"/><path d="M20 16v2l2 1"/><path fill="#588dad" d="M17 35V25h6v10z"/>',
  town: '<path fill="#ffe4b0" d="M4 14h32v21H4z"/><path fill="#80dbe0" d="M8 22h12v8H8zm16 13V22h8v13"/><path fill="#ff705f" d="M2 14 6 5h28l4 9q0 7-7 4-4 3-7 0-4 3-8 0-4 3-7 0-7 3-7-4Z"/><path fill="#fff6dc" d="m9 14 3-9h5l-1 9q-2 7-7 4zm15 0L23 5h5l3 9v4q-4 3-7 0Z"/><path d="M3 14h35M2 35h36"/>'
};
export function icon(name) {
  const colored = name in art;
  return (
    '<svg aria-hidden="true" viewBox="0 0 ' +
    (colored ? '40 40' : '24 24') +
    '" fill="none" stroke="' +
    (colored ? '#283849' : 'currentColor') +
    '" stroke-linecap="round" stroke-linejoin="round" stroke-width="' +
    (colored ? '1.75' : '2.4') +
    '">' +
    (art[name] || shapes[name]) +
    '</svg>'
  );
}
