// Rounded enamel badges in the same palette as the map buttons.
// Paths are self-contained, so dozens of badges can share a page without SVG ID collisions.
const gold = '<circle cx="24" cy="24" r="13" fill="#ffab37"/><circle cx="23" cy="22" r="10.8" fill="#ffe164" stroke="none"/><path d="M16 21q1-5 6-6" stroke="#fff9c5" stroke-width="3"/>';
const rays = Array.from({ length: 8 }, (_, i) =>
  '<path d="M24 3v4" stroke="#ffbe40" stroke-width="4.5" transform="rotate(' + i * 45 + ' 24 24)"/>').join('');
const sun = rays + gold;
const star = '<path d="m35 4 2.6 6.1L44 13l-6.4 2.4L35 22l-2.6-6.6L26 13l6.4-2.9Z" fill="#ffe979"/>';
const moon = '<path d="M24 4a19.7 19.7 0 1 0 19.5 22A17 17 0 0 1 24 4Z" fill="#f9ac4b"/><path stroke="none" fill="#ffe481" d="M21 6a18 18 0 0 0-13 17q4 19 28 10l4-5Q18 29 21 6"/><path d="M10 21q1-6 6-9" stroke="#fff8d3" stroke-width="3"/>' + star;
const cloud = '<path d="M12 35a9.5 9.5 0 1 1 0-19 12.2 12.2 0 0 1 23.4 1.4A8.8 8.8 0 1 1 37 35Z" fill="#aed5f5"/><path d="M12 30q-7 0-7-6t8-6Q16 8 24 9q8 1 10 11 7-2 9 6-1 4-8 4Z" fill="#fffdfa" stroke="none"/>';
const smallCloud = '<g transform="translate(1 -3) scale(.96)">' + cloud + '</g>';
const drops = '<path d="m13 35-3 6m15-6-3 8m15-8-3 6" stroke="#2689d3" stroke-width="4"/><path d="m13 34-2 4m14-4-2 5m14-5-2 4" stroke="#90e4ff" stroke-width="2"/>';
function behind(part) {
  return '<g transform="translate(12 0) scale(.71)">' + part + '</g><g transform="translate(0 10) scale(.9)">' + cloud + '</g>';
}
function horizon(rising) {
  return '<path fill="#ffd668" d="M7 35a17 17 0 0 1 34 0Z"/><path stroke="#ff9d36" stroke-width="3" d="m4 21 4 3m32 0 4-3M3 36h42M12 42h24"/><path stroke="#29415d" stroke-width="3" d="M24 4v19' +
    (rising ? 'M17 11l7-7 7 7' : 'M17 16l7 7 7-7') + '"/>';
}
const shapes = {
  rays: sun, moon, weather: behind(sun), nightClouds: behind(moon),
  clouds: '<g transform="translate(6 0) scale(.84)">' + cloud + '</g><g transform="translate(0 9) scale(.9)">' + cloud + '</g>',
  drizzle: smallCloud + drops,
  storm: smallCloud + '<path fill="#ffc23f" d="M23 20h11l-7 10h7L16 46l4-12h-7Z"/><path d="m24 22-6 9h5l-2 7 9-7h-6l6-9Z" stroke="none" fill="#fff277"/>',
  snow: smallCloud + [10,24,38].map((x,i) => '<path transform="translate(' + x + ' ' + (i === 1 ? 40 : 36) + ')" d="M0-5V5M-4-2.5l8 5m-8 0 8-5" stroke="#489bdb" stroke-width="2.7"/>').join(''),
  fog: smallCloud + '<path stroke="#81a2bf" stroke-width="3.8" d="M4 29h29M15 36h28M5 43h23"/>',
  wind: '<path d="M5 16h16a6 6 0 1 0-6-6M4 24h33a6 6 0 1 0-6-6M9 32h17a5 5 0 1 1-5 5" stroke="#387fa3" stroke-width="4.5"/>',
  drop: '<path d="M24 3Q9 22 9 29a15 15 0 0 0 30 0Q39 22 24 3Z" fill="#3aa5ee"/><path d="M24 6Q12 22 12 28a12 10 0 0 0 24 0Q36 22 24 6" stroke="none" fill="#75dafa"/><path d="m16 28 3-6" stroke="#fff" stroke-width="4"/>',
  sunrise: horizon(true), sunset: horizon(false),
  calendar: '<rect x="5" y="8" width="38" height="36" rx="7" fill="#fffdf6"/><path d="M5 20v-5q0-7 7-7h24q7 0 7 7v5Z" fill="#ff8878"/><path stroke-width="4" d="M15 4v9M33 4v9"/><path stroke="#57b699" stroke-width="4" d="m16 31 5 5 10-10"/>',
  clock: '<circle cx="24" cy="24" r="20" fill="#68bcd4"/><circle cx="24" cy="24" r="16" fill="#fffdf3"/><path stroke-width="4" d="M24 14v11l7 4"/><circle cx="24" cy="25" r="3" fill="#ffb04d"/>'
};
export function weatherIcon(name) {
  return '<svg class="sky-art" aria-hidden="true" viewBox="0 0 48 48" fill="none" stroke="#243d59" stroke-width="2.15" stroke-linejoin="round" stroke-linecap="round">' +
    (Object.hasOwn(shapes, name) ? shapes[name] : shapes.weather) + '</svg>';
}
