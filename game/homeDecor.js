import * as T from 'three';

// A swatch has its own material per room, independent of the static furniture.
const colors = {
  sofa: [[0x367361,0x6fb694,0x94d4af],[0xaa5547,0xe98777,0xffb497],
    [0xb26b24,0xe9a23c,0xffcf70],[0x46658e,0x72a2ce,0xa7cbef]],
  rug: [[0x337e74],[0xb36349],[0xa376aa],[0x446e9f]],
  bed: [[0x5688ca,0x8fbaf3],[0xe58591,0xffbdc1],[0x7da571,0xb3d09a],[0xe7b155,0xffde94]]
};

export function homeDecor({ box, group, cylinder, oval }) {
  const materials = new Map();
  const gifts = new Map();
  let print, source = '';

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
    // The default portrait remains visible if a saved image is missing or unreadable.
    for (const s of [-1,1]) {
      oval(f,s<0?0x7b2d41:0x312631,s*.132,.014,.065,.132,.172,.018);
      oval(f,0xffc899,s*.132,-.028,.078,.092,.095,.016);
      for(const dx of [-.038,.038]) oval(f,0x493332,s*.132+dx,-.014,.093,.012,.017,.006);
    }
    print = new T.Mesh(new T.PlaneGeometry(.598,.448),new T.MeshBasicMaterial());
    print.name = 'memoryPrint';
    print.userData.dynamic = true;
    print.position.z = .102;
    print.visible = false;
    f.add(print);
  }

  function photo(url) {
    if (url === source) return;
    source = url;
    print.visible = false;
    print.material.map?.dispose();
    print.material.map = null;
    if (typeof Image === 'undefined' || !/^data:image\/(?:jpeg|webp|png);base64,/.test(url)) return;
    const image = new Image();
    image.onload = () => {
      if (url !== source) return;
      print.material.map?.dispose();
      const map = new T.Texture(image);
      map.colorSpace = T.SRGBColorSpace;
      // Center crop a portrait or landscape keepsake inside the 4:3 mat.
      const ratio = image.naturalWidth / image.naturalHeight * .75;
      map.repeat.set(Math.min(1,1 / ratio), Math.min(1,ratio));
      map.offset.set((1 - map.repeat.x) * .5,(1 - map.repeat.y) * .5);
      map.needsUpdate = true;
      print.material.map = map;
      print.material.needsUpdate = true;
      print.visible = true;
    };
    image.src = url;
  }

  function giftTable(parent, x, y, z) {
    const ivory = 0xfff1d5, rose = 0xcf4965, gold = 0xffaf35;
    for (const kind of ['coffee','letter','flowers','breakfast']) {
      const g = group(parent, x, y, z, -.26);
      g.name = 'gift-' + kind;
      if (kind === 'letter') {
        box(g,0xf1ab96,0,.026,0,.535,.052,.366,.025);
        box(g,ivory,0,.058,0,.515,.015,.342);
        for(const s of [-1,1]) {
          box(g,0xdf957e,s*.134,.071,-.067,.283,.014,.019).rotation.y = s*.455;
          oval(g,rose,s*.034,.081,.02,.056,.021,.079).rotation.y = -s*.7;
        }
      } else if(kind === 'coffee') {
        cylinder(g,0x3f8a7a,0,.023,0,.255,.046);
        cylinder(g,ivory,0,.177,0,.161,.265);
        cylinder(g,0x844a32,0,.311,0,.141,.022);
        const handle = new T.Mesh(new T.TorusGeometry(.077,.022,6,16),
          new T.MeshLambertMaterial({color:ivory}));
        handle.position.set(.166,.187,0);
        g.add(handle);
        for(const s of [-1,1]) oval(g,ivory,s*.028,.326,0,.041,.012,.061).rotation.y=-s*.7;
      } else if (kind === 'flowers') {
        cylinder(g,0xda8b76,0,.169,0,.139,.335);
        cylinder(g,ivory,0,.227,0,.143,.062);
        for(let i=0; i<7; i++) {
          const a=i*2.4, r=i ? .144 : 0;
          oval(g,[rose,ivory,gold][i%3],r*Math.cos(a),i ? .372+.05*Math.cos(i) : .504,r*Math.sin(a),.124,.106,.131);
        }
        for(const s of [-1,1]) oval(g,0x618944,s*.174,.311,0,.171,.056,.086).rotation.z=.35*s;
      } else {
        cylinder(g,ivory,0,.041,0,.302,.082);
        box(g,0xc17b3c,-.054,.12,0,.313,.089,.363,.043);
        oval(g,ivory,-.054,.165,0,.16,.023,.139);
        oval(g,gold,-.054,.19,0,.08,.038,.08);
        for(const s of [-1,1]) oval(g,rose,.163,.128,s*.074,.073,.065,.074);
      }
      g.traverse(item => { item.userData.dynamic = true; item.castShadow = false; });
      g.visible = false;
      gifts.set(kind, g);
    }
    return gifts.get('coffee');
  }

  function setDecor(next = {}) {
    if (!next || typeof next !== 'object') return;
    for (const {category, shade, material} of materials.values()) {
      if (!(category in next)) continue;
      const index = next[category];
      const swatch = Number.isInteger(index) && colors[category][index] ? index : 0;
      material.color.setHex(colors[category][swatch][shade]);
    }
    if ('gift' in next) for (const [kind, node] of gifts) node.visible = kind === next.gift;
    if ('photo' in next) photo(next.photo || '');
  }
  return { textile, frame, giftTable, setDecor };
}
