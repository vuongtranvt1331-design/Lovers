import * as T from 'three';
import { part } from '../characters.js';

const {cos, sin, PI} = Math;
const pearl = 0xfffbfd, ink = 0x191822;

// Horizontal sections of the air cushions. Each ring stores y, lateral
// radius, depth, and the offset of its centre from the joint.
function cushion(steps, rows) {
  const p = [], tri = [];
  for (let j=0; j<rows.length; j++) {
    const [y, w, d, x=0, z=0] = rows[j];
    for (let i=0; i<steps; i++) {
      const a = 2*PI*i/steps;
      p.push(x+w*sin(a), y, z+d*cos(a));
      if (!j) continue;
      const k=j*steps+i, b=j*steps+(i+1)%steps;
      if (rows[j-1][1]) tri.push(k-steps,b-steps,k);
      if (w) tri.push(b-steps,b,k);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p,3));
  g.setIndex(tri);
  g.computeVertexNormals();
  return g;
}

export function createBaymax() {
  const root = new T.Group();
  function joint(parent,name,x,y,z) {
    const g = new T.Group();
    g.name = 'Baymax_'+name;
    g.position.set(x,y,z);
    parent.add(g);
    return g;
  }
  const body = joint(root,'Body',0,0,0);
  const head = joint(body,'Head',0,2.025,.033);
  const round = new T.SphereGeometry(1,10,6);
  const bead = new T.SphereGeometry(1,7,4);
  part(head,({add})=>{
    add(new T.SphereGeometry(1,14,8),pearl,0,0,0,.23,.159,.184);
    for (const s of [-1,1]) add(bead,ink,s*.103,.015,.168,.032,.035,.024,0,s*.35);
  });
  part(body,({add})=>{
    add(cushion(18,[
      [.402,0,0],[.433,.204,.197],[.519,.376,.349],[.66,.484,.449],
      [.858,.535,.486,0,.019],[1.061,.533,.491,0,.035],
      [1.308,.482,.413,0,.023],[1.58,.405,.331],[1.755,.315,.275],
      [1.868,.222,.188],[1.91,.139,.143],[1.92,0,0]
    ]), pearl);
  });

  const armShell = cushion(10,[
    [-1.115,0,0,.392,.048],[-1.094,.084,.105,.389,.047],
    [-.99,.135,.148,.392,.03],[-.823,.166,.178,.388,.019],
    [-.644,.178,.184,.347],[-.434,.164,.175,.262],
    [-.24,.143,.146,.153],[-.081,.104,.104,.046],[0,0,0]
  ]);
  const legShell = cushion(12,[
    [0,0,0,0,.036],[.006,.128,.15,0,.038],[.05,.169,.196,0,.03],
    [.189,.206,.219],[.365,.209,.224],[.542,.194,.204],[.66,.109,.124],[.685,0,0]
  ]);
  const arms=[], feet=[];
  for (const s of [-1,1]) {
    const side=s<0?'R':'L';
    const arm=joint(body,side+'Arm',.319*s,1.782,0);
    const foot=joint(root,side+'Foot',.209*s,0,0);
    if (!arms.length) {
      part(arm,({add})=>{
        add(armShell,pearl);
        add(round,pearl,.295,-1.075,.132,.049,.103,.057,.31,0,-.216);
        for (const [i,z] of [-.039,.05,.132].entries())
          add(bead,pearl,.399,-1.117,z,.051,.114-i*.005,.051,.18,0,-.56);
      });
      part(foot,({add})=>add(legShell,pearl));
    } else {
      arm.add(arms[0].children[0].clone());
      foot.add(feet[0].children[0].clone());
    }
    arm.scale.x=s;
    arms.push(arm);
    feet.push(foot);
  }
  // The wide feet stay planted for just over half the cycle. The torso
  // transfers its weight to the stance leg as the other knee lifts.
  function walk(t) {
    const p=t/1.04, a=p*2*PI;
    body.position.set(-.048*sin(a),.013+.017*cos(2*a),0);
    body.rotation.set(0,.052*cos(a),.042*sin(a));
    head.rotation.set(-.35+.029*cos(2*a),.2*sin(a*.5),-.06*sin(a),'YXZ');
    for (let i=0;i<2;i++) {
      const s=i ? 1 : -1;
      const u=(p+i*.5)%1, swing=Math.max(0,(u-.55)/.45);
      const lift=sin(PI*swing)**2;
      feet[i].position.set(s*(.215+.025*lift),.103*lift,.936*(.275-u+swing*swing*(3-2*swing)));
      feet[i].rotation.x=.18*lift*cos(swing*PI);
      arms[i].rotation.set(-s*.232*cos(a-.08),0,s*(.02+.038*sin(a)**2));
    }
  }
  walk(0);
  return {root,body,head,walk};
}
