import * as THREE from 'three';
import { cofiHead, coatBody, bell, fur as catFur, white as catWhite } from './cofiModel.js';
import { isChristmasSeason } from '../js/gameTime.js';

// Local +Z is forward. One mesh per moving part, including its trim and details.
const fabric = new THREE.MeshPhongMaterial({vertexColors: true, specular:0x211b1a, shininess:12});
const sphere = new THREE.SphereGeometry(1, 12, 9);
const bead = new THREE.SphereGeometry(1, 8, 6);
const cube = new THREE.BoxGeometry();
const sides = [-1, 1];
const down = new THREE.Vector3(0, -1, 0);
const ink = 0x39222b;
const cream = 0xfff7dc;
const { sin, cos, PI } = Math;

function joint(parent, x = 0, y = 0, z = 0) {
  const node = new THREE.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// Batch the small shapes in bone space once, keeping an indexed, colored mesh.
export function part(parent, paint) {
  const positions = [], normals = [], colors = [], indices = [];
  const point = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const normal = new THREE.Matrix3();
  const tint = new THREE.Color();

  function add(shape, color, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
    matrix.makeRotationFromEuler(new THREE.Euler(rx, ry, rz));
    matrix.scale(point.set(w, h, d)).setPosition(x, y, z);
    normal.getNormalMatrix(matrix);
    tint.set(color);
    const offset = positions.length / 3;
    const attributes = shape.attributes;
    for (let i = 0; i < attributes.position.count; i++) {
      point.fromBufferAttribute(attributes.position, i).applyMatrix4(matrix);
      positions.push(point.x, point.y, point.z);
      point.fromBufferAttribute(attributes.normal, i).applyNormalMatrix(normal);
      normals.push(point.x, point.y, point.z);
      colors.push(tint.r, tint.g, tint.b);
    }
    for (const index of shape.index.array) indices.push(offset + index);
  }

  function line(color, radius, path, taper = false) {
    const guide = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
    const sculpted = taper && radius >= .055;
    const segments = Math.max(4, (path.length - 1) * (sculpted ? 4 : 3));
    const profile = sculpted ? 10 : 7;
    const tube = new THREE.TubeGeometry(guide, segments, radius, profile);
    if (taper) {
      const vertices = tube.attributes.position;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const center = guide.getPointAt(t);
        const scale = .035 + Math.pow(sin(PI * t), .55);
        for (let j = 0; j <= profile; j++) {
          const k = i * (profile + 1) + j;
          point.fromBufferAttribute(vertices, k).sub(center).multiplyScalar(scale).add(center);
          vertices.setXYZ(k, point.x, point.y, point.z);
        }
      }
      tube.computeVertexNormals();
      // The first and last column share positions but not indices. Blend the
      // normals at this seam so a curved lock has one continuous highlight.
      const n = tube.attributes.normal;
      const end = new THREE.Vector3();
      for (let i=0; i<=segments; i++) {
        const a=i*(profile+1), b=a+profile;
        point.fromBufferAttribute(n,a).add(end.fromBufferAttribute(n,b)).normalize();
        n.setXYZ(a,point.x,point.y,point.z);
        n.setXYZ(b,point.x,point.y,point.z);
      }
    }
    add(tube, color);
  }

  paint({
    add, line,
    box: (...args) => add(cube, ...args),
    ball: (color,x,y,z,w,h,d,...angles) =>
      add(Math.max(w,h,d)<.09 ? bead : sphere, color,x,y,z,w,h,d,...angles),
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, fabric);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function hair({add, ball, line}, ppa) {
  const base = ppa ? 0x892640 : 0x262126;
  const strand = ppa ? 0xa83550 : 0x393137;
  const glint = ppa ? 0xc45562 : 0x50434a;
  const dark = ppa ? 0x641a34 : 0x19171e;
  ball(dark, 0, .028, -.108, .427, .422, .361);
  add(new THREE.SphereGeometry(1, 20, 10, 0, PI * 2, 0, 1.27),
    base, 0, .018, -.044, .445, .445, .386);

  for (const s of sides) {
    if (ppa) {
      // Cascading waves around the shoulders and the back of the neck.
      for (let i = 0; i < 4; i++) {
        const angle = i * .45;
        const x = s * cos(angle), z = -sin(angle);
        line(i % 2 ? base : dark, .137, [
          [x * .19, .38, z * .22], [x * .36, .14, z * .35],
          [x * .4, -.09, z * .37], [x * .34, -.29, z * .33],
          [x * .42, -.43, z * .36], [x * .34, -.585, z * .34],
        ], true);
      }
      line(strand, .092, [
        [s*.20,.333,.13], [s*.35,.215,.22], [s*.442,.106,.212],
        [s*.371,-.044,.211], [s*.405,-.153,.215], [s*.455,-.245,.16],
        [s*.37,-.351,.138], [s*.405,-.428,.118], [s*.468,-.405,.082],
      ], true);
      line(base, .108, [
        [s*.31,.26,.093], [s*.502,.121,.067], [s*.452,-.045,.082],
        [s*.521,-.185,.025], [s*.45,-.312,.002], [s*.486,-.443,-.071],
        [s*.388,-.54,-.068], [s*.334,-.464,-.055],
      ], true);
      line(strand, .094, [
        [s*.25,.31,-.08],[s*.446,.207,-.15],[s*.45,.067,-.14],
        [s*.562,-.081,-.142],[s*.498,-.215,-.171],[s*.553,-.337,-.2],
        [s*.468,-.458,-.224],[s*.39,-.403,-.247]
      ],true);
      line(glint,.013,[[s*.433,.17,.258],[s*.475,.097,.28],[s*.399,-.008,.296]],true);
      if (s === -1) {
        line(0xac3650,.093,[
          [.104,.32,.173],[-.03,.369,.28],[-.158,.245,.337],[-.324,.186,.252],
          [-.415,.096,.184],[-.411,-.009,.125]
        ],true);
      }
    } else {
      ball(dark, s * .353, .078, .01, .085, .213, .201);
      line(base,.088,[
        [s*.265,.268,.04],[s*.411,.171,.097],[s*.436,.035,.018],
        [s*.398,-.049,-.069],[s*.435,-.097,-.132]
      ],true);
      line(strand,.086,[
        [s*.21,.334,-.063],[s*.363,.271,-.158],[s*.432,.142,-.17],
        [s*.387,.025,-.217],[s*.31,-.124,-.238]
      ],true);
      line(base, .102, [
        [s * .062, .421, -.005], [s * .3, .31, -.05], [s * .385, .115, -.1],
        [s * .325, -.092, -.218],
      ], true);
    }
    // The front and crown share one parting line. Individual locks are tapered.
    for (let i = 0; i < 5; i++) {
      const z = .222 - i * .121;
      const arch = .437 - z * z * .91;
      line(i % 2 ? base : strand, .113, [
        [-s*.081,arch-.12,z], [s*.055,arch-.004,z+.016], [s*.198,arch+.008,z+.022*s],
        [s*.34,arch*.72,z+.047], [s*.407,.129,z*.79], [s*.39,.01,z*.67],
      ], true);
    }
    line(base, .097, [
      [-s * .032, .222, .252], [s * .112, .324, .292],
      [s * .237, .237, .312], [s * .354, .122, .255],
      [s * .389, .006, .154],
    ], true);
    line(glint, .014, [
      [s * .085, .382, .329], [s * .169, .349, .374], [s * .266, .245, .403],
    ], true);
    if (!ppa) {
      line(strand, .055, [
        [s * .116, .35, .247], [s * .074, .26, .325],
        [s * .143, .185, .342], [s * .233, .132, .315],
      ], true);
    }
  }
}

function makeHead(node, ppa, skin) {
  const face = joint(node, 0, .764);
  face.name = 'face';
  part(face, brush => {
    const {add, ball, line} = brush;
    const head = new THREE.SphereGeometry(1, 24, 16);
    const pts = head.attributes.position;
    for (let i=0; i<pts.count; i++) {
      const y = pts.getY(i);
      if (y < 0) pts.setX(i, pts.getX(i)*(1 - y*.115));
    }
    head.computeVertexNormals();
    add(head, skin, 0, 0, 0, .392, .363, .366);
    for (const s of sides) {
      ball(skin, s * .372, -.076, .028, .067, .081, .058);
      ball(0xf39683, s * .384, -.075, .076, .033, .047, .012);
      ball(ppa ? 0xf88580 : 0xf39876, s * .225, -.134, .286, .06, .03, .012, .34, s * .55);
      line(ink, .015, [
        [s * .078, .076, .353], [s * .143, .096, .33], [s * .204, .08, .298],
      ], true);
      if (ppa) {
        add(new THREE.TorusGeometry(.136, .015, 8, 32), ink, s * .161, -.035, .372, 1, 1, 1, 0, s * .18);
        line(ink, .012, [[s * .289, -.012, .344], [s * .354, .008, .18]]);
        ball(0xffcd72, s*.306,-.013,.359,.016,.015,.017);
      }
    }
    if (ppa) line(ink, .014, [[-.029, -.02, .402], [0, -.008, .408], [.029, -.02, .402]]);
    ball(ppa ? 0xf8a987 : 0xe49273, 0, -.089, .354, .022, .019, .021);
  });
  const locks = part(face, brush => hair(brush, ppa));
  const smile = part(face, ({line}) => {
    line(0x762f31, .018, [[-.073,.022,-.002],[-.042,-.006,.003],[0,-.018,.005],[.042,-.006,.003],[.073,.022,-.002]],true);
    line(0xf38271, .009, [[-.033,-.014,.02],[0,-.018,.024],[.033,-.014,.02]],true);
  });
  smile.position.set(0,-.185,.32);
  smile.rotation.x=.49;
  const eyes = joint(face, 0, -.037);
  eyes.name='eyes';
  eyes.scale.y = ppa ? .87 : .80;
  part(eyes, ({ball}) => {
    for (const s of sides) {
      ball(0x352128, s * .145, 0, .338, .061, .078, .026, 0, s * .34);
      ball(0x985237, s * .145, -.037, .359, .039, .03, .006, 0, s * .34);
      ball(0x281a1f, s * .145, -.004, .361, .042, .051, .008, 0, s * .34);
      ball(0xfffff5, s * .145 - .014, .03, .369, .019, .02, .01);
      ball(cream, s * .145 + .012, -.041, .368, .008, .009, .005);
    }
  });
  const lids = part(face, ({line}) => {
    for (const s of sides) {
      line(ink, .012, [[s * .091, -.033, .362], [s * .148, -.058, .339], [s * .205, -.033, .313]]);
    }
  });
  return {face, eyes, lids, locks, smile};
}

function outfit(node, ppa, skin, jacket, denim, sport, cheering = false) {
  return part(node, ({add, ball, box, line}) => {
    const shirt = cheering ? 0xda2a36 : sport ? (ppa ? 0xf19b9b : 0xfffaf0) : ppa ? cream : 0x393443;
    const seam = ppa ? 0x355574 : 0x525565;
    const waist = sport && !cheering && !ppa ? 0xc69e74 : denim;
    ball(waist, 0, .02, 0, .194, .109, .141);
    ball(skin, 0, .439, 0, .102, .092, .1);
    add(new THREE.CylinderGeometry(.174, .202, .364, 16), shirt, 0, .225, 0, 1, 1, .81);
    ball(shirt, 0, .386, 0, .179, .06, .141);
    if (cheering) {
      add(new THREE.TorusGeometry(.096, .019, 5, 16), cream, 0, .423, 0, 1, 1, 1, PI / 2);
      box(0xffdf8d, .083, .302, .136, .065, .078, .018);
      box(0xd9212d, .083, .302, .145, .047, .046, .009);
      box(cream, 0, .218, .152, .178, .035, .015);
      return;
    }
    if (sport) {
      if (ppa) {
        add(new THREE.TorusGeometry(.097,.021,6,18),cream,0,.42,0,1,1,1, PI/2);
        for(const s of sides) line(cream,.014,[[s*.145,.347,.091],[s*.087,.32,.13],[0,.24,.159]]);
        return;
      }
      add(new THREE.TorusGeometry(.096, .019, 5, 16), 0xc82f35, 0, .423, 0, 1, 1, 1, PI / 2);
      box(0xbd3234, .083, .302, .136, .065, .078, .018);
      box(0xffcf4a, .083, .305, .146, .065, .027, .004);
      return;
    }
    if (ppa) {
      for (let i = 0; i < 4; i++) {
        box(0x393546, 0, .089 + i * .083, .16 - i * .005, .183, .037, .012);
      }
    }
    for (const s of sides) {
      ball(jacket, s * .147, .235, -.007, .099, .22, .167);
      box(jacket, s * .153, .209, 0, .125, .35, .294);
      box(seam, s * .087, .205, .153, .017, .348, .013);
      box(seam, s * .151, .055, .148, .14, .035, .022);
      box(ppa ? 0x88b6d7 : 0xabb0bd, s * .111, .359, .151, .094, .131, .029, 0, 0, -s * .43);
      box(seam, s * .155, .228, .154, .098, .025, .016);
      ball(0xf5c778, s * .156, .214, .169, .011, .011, .008);
      line(seam, .009, [[s * .111, .086, -.151], [s * .102, .343, -.153]]);
    }
    box(jacket, 0, .219, -.135, .305, .339, .051);
    box(seam, 0, .26, -.162, .303, .018, .013);
  });
}

function wardrobe(body, ppa) {
  const apron = part(body, ({add, ball, box, line}) => {
    const canvas = ppa ? 0xffdc9f : 0x609886;
    add(new THREE.CylinderGeometry(.218, .289, .28, 16), canvas, 0,.036,0,1,1,.78);
    box(canvas,0,.208,.169,.238,.256,.042);
    for(const s of sides) line(canvas,.028,[[s*.104,.283,.164],[s*.126,.397,.122],[s*.11,.422,-.08]]);
    box(cream,0,.099,.199,.163,.094,.02);
    ball(ppa?0xc35557:0x356844,0,.235,.196,.044,.046,.011);
    ball(0x83ba5b,.027,.283,.2,.018,.022,.009,0,0,-.73);
  });
  const teacher = part(body, ({box, line, ball}) => {
    for(const s of sides) line(0x2b5065,.013,[[s*.115,.414,.123],[s*.073,.289,.167],[0,.204,.183]]);
    box(0xfff9e8,0,.159,.184,.121,.111,.022);
    box(ppa?0xd06076:0x5a93ce,0,.202,.197,.123,.026,.012);
    ball(0x6a8997,-.022,.154,.198,.022,.026,.008);
    box(0x6a8997,.027,.157,.2,.03,.008,.009);
  });
  const scarf = part(body, ({add, box}) => {
    const wool=ppa?0xe77f77:0x568fb1;
    add(new THREE.TorusGeometry(.185,.065,8,20),wool,0,.383,0,1,.92,1, PI/2);
    box(wool,.104,.287,.183,.113,.231,.046,0,0,.24);
    box(cream,.126,.205,.207,.117,.026,.012,0,0,.24);
  });
  const pj = part(body, ({add,ball,line}) => {
    const pastel=ppa?0xff9ba6:0x71acd3;
    add(new THREE.CylinderGeometry(.206,.237,.409,18),pastel,0,.212,0,1,1,.84);
    ball(pastel,0,.388,0,.204,.062,.176);
    line(cream,.011,[[0,.026,.198],[0,.217,.186],[0,.393,.173]]);
    for (const s of sides) ball(cream,s*.074,.361,.157,.076,.046,.041,0,0,s*.29);
    for (let i=0;i<3;i++) ball(cream,0,.091+i*.091,.2-i*.007,.017,.017,.009);
  });
  apron.name='apron'; pj.name='pajamas'; scarf.name='scarf'; teacher.name='teacherBadge';
  return {apron, teacher, scarf, pj};
}

function santaOutfit(node, skin) {
  const red = 0xd62432, darkRed = 0xa81925, fur = 0xfffaf2, belt = 0x24222c, buckle = 0xffcf4a;
  return part(node, ({add, ball, box}) => {
    ball(red, 0, .02, 0, .206, .112, .15);
    ball(skin, 0, .439, 0, .102, .092, .1);
    add(new THREE.CylinderGeometry(.178, .222, .372, 16), red, 0, .225, 0, 1, 1, .84);
    ball(red, 0, .386, 0, .185, .062, .148);
    // Fluffy white collar, center fur trim, and coat hem
    add(new THREE.TorusGeometry(.112, .034, 6, 18), fur, 0, .405, 0, 1, 1, 1, PI / 2);
    box(fur, 0, .21, .165, .068, .355, .036);
    add(new THREE.TorusGeometry(.212, .036, 6, 20), fur, 0, .035, 0, 1, .84, 1, PI / 2);
    // Black leather belt & gold buckle
    add(new THREE.CylinderGeometry(.206, .212, .068, 18), belt, 0, .132, 0, 1, 1, .86);
    box(buckle, 0, .132, .184, .094, .084, .024);
    box(belt, 0, .132, .192, .048, .044, .016);
    // Back seam detail
    box(darkRed, 0, .21, -.16, .025, .32, .018);
  });
}

function makeSantaHat(face) {
  const red = 0xd62432, fur = 0xfffaf2;
  return part(face, ({add, ball, line}) => {
    add(new THREE.TorusGeometry(.357, .083, 8, 22), fur, 0, .408, -.036, 1.04, .98, 1, PI / 2 + .06);
    add(new THREE.ConeGeometry(.404, .52, 18), red, 0, .66, -.034, 1, 1, 1, -.12, 0, -.16);
    line(red, .095, [[.06, .72, -.05], [.24, .78, -.08], [.38, .66, -.1], [.43, .53, -.09]]);
    ball(fur, .44, .51, -.09, .105, .105, .105);
  });
}

function limbs(body, hips, ppa, jacket, skin, denim, s) {
  const shoulder = new THREE.Vector3(s * .211, .362, 0);
  const elbow = new THREE.Vector3();
  const hand = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const upper = part(body, ({ball}) => ball(jacket, 0, -.45, 0, .104, .78, .103));
  const lower = part(body, ({ball, add}) => {
    ball(jacket, 0, -.394, 0, .099, .79, .097);
    add(new THREE.CylinderGeometry(.103, .094, .213, 12), ppa ? 0x98c5e0 : 0xb5b7c2, 0, -.731, 0);
  });
  const santaUpper = part(body, ({ball}) => ball(0xd62432, 0, -.45, 0, .095, .75, .095));
  const santaLower = part(body, ({ball, add}) => {
    ball(0xd62432, 0, -.394, 0, .09, .79, .089);
    add(new THREE.CylinderGeometry(.104, .102, .19, 12), 0xfffaf2, 0, -.71, 0);
  });
  santaUpper.visible = santaLower.visible = false;
  const tee = part(body, ({ball, add}) => {
    ball(ppa ? 0xf19b9b : 0xfdf8f0, 0, -.33, 0, .098, .649, .094);
    add(new THREE.CylinderGeometry(.092, .085, .18, 12), ppa ? cream : 0xc93435, 0, -.7, 0);
    add(new THREE.CylinderGeometry(.091, .087, .069, 12), 0xffcc45, 0, -.706, 0);
  });
  const forearm = part(body, ({ball}) => ball(skin, 0, -.34, 0, .067, .75, .066));
  // Keep the rounded end caps at the joints even when the raised arms bend.
  const bareArm = radius => part(body, ({add}) =>
    add(new THREE.CapsuleGeometry(radius, .37, 4, 10), skin, 0, -.5, 0, 1, 1 / .37, 1));
  const bareUpper = bareArm(.074), bareLower = bareArm(.067);
  const fist = part(body, ({ball}) => {
    ball(skin, 0, 0, 0, .077, .079, .071);
    for(const y of [-.033,0,.033]) ball(skin, -s*.008,y,.043,.063,.027,.036);
    ball(skin, -s * .049, .025, .038, .038, .043, .042);
  });
  fist.name = s < 0 ? 'leftHand' : 'rightHand';

  const thigh = joint(hips, s * .106);
  const knee = joint(thigh, 0, -.219);
  const ankle = joint(knee, 0, -.221);
  ankle.name = s < 0 ? 'leftFoot' : 'rightFoot';
  const trousers = part(thigh, ({ball}) => ball(denim, 0, -.098, 0, .104, .168, .115));
  const santaTrousers = part(thigh, ({ball}) => ball(0xd62432, 0, -.098, 0, .108, .17, .118));
  santaTrousers.visible = false;
  const shorts = part(thigh, ({ball, add}) => {
    ball(0xd4b996, 0, -.083, 0, .109, .142, .116);
    add(new THREE.CylinderGeometry(.105, .103, .042, 12), 0xab895e, 0, -.164, 0);
  });
  const shin = part(knee, ({ball, add}) => {
    ball(denim, 0, -.055, 0, .097, .126, .104);
    add(new THREE.CylinderGeometry(.098, .094, .046, 16), ppa ? 0x545368 : 0x72829d, 0, -.133, 0);
  });
  const santaShin = part(knee, ({ball, add}) => {
    ball(0xd62432, 0, -.068, 0, .097, .145, .107);
    add(new THREE.CylinderGeometry(.106, .104, .062, 12), 0xfffaf2, 0, -.13, 0);
  });
  santaShin.visible = false;
  const calf = part(knee, ({ball}) => ball(skin, 0, -.051, 0, .071, .14, .085));
  const shoe = (slide) => part(ankle, ({ball, box, add}) => {
    const sole = slide ? 0xc06678 : 0xe9b68b;
    ball(0xfffdfb, 0, .021, 0, .076, .115, .076);
    ball(sole, 0, -.081, .044, .101, .03, .164);
    ball(slide || ppa ? 0xfffaf0 : 0x35374a, 0, -.043, .053, .096, .065, .151);
    if (slide) {
      add(new THREE.CylinderGeometry(1,1,1,16),0xff88a2,0,-.036,.086,.105,.109,.078,PI/2);
    } else {
      box(ppa ? 0xf9d099 : cream, 0, .021, .072, .117, .022, .025);
      box(ppa ? 0xf9d099 : cream, 0, .011, .119, .108, .021, .022);
    }
  });
  const casual = shoe(!ppa);
  const sneakers = ppa ? casual : shoe(false);
  function lounge(on) {
    // Stretch the thigh and boot cuff to the sofa edge before draping the
    // calves, so pink slides stay in front of the cushion in both layouts.
    thigh.position.x = s * (on ? .131 : .106);
    thigh.scale.x = on ? 1.16 : 1;
    knee.position.y = on ? -.316 : -.219;
    ankle.position.y = on ? -.255 : -.221;
    trousers.scale.y = santaTrousers.scale.y = on ? 1.41 : 1;
    shin.scale.y = santaShin.scale.y = on ? 1.1 : 1;
    ankle.scale.set(on ? 1.05 : 1, on ? 1.17 : 1, on ? 1.17 : 1);
    fist.scale.setScalar(on ? 1.09 : 1);
  }

  function segment(mesh, from, to) {
    direction.subVectors(to, from);
    mesh.position.copy(from);
    mesh.scale.y = direction.length();
    mesh.quaternion.setFromUnitVectors(down, direction.normalize());
  }

  let santaMode = false;
  function setSanta(on) {
    santaMode = Boolean(on);
  }
  const bedtime = new THREE.MeshLambertMaterial({color: ppa ? 0xff9ba6 : 0x71acd3});
  const sock = part(ankle, ({ball}) => {
    ball(cream, 0,.03,0,.077,.105,.078);
    ball(cream, 0,-.042,.047,.091,.056,.139);
  });
  function sleepwear(on) {
    for (const mesh of [upper, lower, trousers, shin]) mesh.material = on ? bedtime : fabric;
    sock.visible = on;
  }

  function arm(x, y, z, sport = false, elbowTarget = null) {
    hand.set(x, y, z);
    elbow.lerpVectors(shoulder, hand, .5);
    // Tuck the elbow back as the hand rises toward the face.
    const bend = Math.sqrt(Math.max(0, .063 - .25 * shoulder.distanceToSquared(hand)));
    elbow.x += s * bend * .45;
    elbow.y -= bend * .75;
    elbow.z -= bend * .5;
    if (elbowTarget) elbow.copy(elbowTarget);
    const santa = santaMode;
    santaUpper.visible = santaLower.visible = santa;
    upper.visible = lower.visible = !sport && !santa;
    tee.visible = forearm.visible = sport && !santa;
    segment(santa ? santaUpper : sport ? tee : upper, shoulder, elbow);
    segment(santa ? santaLower : sport ? forearm : lower, elbow, hand);
    fist.position.copy(hand);
  }

  function leg(hip, bend, toe, sport, spread = 0, closedShoes = sport) {
    const santa = santaMode;
    santaTrousers.visible = santaShin.visible = santa;
    trousers.visible = shin.visible = !sport && !santa;
    shorts.visible = calf.visible = sport && !santa;
    casual.visible = !sock.visible && !closedShoes && !santa;
    sneakers.visible = !sock.visible && (closedShoes || santa || ppa);
    thigh.rotation.set(hip, s * spread, 0, 'YXZ');
    knee.rotation.x = bend;
    ankle.rotation.set(toe - hip - bend, -s * spread, 0);
  }
  function bathing(active) {
    thigh.visible = !active;
    bareUpper.visible = bareLower.visible = active;
    if (active) {
      upper.visible = lower.visible = santaUpper.visible = santaLower.visible = tee.visible = forearm.visible = false;
    }
  }

  function scrub(face, phase) {
    // Rotate the contact point with the head. The elbows bend outwards,
    // keeping both hands in the foam and clear of the eyes.
    const stroke = phase * 6.4 + s * 1.45;
    hand.set(s * (.35 + .046 * cos(stroke)), .303 - .061 * cos(stroke), .272 + .035 * sin(stroke))
      .multiplyScalar(face.scale.x).applyQuaternion(face.quaternion).add(face.position);
    elbow.set(s * (.465 + .026 * cos(stroke)), .564 + .034 * sin(stroke), .252);
    segment(bareUpper, shoulder, elbow);
    segment(bareLower, elbow, hand);
    fist.position.copy(hand);
  }
  return {arm, leg, hand, fist, bathing, scrub, setSanta, sleepwear, lounge};
}

function showerGear(hips, body, face, skin) {
  const white = 0xffffff, edge = 0xc5e8ed;
  const towel = part(body, ({add, ball, line}) => {
    ball(skin, 0, .386, 0, .234, .068, .133);
    ball(skin, 0, .436, 0, .104, .102, .104);
    // A closed wrap with a rolled top edge, overlap and stitched hem.
    add(new THREE.CylinderGeometry(.219, .254, .499, 24), white, 0, .115, 0, 1, 1, .81);
    for (const [y, radius, thickness, color] of [
      [.35, .212, .027, white], [.316, .219, .006, edge], [-.092, .252, .008, edge],
      [-.113, .254, .005, edge], [-.128, .244, .012, white],
    ]) add(new THREE.TorusGeometry(radius, thickness, 6, 24), color, 0, y, 0, 1, .81, 1, PI / 2);
    line(edge, .009, [[.121, .345, .153], [.099, .15, .175], [.066, -.123, .202]]);
    ball(white, .12, .345, .162, .048, .036, .041);
  });
  towel.name = 'bathTowel';
  const feet = part(hips, ({ball}) => {
    for (const s of sides) {
      ball(skin, s * .108, -.247, 0, .081, .228, .089);
      ball(skin, s * .108, -.476, .042, .09, .074, .133);
    }
  });
  const foam = part(face, ({ball}) => {
    ball(white, 0, .454, 0, .356, .142, .315);
    for (let i = 0; i < 14; i++) {
      const angle = i * PI / 7;
      const radius = .102 + .026 * sin(2.3 * i);
      ball(i % 3 ? white : 0xdcf6ff, .333 * sin(angle), .367 + .05 * sin(3 * angle),
        .295 * cos(angle), radius, radius, radius);
    }
    ball(white, -.086, .556, .03, .158, .137, .165);
    ball(0xe3f9ff, .12, .538, .145, .114, .123, .115);
    ball(white, -.183, .492, .215, .126, .105, .118);
    for (const s of sides) {
      ball(white, s * .319, .328, .25, .09, .077, .077);
      ball(0xd7f5ff, s * .365, .299, .183, .05, .054, .05);
    }
  });
  foam.name = 'shampooFoam';
  const bubbles = Array.from({length: 4}, () => part(face, ({ball}) => {
    ball(0x9edff0, 0, 0, 0, .064, .064, .064);
    ball(white, -.021, .034, .046, .018, .018, .018);
  }));
  function animate(phase) {
    foam.scale.y = 1 + .044 * sin(phase * 6.4);
    foam.rotation.z = .042 * sin(phase * 3.2);
    for (let i = 0; i < bubbles.length; i++) {
      const age = (phase * .84 + i * .25) % 1;
      bubbles[i].scale.setScalar(sin(PI * age) * (i < 2 ? 1 : .68));
      bubbles[i].position.set((i % 2 ? 1 : -1) * (.29 + .095 * sin(phase * 3 + i)),
        .39 + age * .63, .225 - age * .15);
    }
  }
  return {props: [towel, feet, foam, ...bubbles], animate};
}

function weldingGear(root, body, face, left, right) {
  const leather = 0x9a5137, trim = 0xedaa55, graphite = 0x263545;
  const apron = part(body, ({box, line, ball}) => {
    for (const s of sides) {
      line(leather, .022, [[s*.137,.311,.187], [s*.125,.438,.076], [s*.128,.421,-.085]]);
      ball(trim, s*.112, .287, .206, .017, .017, .008);
    }
    box(leather, 0, .214, .181, .288, .221, .039);
    box(leather, 0, .008, .181, .406, .269, .045);
    box(0x673933, 0, .104, .203, .419, .051, .02);
    box(trim, 0, .104, .218, .079, .052, .016);
    box(0xba6942, 0, -.024, .208, .212, .113, .013);
  });
  const goggles = part(face, ({line, ball}) => {
    ball(graphite, 0, -.032, .374, .142, .061, .041);
    for (const s of sides) {
      line(graphite, .041, [[s*.266,-.024,.326], [s*.421,-.012,.106], [s*.416,.023,-.173]]);
      ball(trim, s*.327, -.022, .262, .036, .064, .05, 0, s*.65);
      ball(graphite, s*.153, -.027, .35, .178, .128, .067, 0, s*.32);
      ball(0x10434a, s*.153, -.027, .37, .15, .101, .062, 0, s*.32);
      ball(0x72ddda, s*.145-.036, .007, .428+s*.012, .018, .044, .009, 0, s*.32, -.56);
    }
  });
  const gloves = [left, right].map(({fist}, i) => part(fist, ({ball}) => {
    ball(leather, 0, .003, -.064, .103, .097, .057);
    ball(trim, 0, 0, 0, .088, .093, .092);
    ball(0xffcd79, i ? -.054 : .054, .018, .043, .046, .051, .051);
  }));
  // Pivot at the arc so the copper tip stays against the workpiece as the wrist rolls.
  const torch = part(root, ({line, ball}) => {
    line(0xe38342, .026, [[0,0,0],[.079,.071,-.088]]);
    line(graphite, .035, [[.061,.054,-.063],[.105,.109,-.121],[.216,.104,-.225]]);
    ball(0x4da5b1, .109, .108, -.126, .052, .048, .052);
  });
  torch.name = 'weldingTorch';
  return [torch, goggles, apron, ...gloves];
}

function makeCofi(body) {
  const fur=catFur, white=catWhite;
  const cat = part(body, brush => {
    const {ball}=brush;
    coatBody(brush,0,-.026,-.01,.212,.161,.17);
    ball(white, 0, -.047, .079, .15, .136, .13);
    ball(0x7eafb5,0,.006,.123,.148,.033,.083);
    bell(brush,0,-.024,.215,.92);
    for (const s of sides) ball(white, s * .111, -.109, .136, .074, .061, .083);
  });
  cat.name='Cofi lap';
  const {head, eyes, lids} = cofiHead(cat,part,'lap');
  const tail = part(cat, ({line, ball}) => {
    line(fur, .042, [[0, 0, 0], [-.165, -.059, .082], [-.258, .043, .105], [-.29, .161, .105]]);
    line(fur, .043, [[-.29, .158, .105], [-.299, .204, .103], [-.325, .23, .093]]);
    ball(fur, -.325, .23, .093, .043, .043, .043);
  });
  tail.position.set(-.117, -.057, -.007);
  return [cat, tail, head, eyes, lids];
}

function accessories(body, ppa) {
  const book = part(body, ({box}) => {
    for (const s of sides) {
      box(0x258f8d, s * .104, -.025, 0, .222, .033, .257, .45, 0, s * .19);
      box(cream, s * .106, 0, .013, .208, .035, .243, .45, 0, s * .19);
      for (let i = 0; i < 3; i++) {
        box(0xa28668, s * .108, .032 - i * .022, -.007 + i * .044, .134, .005, .01, .45, 0, s * .19);
      }
    }
  });
  const pan = part(body, ({line, ball}) => {
    line(0xab5f2c, .023, [[0, .052, -.016], [.048, -.102, .065], [.097, -.198, .146]]);
    ball(0xc37744, .1, -.195, .145, .049, .023, .073, .48);
  });
  const spoon = part(body, ({ball, line}) => {
    line(0x7f4423, .013, [[-.062, 0, 0], [.12, .016, 0]]);
    ball(0xe9853c, .114, .028, 0, .054, .023, .039);
  });
  const bowl = part(body, ({add, ball}) => {
    add(new THREE.CylinderGeometry(.116, .062, .093, 16), cream);
    ball(0xffae39, 0, .046, 0, .103, .02, .103);
    ball(0x5ca856, -.053, .059, 0, .03, .013, .036);
    ball(0xec543b, .018, .062, .016, .035, .024, .032);
  });
  const pointer = part(body, ({line, ball}) => {
    line(0x9a5636, .014, [[-.038, -.04, -.032], [.306, .338, .141]]);
    ball(0xf26447, .306, .338, .141, .038, .038, .038);
  });
  const brush = part(body, ({line, ball}) => {
    line(0x55d5d1, .017, [[.07, -.062, .037], [-.142, .068, -.051]]);
    ball(cream, -.142, .068, -.051, .054, .033, .037);
  });
  const broom = part(body, ({line, box}) => {
    line(0xb56a38, .024, [[0, .39, -.055], [0, -.762, .15]]);
    box(0x368e83, 0, -.76, .15, .398, .068, .109);
    box(0xffdd83, 0, -.819, .15, .401, .095, .125);
  });
  const vacuum = part(body, ({line, box, add}) => {
    line(0x4b5c73, .022, [[0, .34, -.04], [0, -.72, .22]]);
    add(new THREE.CylinderGeometry(.095, .085, .26, 12), 0x4db6c7, 0, .06, .02, 1, 1, 1, .28);
    box(0x2d3f54, 0, -.76, .24, .34, .07, .16);
    box(0xff8a65, 0, -.72, .24, .28, .035, .11);
  });
  const knife = part(body, ({box}) => {
    box(0x6e4128, 0, 0, -.04, .032, .036, .12);
    box(0xdbe6ee, 0, .005, .11, .012, .052, .22);
  });
  const plate = part(body, ({add}) => {
    add(new THREE.CylinderGeometry(.145, .105, .028, 16), 0xfffdf8, 0, 0, 0, 1, 1, 1, .35);
    add(new THREE.TorusGeometry(.138, .011, 6, 16), 0x67b8c9, 0, .012, 0, 1, 1, 1, PI / 2 + .35);
  });
  const sponge = part(body, ({box}) => {
    box(0xffd652, 0, 0, 0, .092, .048, .068);
    box(0x47a66a, 0, -.026, 0, .094, .016, .07);
  });
  const suds = [0, 1, 2].map(() => part(body, ({ball}) => {
    ball(0xc7f2ff, 0, 0, 0, .046, .046, .046);
    ball(0xffffff, -.014, .022, .03, .014, .014, .014);
  }));
  const pad = part(body, ({ball, box}) => {
    box(0x37394e, 0, 0, 0, .346, .078, .148);
    ball(0x49cdcd, -.101, .044, 0, .04, .017, .038);
    ball(0xff8364, .106, .044, 0, .031, .017, .029);
  });
  const weights = sides.map(() => part(body, ({box, add}) => {
    box(0x455477, 0, 0, 0, .257, .039, .039);
    for (const s of sides) {
      add(new THREE.CylinderGeometry(.087, .087, .067, 8), ppa ? 0xec7090 : 0x386099,
        s * .114, 0, 0, 1, 1, 1, 0, 0, PI / 2);
    }
  }));
  const phone = part(body, ({box, ball}) => {
    box(ppa ? 0xdf6e8f : 0x2c4d72, 0, 0, 0, .145, .231, .035);
    box(0xa2ecff, 0, 0, -.019, .132, .203, .009);
    ball(ink, .039, .078, .021, .021, .021, .009);
  });
  const coffee = part(body, ({add,ball}) => {
    const glaze = ppa ? 0xffe8bd : 0x8dae71;
    add(new THREE.CylinderGeometry(.11, .089, .168, 18), glaze);
    add(new THREE.CylinderGeometry(.094, .094, .006, 18), 0x713e23, 0, .084, 0);
    add(new THREE.TorusGeometry(.053, .017, 6, 14), glaze, .104, 0, 0);
    for(const s of sides) ball(0x427652,s*.018,.005,.101,.016,.033,.007,0,0,-s*.67);
  });
  coffee.name = 'teaMug';
  const pen = part(body, ({line, ball}) => {
    line(0x273955, .013, [[-.12, 0, 0], [.131, 0, 0]]);
    ball(0xf0bb6c, -.125, 0, 0, .022, .013, .013);
  });
  return {read: [book], cook: [pan], chop: [knife], dishwash: [plate, sponge, ...suds], eat: [spoon, bowl], teach: [pointer], wash: [brush],
    clean: [broom], cleanVac: [vacuum], play: [pad], exercise: weights,
    phone: [phone], coffee: [coffee], bored: [pen], cofi: makeCofi(body)};
}

const seatedActions = new Set([
  'sit', 'relax', 'read', 'type', 'eat', 'play', 'phone', 'coffee', 'bored', 'football', 'cofi',
]);

export function createCharacter(id) {
  const ppa = id.toUpperCase() === 'PPA';
  const skin = ppa ? 0xffcba5 : 0xf9b68a;
  const jacket = ppa ? 0x689cbe : 0xa4a4aa;
  const denim = ppa ? 0x474357 : 0x4b6989;
  let festive = false;
  try { festive = localStorage.getItem('pocket-3d-festive') === 'on'; } catch {}
  const root = new THREE.Group();
  root.name = id;
  const hips = joint(root);
  const body = joint(hips);
  const clothes = outfit(body, ppa, skin, jacket, denim, false);
  const santaClothes = santaOutfit(body, skin);
  santaClothes.visible = false;
  const kit = outfit(body, ppa, skin, jacket, denim, true);
  const outfits = wardrobe(body, ppa);
  const jersey = ppa ? null : outfit(body, false, skin, jacket, denim, true, true);
  const {face, eyes, lids, locks, smile} = makeHead(body, ppa, skin);
  const santaHat = makeSantaHat(face);
  santaHat.visible = false;
  const [left, right] = sides.map(s => limbs(body, hips, ppa, jacket, skin, denim, s));
  const items = accessories(body, ppa);
  const chefHat = part(face, ({add, ball}) => {
    add(new THREE.CylinderGeometry(.25, .27, .16, 14), 0xffffff, 0, .43, -.01);
    ball(0xffffff, 0, .59, -.01, .29, .17, .27);
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2 + .4;
      ball(0xf7f9fc, cos(a) * .17, .58, sin(a) * .16 - .01, .16, .14, .16);
    }
  });
  chefHat.visible = false;
  const bath = showerGear(hips, body, face, skin);
  items.shower = bath.props;
  if (!ppa) items.weld = weldingGear(root, body, face, left, right);
  const inverseTorso = new THREE.Quaternion();
  const grip = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  let previous;

  // The rear saddle is 0.55 behind the front saddle and 0.045 higher. All contact
  // points are expressed in seat space, then transformed back to the torso.
  function scooterPose(passenger, t, yaw, santa = false) {
    const sway = .014 * sin(3.2 * t);
    const glance = -sin(yaw);
    hips.position.set(0, passenger ? .815 : .77, passenger ? .197 : -.013);
    body.rotation.set(passenger ? .288 : .333, 0, sway + (passenger ? .113 : -.038));
    inverseTorso.copy(body.quaternion).invert();
    // Ease the oversized chibi heads apart while keeping the neck on the collar.
    clothes.scale.z = santaClothes.scale.z = 1.097;
    face.scale.setScalar(.799);
    if (passenger) {
      face.position.set(-.17, .684, -.184);
      face.rotation.set(-.447, .664 * glance - .13 + .049 * sin(t * 1.6), -.153);
    } else {
      face.position.set(.077, .768, .067);
      face.rotation.set(-.589 + sway, .304 * glance + .032 * sin(t * 1.63), sway);
    }
    for (const s of sides) {
      const limb = s === -1 ? left : right;
      if (passenger) {
        limb.leg(-1.131, 1.149, 0, false, 1.31, false, santa);
        grip.set(s * .207, .904 + .012 * s, .701);
        elbow.set(s * .299, .955 + .009 * s, .448);
      } else {
        limb.leg(-1.257, .902, 0, false, .419, false, santa);
        grip.set(s * .345, 1.085, .445);
        elbow.set(s * .334, 1.038, .23);
      }
      elbow.sub(hips.position).sub(body.position).applyQuaternion(inverseTorso);
      grip.sub(hips.position).sub(body.position).applyQuaternion(inverseTorso);
      limb.arm(grip.x, grip.y, grip.z, false, elbow, santa);
    }
  }

  function pose(action, t, paired = false, yaw = root.rotation.y, portrait = false, kiss = 0, mood) {
    if (previous !== action) {
      left.bathing(action === 'shower');
      right.bathing(action === 'shower');
      left.sleepwear(action === 'sleep');
      right.sleepwear(action === 'sleep');
      chefHat.visible = action === 'cook' || action === 'chop' || action === 'cookWalk';
      for (const [key, props] of Object.entries(items)) {
        const visible = key === action
          || (action === 'relax' && key === 'coffee')
          || ((action === 'cleanSweep' || action === 'cleanWalk') && key === 'clean')
          || ((action === 'cleanVacSweep' || action === 'cleanVacWalk') && key === 'cleanVac');
        for (const prop of props) prop.visible = visible;
      }
      previous = action;
    }
    const phase = t + (ppa ? 0 : 1.37);
    const breath = sin(phase * 2.44);
    const nod = sin(phase * 3.9);
    const sleeping = action === 'sleep';
    const seated = seatedActions.has(action);
    const sofa = seated && (mood?.sofa ?? (action === 'relax' || action === 'cofi' || action === 'play'));
    left.lounge(sofa);
    right.lounge(sofa);
    const running = action === 'run';
    const slowWalk = action === 'cleanWalk' || action === 'cleanVacWalk';
    const moving = running || action === 'walk' || action === 'cookWalk' || slowWalk;
    const cheering = action === 'football' && !ppa;
    const training = running || action === 'exercise';
    const sport = (training || cheering) && !ppa;
    const stride = phase * (running ? 10 : slowWalk ? 5.2 : 7.1);
    const swing = sin(stride);
    const strideAngle = swing * (running ? .81 : slowWalk ? .4 : .54);
    // Match hip height to the planted foot while walking. Running adds a flight phase.
    const strideHeight = running ? .538 + .046 * swing * swing : .111 + .44 * cos(strideAngle);
    const look = paired ? Math.pow(Math.max(0, sin(t * 1.37)), 3) : 0;
    const page = action === 'read' || action === 'type' || action === 'phone' || action === 'cofi';
    const cook = chefHat.visible || action === 'dishwash';
    const basic = !training && !cheering && action !== 'shower' && !sleeping;
    const santa = festive && basic && !cook && action !== 'weld' && isChristmasSeason();
    left.setSanta(santa);
    right.setSanta(santa);
    santaHat.visible = santa && !chefHat.visible;
    clothes.visible = !santa && basic;
    santaClothes.visible = santa;
    kit.visible = training;
    if(jersey) jersey.visible = cheering;
    outfits.apron.visible = cook;
    outfits.teacher.visible = action === 'teach';
    outfits.pj.visible = sleeping;
    outfits.scarf.visible = Boolean(mood?.cold && basic && !santa && !cook && !outfits.teacher.visible && action !== 'weld');
    const notice = sleeping ? 0 : (mood?.message || 0);
    const welcome = sleeping ? 0 : (mood?.greeting || 0);
    const pet = sleeping ? 0 : (mood?.pet || 0);
    const joy = Math.max(look * .8, notice, welcome, pet*.46, cheering ? .5+.5*nod : 0);
    smile.scale.set(1 + joy*.22, sleeping ? .3 : .62 + joy*.92, 1);
    eyes.rotation.y = .026*sin(phase*1.3) + (ppa ? 1 : -1)*.047*look;
    eyes.position.y = -.036 - .009*pet;
    locks.rotation.z = sleeping ? 0 : .018*nod + (moving ? .046*swing : 0);
    locks.position.y = moving ? .024 * Math.abs(swing) : 0;
    hips.rotation.set(sleeping ? -PI / 2 : 0, 0, 0);
    hips.position.set(0, sleeping ? .98 : seated ? .57 : moving ? strideHeight : .551, sleeping ? .337 : 0);
    body.position.y = .009 * breath;
    body.rotation.set(running ? .178 : action === 'type' ? .078 : 0, moving ? .13 * swing : 0,
      moving ? .049 * swing : .012 * nod);
    // Widen the relaxed jacket without stretching the face or the two-handed grip.
    const lounge = sofa && action === 'relax';
    body.scale.set(lounge ? 1.2 : 1, lounge ? 1.06 : 1, lounge ? 1.1 : 1);
    face.position.set(0, lounge ? .724 : .764, 0);
    face.scale.setScalar(sofa ? (lounge ? .897 : .956) - kiss*.085 : 1).divide(body.scale);
    clothes.scale.z = santaClothes.scale.z = 1;
    face.rotation.set(
      sleeping ? .035 : page ? .134 + .029 * nod : action === 'cook' ? .082 : -.244 + .033 * breath,
      sleeping ? .11 : .089 * sin(phase * 1.53) + (ppa ? .48 : -.48) * look,
      sleeping ? 0 : .041 * nod + .076 * look,
    );
    lids.visible = sleeping || phase % 3.69 > 3.55;
    eyes.visible = !lids.visible;

    if (action === 'shower') {
      face.position.y = .721;
      face.scale.setScalar(.865);
      body.rotation.y = paired ? (ppa ? .16 : -.16) : 0;
      body.rotation.z = 0;
      face.rotation.set((portrait ? -.32 : -.23) + .062 * nod, .082 * breath + (paired ? (ppa ? .14 : -.14) : 0), .065 * sin(phase * 3.2));
      lids.visible = breath > -.51;
      eyes.visible = !lids.visible;
      left.scrub(face, phase);
      right.scrub(face, phase);
      bath.animate(phase);
      return;
    }

    if (action === 'scooter' || action === 'hugRide') {
      scooterPose(action === 'hugRide', t, yaw, santa);
      return;
    }

    for (const s of sides) {
      const limb = s === -1 ? left : right;
      if (moving) {
        const knee = Math.max(0, -s * cos(stride)) * (running ? 1.29 : .94);
        limb.leg(s * strideAngle - knee * .5, knee, knee * .29, sport, 0, sport, santa);
        limb.arm(s * .278, (running ? .211 : -.041) + s * .097 * swing,
          (running ? .149 : .033) + s * .287 * swing, training, null, santa);
      } else {
        if (sofa) {
          const dangle = .044 * sin(phase*2.4 + s*.44);
          limb.leg(-1.548, 1.19 + dangle, -.086 + dangle, false, .018);
        } else {
          limb.leg(seated ? -PI / 2 : 0, seated ? 1.51 : 0, 0, training && !ppa, 0, training || action === 'weld');
        }
        limb.arm(s * .282, .016 + .012 * breath, seated ? .192 : .081, false, null, santa);
      }
    }

    switch (action) {
      case 'sleep':
        if (paired) {
          body.rotation.y = ppa ? -.45 : -.48;
          body.rotation.z = 0;
          face.rotation.set(.05, ppa ? -.22 : -.26, 0);
          if (ppa) {
            left.arm(-.14, .17, .22);
            right.arm(.02, .14, .25);
          } else {
            left.arm(-.28, .18, .3);
            right.arm(.04, .14, .24);
          }
        } else {
          body.rotation.y = 0;
          left.arm(-.089, .144, .215);
          right.arm(.068, .131, .228);
        }
        break;
      case 'read': {
        const y = .306 + .015 * breath;
        left.arm(-.194, y, .378);
        right.arm(.194, y, .378);
        items.read[0].position.set(0, y, .416);
        break;
      }
      case 'type':
        left.arm(-.155, .295 + .029 * sin(phase * 16), .466 + .033 * nod);
        right.arm(.152, .298 + .027 * cos(phase * 14), .465 - .039 * nod);
        break;
      case 'cook': {
        const stir = phase * 4.7;
        left.arm(-.114 + .09 * cos(stir), .475 + .024 * nod, .412 + .072 * sin(stir));
        right.arm(.235, .331, .401);
        items.cook[0].position.copy(left.hand);
        items.cook[0].rotation.y = .23 * cos(stir);
        break;
      }
      case 'chop': {
        const chop = Math.abs(sin(phase * 9.5));
        face.rotation.x = .18;
        left.arm(-.16, .26, .39);
        right.arm(.13, .27 + .12 * chop, .39);
        items.chop[0].position.copy(right.hand);
        items.chop[0].rotation.x = .32 - .45 * chop;
        break;
      }
      case 'dishwash': {
        const scrub = phase * 7.2;
        body.rotation.x = .13 + .02 * breath;
        face.rotation.x = .22 + .04 * nod;
        left.arm(-.14, .31 + .018 * nod, .41);
        right.arm(.05 + .075 * cos(scrub), .34 + .065 * sin(scrub), .43 + .035 * sin(scrub));
        const [dish, padSponge, ...bubbles] = items.dishwash;
        dish.position.set(-.05, .31 + .018 * nod, .44);
        dish.rotation.set(.18, .22 * sin(phase * 2), -.22);
        padSponge.position.copy(right.hand);
        padSponge.rotation.set(.3, scrub * .4, .2);
        for (let bi = 0; bi < bubbles.length; bi++) {
          const age = (phase * .95 + bi * .33) % 1;
          bubbles[bi].scale.setScalar(sin(PI * age) * (.75 + .25 * (bi % 2)));
          bubbles[bi].position.set(-.04 + (bi - 1) * .09 + .035 * sin(phase * 4 + bi), .36 + age * .34, .46 - age * .06);
        }
        break;
      }
      case 'eat': {
        const bite = .5 + .5 * sin(phase * 3);
        left.arm(-.095, .367 + .21 * bite, .418 - .019 * bite);
        right.arm(.171, .299, .432);
        face.rotation.x = .072 * bite;
        items.eat[0].position.copy(left.hand);
        items.eat[1].position.set(.046, .309, .444);
        break;
      }
      case 'teach':
        right.arm(.33, .382 + .164 * nod, .378);
        items.teach[0].position.copy(right.hand);
        items.teach[0].rotation.y = .418 * breath;
        break;
      case 'weld': {
        if (ppa) break;
        // Same clock as the workbench. Lift the torch only during the one-second pause.
        const lift = sin(PI * Math.max(0, t % 3.2 - 2.2)) ** 2;
        body.rotation.set(.12 + .013 * breath - .064 * lift, 0, -.026 + .009 * nod);
        face.position.x = -.046;
        face.rotation.set(.036 - .18 * lift - (portrait ? .09 : 0), .134 + .037 * breath, -.056);
        const torch = items.weld[0];
        torch.position.set(.1, .9 + .065 * lift, .64 - .053 * lift).divideScalar(1.08);
        torch.rotation.set(.075 * breath, .081 * nod, .059 * breath);
        inverseTorso.copy(body.quaternion).invert();
        grip.set(.173, .106, -.187).applyQuaternion(torch.quaternion).add(torch.position);
        grip.sub(hips.position).sub(body.position).applyQuaternion(inverseTorso);
        right.arm(grip.x, grip.y, grip.z);
        grip.set(-.144, .994, .51).divideScalar(1.08).sub(hips.position).sub(body.position).applyQuaternion(inverseTorso);
        left.arm(grip.x, grip.y, grip.z);
        break;
      }
      case 'wash':
        face.rotation.x = 0;
        right.arm(.151 + .049 * sin(phase * 15), .547, .396);
        items.wash[0].position.copy(right.hand);
        break;
      case 'laundry': {
        const reach = .5 + .5 * sin(phase * 2);
        body.rotation.x = .14 + .24 * reach;
        face.rotation.x = .16;
        left.arm(-.19, .21, .325);
        right.arm(.095, .27 - .098 * reach, .348 + .246 * reach);
        break;
      }
      case 'clean':
      case 'cleanSweep': {
        const sweep = sin(phase * 3.8);
        body.rotation.x = .08;
        body.rotation.y = .14 * sweep;
        body.rotation.z = .04 * sweep;
        face.rotation.x = .12 + .02 * breath;
        left.arm(-.06 + .24 * sweep, .168, .401);
        right.arm(-.04 + .22 * sweep, .316, .381);
        items.clean[0].position.set(right.hand.x, .316, .38);
        items.clean[0].rotation.set(0, 0, -.18 * sweep);
        break;
      }
      case 'cleanWalk':
        left.arm(-.11 + .04 * swing, .195, .385);
        right.arm(.04 + .04 * swing, .34, .368);
        items.clean[0].position.set(right.hand.x, .34, .37);
        items.clean[0].rotation.set(0, 0, -.04 * swing);
        break;
      case 'cleanVacSweep': {
        const vac = sin(phase * 3.6);
        body.rotation.x = .09;
        body.rotation.y = .12 * vac;
        body.rotation.z = .035 * vac;
        face.rotation.x = .12 + .02 * breath;
        left.arm(-.22, .08, .12);
        right.arm(.14 + .18 * vac, .24, .34 + .08 * cos(phase * 3.6));
        items.cleanVac[0].position.set(right.hand.x, .24, right.hand.z);
        items.cleanVac[0].rotation.set(0, .24 * vac, -.08 * vac);
        break;
      }
      case 'cleanVacWalk':
        left.arm(-.24, .04 + .04 * swing, .1 + .06 * swing);
        right.arm(.16 + .04 * swing, .27, .34);
        items.cleanVac[0].position.set(right.hand.x, .27, .34);
        items.cleanVac[0].rotation.set(0, .06 * swing, 0);
        break;
      case 'chat':
        right.arm(.347, .387 + .148 * nod, .215);
        face.rotation.x += .137 * nod;
        break;
      case 'exercise':
        for (const s of sides) {
          const limb = s === -1 ? left : right;
          limb.arm(s * .352, .163 + .263 * breath, .142 + .16 * Math.abs(cos(phase * 2.44)), true);
          items.exercise[s === -1 ? 0 : 1].position.copy(limb.hand);
        }
        break;
      case 'play':
        body.rotation.z += .061 * nod;
        face.rotation.x = .045 + .03 * breath;
        left.arm(-.162, .21 + .017 * nod, .318);
        right.arm(.162, .21 - .017 * nod + .012 * sin(t * 23), .318);
        items.play[0].position.set(0, .21, .344);
        items.play[0].rotation.z = -.114 * nod;
        break;
      case 'phone':
        left.arm(-.102, .276, .372);
        right.arm(.091, .267 + .025 * nod, .367);
        items.phone[0].position.set(0, .321, .384);
        items.phone[0].rotation.x = .554;
        break;
      case 'relax':
      case 'coffee': {
        const rest = action === 'relax';
        const sip = (rest ? Math.max(0, sin(phase * .79 - 2)) ** 5 : Math.max(0, breath)) * (paired ? 1 - kiss : 1);
        const mug = items.coffee[0];
        const sign = ppa ? 1 : -1;
        const glance = paired && rest ? (.5 + .5*cos((t-(ppa?0:.38))*1.28)) * (1-kiss) * (1-sip) : 0;
        const low = rest ? .232 + .009*breath + .033*glance : .325;
        // One transform drives both cuffs and the cup, including the little
        // shared toast when they turn inwards, then lower their cups to kiss.
        mug.scale.setScalar(rest ? 1.14 : 1);
        mug.position.set(sign*(.035*glance-.059*kiss), low + sip * (.534-low), .371 + .045*sip + .026*glance);
        mug.rotation.x = -.532 * sip;
        left.arm(mug.position.x - .155, mug.position.y - .013, mug.position.z - .013);
        right.arm(mug.position.x + .157, mug.position.y - .014, mug.position.z - .009);
        face.rotation.x = -.234 - .067 * sip + .038 * breath;
        if (paired && rest) {
          body.rotation.z += -sign*.041*glance;
          body.rotation.y += sign*.105*glance;
          face.rotation.y = sign*((ppa ? .154 : .202)+.206*glance)-.026*nod;
        }
        if (rest) {
          body.rotation.x = -.109 + .083 * sip;
          face.rotation.z += .061 * sin(phase * 1.26);
          if (sip > .78) { lids.visible = true; eyes.visible = false; }
        }
        break;
      }
      case 'bored':
        face.rotation.set(.084, .092, .227 + .037 * breath);
        left.arm(-.254, .531, .212);
        right.arm(.191, .286, .408);
        items.bored[0].position.copy(right.hand);
        items.bored[0].rotation.y = phase * 4.45;
        break;
      case 'football': {
        const goal = Math.pow(.5 + .5 * breath, 2);
        body.position.y += goal * .047;
        face.rotation.x = -.072 - .29 * goal;
        for (const s of sides) {
          const limb = s === -1 ? left : right;
          limb.arm(s * (.294 + .16 * goal), .153 + .609 * goal, .32 - .152 * goal, cheering);
        }
        break;
      }
      case 'cofi': {
        const [cat, tail, head, catEyes, catLids] = items.cofi;
        const stroke = phase * 3.15;
        const nuzzle = .5 + .5 * cos(stroke);
        cat.position.set(0, .23 + .006 * breath, .362);
        head.position.set(.023 * nuzzle, .127 + .022 * nuzzle, .091);
        head.rotation.set(-.39 - .21 * nuzzle, .19 * nuzzle, -.155 * nuzzle);
        catLids.visible = nuzzle > .84 || phase % 4.24 < .14;
        catEyes.visible = !catLids.visible;
        tail.rotation.set(.19 * nod, .41 * sin(phase * 3.8), .28 * cos(phase * 4.1));
        left.arm(-.193, .169, .445);
        // Stroke the cheek under the right ear, following the cat's upward lean.
        right.arm(.233 + .019 * nuzzle, .355 + .129 * nuzzle, .46 + .035 * sin(stroke));
        face.rotation.x = .105 + .088 * nuzzle;
        face.rotation.z = -.065 * cos(stroke);
        break;
      }
      case 'idle':
        if (look > 0) right.arm(.28 + .128 * look, .018 + .537 * look, .087 + .109 * look);
        break;
    }
    // Brief responses keep the hands attached to any prop already in use.
    if (basic && action !== 'weld' && kiss <= .001) {
      face.rotation.x += .2*pet - .135*notice - .09*welcome;
      face.rotation.z += (ppa ? 1 : -1)*(.132*notice + .095*pet);
      face.rotation.y += (ppa ? 1 : -1)*.29*welcome;
      if (welcome > 0 && (action==='sit'||action==='idle')) {
        right.arm(.282+.09*welcome*sin(t*12), .016 + welcome*.54, .12+.19*welcome);
      }
    }
    if (paired && kiss > .001) {
      body.rotation.z += (ppa ? -.15 : .15) * kiss;
      face.rotation.y = (ppa ? .92 : -.92) * kiss + face.rotation.y * (1 - kiss);
      face.rotation.z += (ppa ? -.1 : .1) * kiss;
      face.rotation.x = -.06 * kiss + face.rotation.x * (1 - kiss);
      if (kiss > .65) {
        lids.visible = true;
        eyes.visible = false;
      }
    } else if (paired && (action === 'sit' || action === 'relax' || action === 'phone' || action === 'chat')) {
      face.rotation.y += (ppa ? .12 : -.12) * look;
      face.rotation.z += (ppa ? -.04 : .04) * look;
    }
    // A slight chin lift compensates for the higher portrait camera. Keep
    // reading, typing and laundry focused on the prop in front of the actor.
    if (portrait && (seated || action === 'laundry')) {
      face.rotation.x -= page ? .185 : .14;
      if (action === 'laundry') face.rotation.y -= .21 * sin(yaw - PI / 2);
    }
  }
  pose('idle', 0);
  return {root, pose};
}
