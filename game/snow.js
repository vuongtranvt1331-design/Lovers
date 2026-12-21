import * as THREE from './three.module.js';

// A single layer of flat snow. The building floors, paths and garden stones
// sit above the turf, so their own depth naturally cuts the patches back.
export function createSnow() {
  const positions = [], colors = [], indices = [];
  const ice = new THREE.Color(0xe3f5ff);
  const white = new THREE.Color(0xffffff);
  let seed = 3657;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  // A faint cold edge and a gently scalloped outline, all at the same height.
  function patch(x, y, z, rx, rz, angle = 0) {
    const first = positions.length / 3;
    const count = rx > .31 ? 13 : 6;
    const c = Math.cos(angle), s = Math.sin(angle);
    const phase = rand() * Math.PI * 2;
    positions.push(x, y, z);
    colors.push(white.r, white.g, white.b);
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      const r = .91 + .091*Math.sin(a*3 + phase) + .074*Math.cos(a*5 - phase) + .07*rand();
      const u = rx*r*Math.cos(a), v = -rz*r*Math.sin(a);
      const dx = u*c - v*s, dz = u*s + v*c;
      positions.push(x+dx,y,z+dz);
      colors.push(ice.r, ice.g, ice.b);
      indices.push(first,first+1+i,first+1+((i+1)%count));
    }
  }
  function strip(x, y, z, length, count, size, vertical = false) {
    const angle = vertical ? Math.PI/2 : 0;
    for (let i = 0; i < count; i++) {
      // Neighbouring patches sometimes meet, sometimes leave a larger thawed gap.
      const along = ((i + .5 + .56*(rand()-.5))/count - .5)*length;
      const across = (rand()-.5)*size*.85;
      const w = length/count * (.16 + rand()*.48);
      const d = size * (.32 + rand()*.6);
      const px = x + (vertical ? across : along), pz = z + (vertical ? along : across);
      patch(px,y,pz,w,d,angle + .35*(rand()-.5));
      const offset = (rand()<.5 ? -1 : 1)*(d + .15*size);
      patch(px + (vertical ? offset : 0),y,pz + (vertical ? 0 : offset),w*.24,d*.21,angle);
    }
  }

  // The shared yard surface is at -0.21, below the 18 × 10 interior.
  for (const side of [-1,1]) {
    strip(0,-.195,side*5.89,18.6,13,.59);
    strip(0,-.195,side*7.22,19.4,10,.65);
    strip(0,-.195,side*9.49,20,12,.75);
    strip(9.52*side,-.195,0,11.64,9,.43,true);
    strip(10.85*side,-.195,0,15.8,12,.33,true);
    strip(11.49*side,-.064,0,23.5,14,.22,true);
    strip(16.03*side,-.138,0,24,12,.18,true);
  }
  const shared = indices.length;
  // Register extra clearings as index ranges. Switching place changes the
  // draw range only; it never rebuilds meshes or accumulates particles.
  const ranges = new Map();
  function clearing(place, paint) {
    const start = indices.length;
    for (let i=0;i<shared;i++) indices.push(indices[i]);
    paint();
    ranges.set(place, [start, indices.length-start]);
  }
  clearing('park', () => {
    // Below the running surface, pond, gym deck and benches.
    for (const side of [-1,1]) {
      strip(.09,.007,side*2.05,13.2,10,.405);
      strip(8.04*side,.007,0,9.2,8,.42,true);
      strip(2.14*side,.007,0,3.4,4,.29,true);
    }
    strip(0,.007,.24,3.6,4,.314);
  });
  clearing('garden', () => {
    strip(0,.011,-3.74,15.8,10,.52);
    strip(.23,.011,4.24,16.9,13,.45);
    for (const side of [-1,1]) {
      strip(8.04*side,.011,0,7.8,7,.41,true);
      strip(2.93*side,.011,-.26,5.42,5,.36,true);
    }
    // Leave the open fire and the centre of the bonsai clearing bare.
    strip(.17,.011,-2.57,3.71,4,.36);
    strip(.05,.011,2.57,3.21,3,.32);
    strip(5.87,.011,3.26,3.96,4,.32);
  });
  clearing('town', () => {
    strip(0,.057,1.04,17.3,15,.158);
    strip(0,.057,4.89,17.4,14,.136);
    strip(0,.015,.61,17.5,12,.247);
    strip(6.06,.031,-.256,5.3,5,.34);
    strip(8.58,.031,-2.068,4.11,4,.214,true);
    strip(-8.76,.015,-2.107,4.57,5,.166,true);
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({vertexColors:true}));
  mesh.name = 'groundSnow';
  mesh.visible = false;
  mesh.receiveShadow = true;
  let current;
  function update(place, enabled) {
    mesh.visible = Boolean(enabled && place);
    if (!mesh.visible || current === place) return;
    current = place;
    const range = ranges.get(place);
    geometry.setDrawRange(range?.[0] ?? 0,range?.[1] ?? shared);
  }
  return {mesh, update};
}
