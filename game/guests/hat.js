import * as T from 'three';
import {part} from '../characters.js';

// A few coloured bands give the woven crown, rolled edge and underside
// their own silhouette. The trim and the ties share one draw with the crown.
function straw(radius, height) {
  const positions = [], normals = [], colors = [], indices = [];
  const count = 24;
  const rows = [
    // radial fraction, height, slope of normal, colour
    [0, height, 0, 0xffda88],
    [.54, height * .46 + .022, .62, 0xffe2a2],
    [.981, .009, .76, 0xf6d18b],
    [1.016, .002, 2, 0xffdc8a],
    [1.012, -.017, -2, 0xac662f],
    [.971, -.004, -.76, 0xf4c976],
    [0, height - .01, 0, 0xbc8744]
  ];
  for (const [j, [r, y, slope, tint]] of rows.entries()) {
    const base = new T.Color(tint);
    const vertical = (j < 4 ? 1 : -1) / Math.hypot(slope, 1);
    for (let i = 0; i < count; i++) {
      const a = 2 * Math.PI * i / count, x = Math.sin(a), z = Math.cos(a);
      positions.push(x * r * radius, y, z * r * radius);
      normals.push(x * vertical * slope, vertical, z * vertical * slope);
      const light = r && i % 2 ? .88 : 1;
      colors.push(base.r * light, base.g * light, base.b * light);
      if (!j) continue;
      const k = j * count + i, next = j * count + (i + 1) % count;
      if (j > 1) indices.push(k - count, k, next - count);
      if (r) indices.push(next - count, k, next);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  return g;
}

export function addHat(head, name) {
  const robot = name === 'doraemon';
  const points = robot
    ? [[.537,.361,.041],[.544,.17,.084],[.515,.017,.119],[.463,-.143,.169],
       [.381,-.267,.201],[.277,-.361,.207],[.17,-.403,.209],[0,-.422,.231]]
    : [[.356,.26,.034],[.34,.138,.09],[.318,.012,.116],[.283,-.086,.113],
       [.222,-.193,.138],[.119,-.269,.135],[0,-.297,.108]];
  const curve = points.slice(0,-1).map(([x,y,z]) => new T.Vector3(-x,y,z));
  curve[0].set(...(robot ? [-.535,.37,.037] : [-.364,.241,.04]));
  for (const p of points.slice().reverse()) curve.push(new T.Vector3(...p));
  const ties = new T.TubeGeometry(new T.CatmullRomCurve3(curve), 18, robot ? .025 : .021, 4);
  const hat = part(head, ({add}) => {
    if (robot) add(straw(.693,.448), 0xffffff, 0,.237,-.054, 1,1,1, -.411,0,-.012);
    else add(straw(.552,.352), 0xffffff, 0,.124,-.024, 1,1,1, -.245,0,.034);
    add(ties, robot ? 0xf54893 : 0x7841b9);
  });
  hat.name = 'NonLa';
  return hat;
}
