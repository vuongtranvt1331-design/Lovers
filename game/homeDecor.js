import * as T from 'three';

// One static texture for both orientations and every furniture preview.
let cofiPortrait;
function framedPhoto(parent) {
  if (typeof document === 'undefined') return;
  cofiPortrait ??= new T.TextureLoader().load('assets/cofi-frame.webp');
  cofiPortrait.colorSpace = T.SRGBColorSpace;
  const print = new T.Mesh(new T.PlaneGeometry(.60,.45), new T.MeshBasicMaterial({map:cofiPortrait}));
  print.position.set(0,0,.104);
  print.userData.dynamic = true;
  print.name = 'cofiPortrait';
  parent.add(print);
}

// A swatch has its own material per room, independent of the static furniture.
const colors = {
  sofa: [[0x367361,0x6fb694,0x94d4af],[0xaa5547,0xe98777,0xffb497],
    [0xb26b24,0xe9a23c,0xffcf70],[0x46658e,0x72a2ce,0xa7cbef]],
  rug: [[0x337e74],[0xb36349],[0xa376aa],[0x446e9f]],
  bed: [[0x5688ca,0x8fbaf3],[0xe58591,0xffbdc1],[0x7da571,0xb3d09a],[0xe7b155,0xffde94]]
};

export function homeDecor({ box, group }) {
  const materials = new Map();

  function textile(node, category, shade) {
    const key = category + shade;
    if (!materials.has(key)) {
      materials.set(key, {
        category, shade, material:new T.MeshLambertMaterial({color:colors[category][0][shade]})
      });
    }
    node.material = materials.get(key).material;
    node.userData.dynamic = true;
    node.userData.textile = category;
  }

  function frame(parent, x, y, z) {
    const f = group(parent, x, y, z, -.135);
    f.rotation.x = -.45;
    box(f,0xb07444,0,0,0,.78,.599,.087,.04);
    box(f,0xfff4df,0,0,.039,.687,.515,.025);
    box(f,0xc5dfdc,0,0,.055,.598,.448,.019);
    framedPhoto(f);
  }

  function setDecor(next = {}) {
    if (!next || typeof next !== 'object') return;
    for (const {category, shade, material} of materials.values()) {
      if (!(category in next)) continue;
      const index = next[category];
      const swatch = Number.isInteger(index) && colors[category][index] ? index : 0;
      material.color.setHex(colors[category][swatch][shade]);
    }
  }
  return { textile, frame, setDecor };
}
