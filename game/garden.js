import * as THREE from 'three';
import { makeProp } from './props.js';

export function garden() {
  const yard = new THREE.Group();
  const box = new THREE.BoxGeometry();
  const ball = new THREE.DodecahedronGeometry(1, 0);
  const foliage = new THREE.DodecahedronGeometry(1, 1);
  const pole = new THREE.CylinderGeometry(0.72, 1, 1, 9);
  const stone = new THREE.CylinderGeometry(1, 1, 1, 8);
  const materials = new Map();
  const models = new Map();
  let seed = 3785;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function shape(geometry, color, x, y, z, w, h, d, cast = true) {
    if (!materials.has(color)) materials.set(color, new THREE.MeshLambertMaterial({ color }));
    const mesh = new THREE.Mesh(geometry, materials.get(color));
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    yard.add(mesh);
    return mesh;
  }
  function prop(key, x, z, scale = 1, rotation = 0) {
    if (!models.has(key)) models.set(key, makeProp(key));
    const model = models.get(key).clone();
    model.scale.setScalar(scale);
    model.position.set(x, -0.2, z);
    model.rotation.y = rotation;
    yard.add(model);
  }

  function tree(x, z, size, blossom = false) {
    const colors = blossom
      ? [0xd67078, 0xf79b9e, 0xffb8ad, 0xffc8b9]
      : random() < 0.5
        ? [0x427956, 0x659b60, 0x90bd64, 0xadce7b]
        : [0x2f7f69, 0x4f9f76, 0x79c17d, 0x99d788];
    shape(pole, 0x9e5934, x, 0.66 * size - 0.2, z, 0.225 * size, 1.55 * size, 0.225 * size);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.256;
      shape(
        foliage,
        colors[i % 2],
        x + Math.cos(a) * 0.66 * size,
        1.5 * size,
        z + Math.sin(a) * 0.66 * size,
        0.84 * size,
        0.85 * size,
        0.84 * size
      ).rotation.y = a;
    }
    shape(foliage, colors[2], x, 2.22 * size, z, 1.27 * size, 1.15 * size, 1.25 * size);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.44;
      shape(
        foliage,
        colors[i === 2 ? 3 : 2],
        x + Math.cos(a) * size * 0.75,
        2.1 * size,
        z + Math.sin(a) * size * 0.75,
        0.68 * size,
        0.67 * size,
        0.69 * size
      );
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      shape(
        ball,
        blossom ? 0xffe0d3 : 0xff9247,
        x + Math.cos(a) * 1.33 * size,
        (1.71 + random() * 0.55) * size,
        z + Math.sin(a) * 1.33 * size,
        0.122 * size,
        0.123 * size,
        0.126 * size
      );
    }
  }

  const lawn = 0xa8d683;
  shape(box, lawn, 0, -0.44, 0, 90, 0.46, 80, false);
  // The northern edge frames the portrait house with a little orchard.
  for (const x of [14]) {
    shape(box, 0x8b9795, x, -0.22, 0, 4.5, 0.132, 42, false);
    for (let z = -19; z <= 19; z++) {
      shape(box, 0xffebc8, x - Math.sign(x) * 2.13, -0.14, z, 1.25, 0.12, 0.982);
      if (z % 3 === 0) shape(box, 0xfff2ce, x, -0.14, z, 0.1, 0.034, 1.43, false);
    }
    shape(box, 0xfff2ce, x - Math.sign(x) * 1.18, -0.14, 0, 0.075, 0.033, 42, false);
  }

  for (let i=-3;i<=3;i++) {
    tree(-13.72-.46*Math.sin(i),i*2.32,1.32+.19*Math.cos(i+2),i===-1 || i===3);
    tree(-11.53,i*2.36+1.14,.78+.12*Math.sin(i),i===1);
  }
  // The road, cottage gates and winding footpaths frame the playable rectangle.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      prop('fence', side * 11.16, -6.95 + 2.04 * i, 0.945, (-side * Math.PI) / 2);
    }
    for (let i = 0; i < 4; i++) prop('fence', side * (1.24 + 2.23 * i), -6.97, 1.047, 0);
    for (let i = 0; i < 3; i++) prop('fence', side * (5.74 + 2.17 * i), 7.66, 1.013, Math.PI);
    for (let i = 0; i < 10; i++) {
      const x = (side < 0 ? -4.41 : 4.04) + Math.sin(i * 0.56) * 0.21;
      shape(stone, i % 2 ? 0xffe3ae : 0xffedc2, x, -0.184, 5.49 + i * 0.72, 0.62, 0.084, 0.357).rotation.y =
        (random() - 0.5) * 0.26;
    }
  }
  prop('mailbox', -5.41, 6.28, 1.05, 0.39);
  prop('lampPost', 10.16, 1.25, 0.88);
  prop('lampPost', -10.32, -2.87, 0.91);
  for (const x of [-7.53, -1.89, 1.39, 6.72]) prop('planter', x, 5.64, 0.85);
  for (let i = -6; i <= 6; i++) tree(i * 2.67 + 0.8, -8.48 - random(), 0.87 + random() * 0.63, i === 2 || i === -3);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) tree(side * 17.35, -8.43 + i * 3.22, 1.4, i === 2);
    tree(side * 10.21, -5.28, 1.14, side < 0);
    tree(side * 10.41, side === 1 ? 4.34 : 0.31, 1.04);
    tree(side * 10.04, 7.18, 1.09, side === 1);
    tree(side * 7.97, 9.54, 1.17, side < 0);
    for (let i = 0; i < 11; i++) {
      const z = i * 1.21 - 6.42;
      shape(foliage, i % 2 ? 0x5ba94c : 0x71bd50, side * 10.23, 0.18, z, 0.614, 0.58, 0.741);
      for (let k = 0; k < 4; k++)
        shape(
          ball,
          [0xffba2a, 0xfffbf3, 0xf96568, 0xffcf3d][k],
          side * (9.96 + random() * 0.5),
          0.633,
          z + random() - 0.5,
          0.106,
          0.113,
          0.113
        );
    }
  }
  for (let i = 0; i < 1100; i++) {
    const x = (random() - 0.5) * 22.3,
      z = (random() - 0.5) * 21;
    if (Math.abs(x) < 9.13 && Math.abs(z) < 5.14) continue;
    if (z > 5 && Math.abs(Math.abs(x) - 4.22) < 0.65) continue;
    if (i % 7 === 0) {
      const color = [0xfffbdf, 0xffba3d, 0xff8277][i % 3];
      for (let k = 0; k < 5; k++) {
        shape(
          ball,
          color,
          x + Math.cos(k * 1.26) * 0.068,
          -0.128,
          z + Math.sin(k * 1.26) * 0.068,
          0.061,
          0.061,
          0.061,
          false
        );
      }
      shape(ball, 0xffad29, x, -0.093, z, 0.042, 0.052, 0.042, false);
    } else {
      shape(ball, i % 2 ? 0x85c65b : 0xb6e779, x, -0.199, z, 0.095, 0.025, 0.065, false).rotation.y = i;
      if (i % 5 === 0) shape(pole, 0x5da94d, x, -0.129, z, 0.045, 0.195, 0.041, false).rotation.z = 0.42;
    }
  }
  return yard;
}
