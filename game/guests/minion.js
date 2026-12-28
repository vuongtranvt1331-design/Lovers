import * as T from 'three';
import { part } from '../characters.js';

const { sin, cos, PI, hypot, sqrt, max } = Math;
const tau = PI * 2;
const ink = 0x22212a, black = 0x18151c, skin = 0xffcf41, denim = 0x437db4;
const steel = 0xc0c9d1, trim = 0x284c72, pocket = 0x5189bb;
const cycle = .72, stride = .9 * cycle;

// Duplicate no vertices along the seam of a closed ring.
function surface(n, rows, point, closed = false) {
  const coords = [], indices = [], width = closed ? n : n + 1;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i < width; i++) {
      coords.push(...point(i / n, j / rows, j));
      if (j < rows && i < n) {
        const a = j * width + i, b = j * width + (i + 1) % width;
        indices.push(a,b,a+width,b,b+width,a+width);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Cross sections run from the bottom to the crown.
function lathe(n, rows) {
  return surface(n, rows.length - 1, (u,v,j) => {
    const [y,r,d=r,z=0] = rows[j];
    return [r*sin(u*tau), y, z + d*cos(u*tau)];
  }, true);
}

function overalls(add, bead) {
  add(lathe(18,[[.138,0],[.145,.30,.28],[.19,.388,.36],[.255,.43,.402],[.382,.44,.41],[.393,.436,.408]]),denim);
  // Cylindrical bib and shoulder bands follow the yellow torso.
  function cloth(angle,y,lift) {
    const r = .428 - .025 * (y-.37) + lift;
    return [sin(angle)*r, y, cos(angle)*r*.941];
  }
  for (const back of [0,PI]) {
    add(surface(8,2,(u,v)=>cloth(back+(u-.5)*1.59,.35+.285*v,.01)),denim);
    for(const s of [-1,1]){
      add(surface(1,1,(u,v)=>cloth(back+s*.795,.37+.265*v,s*(.5-u)*.024)),denim);
    }
  }
  for (const s of [-1,1]) {
    add(surface(9,3,(u,v,j)=>{
      const a = (s<0 ? PI : 0) + .61 + (PI - 1.22)*u;
      return cloth(a,.532+.117*sin(PI*u)+(j>=2 ? .075 : 0),j===0||j===3 ? -.014 : .015);
    }),pocket);
    add(bead,ink,...cloth(s*.698,.58,.02),.032,.032,.026);
    add(bead,steel,...cloth(s*.698,.58,.042),.013,.014,.013);
  }
  // Sewn pocket and compact G-shaped insignia.
  add(surface(6,2,(u,v)=>cloth((u-.5)*.59,.348+.185*v+.041*(2*u-1)**4*(1-v),.019)),pocket);
  add(surface(13,1,(u,v)=>{
    const a=.14+u*(tau-.31),r=.075-.022*v;
    return cloth(r*cos(a)/.45,.438+r*sin(a),.025);
  }),ink);
  add(bead,ink,0,.438,.427,.026,.026,.009);
  add(bead,ink,.038,.44,.424,.041,.011,.009,0,.1);
}

function face(add, bead) {
  // The band wraps behind both silver rims. Convex eyelid patches retain the
  // half-lidded expression and the brown irises look to the same side.
  add(lathe(18,[[1.026,.42,.4],[1.036,.43,.409],[1.108,.43,.409],[1.117,.42,.4]]),ink);
  const lensZ=(x,y)=>.412+.09*sqrt(max(0,1-(x*x+y*y)/(.147*.147)));
  const rim=lathe(18,[[.16,.175],[.204,.195],[.432,.195],[.453,.188],[.455,.155],[.447,.145],[.408,.144]]);
  rim.rotateX(PI/2);
  for (const s of [-1,1]) {
    const X=.167*s, Y=1.074;
    add(rim,steel,X,Y,s*.001);
    function lid(lo,hi,col,offset,rows) {
      add(surface(8,rows,(u,v)=>{
        const b=lo+(hi-lo)*v,a=(u-.5)*PI;
        return [X+.147*sin(a)*cos(b),Y+.147*sin(b),.412+.09*cos(a)*cos(b)+offset];
      }),col);
    }
    lid(-PI/2,-.105,skin,.005,3);
    lid(-.122,.69,0xfffcf7,0,3);
    lid(.673,PI/2,skin,.004,2);
    function iris(dx,dy,r,col,offset,n){
      add(surface(n,2,(u,v)=>{
        const x=dx+r*(1-v)*cos(tau*u), y=max(-.014,dy+r*(1-v)*sin(tau*u));
        return [x,y,lensZ(x,y)+offset];
      }, true),col,X,Y);
    }
    iris(-.086,.017,.043,0x733722,.004,10);
    iris(-.089,.016,.029,black,.008,8);
    add(bead,0xffffff,X-.075,Y+.031,lensZ(-.075,.031)+.011,.009,.012,.007);
    add(bead,0x8d929d,s*.349,Y,.294,.024,.042,.049);
  }
  // A lopsided grin follows the surface of the cheeks.
  for (const teeth of [false,true]) {
    add(surface(7,1,(u,v)=>{
      const x=-.056+.239*u, upper=.745+.057*u*u;
      const y=upper-.062*sin(PI*u)**.72*(1-v*(teeth ? .82 : 1))-(teeth ? .005 : 0);
      return [x,y,sqrt(.405**2-(x*.93)**2)+(teeth?.006:0)];
    }),teeth?0xfff8ed:0x733e24);
  }
}

function sculpt() {
  const root=new T.Group();root.name='minion';
  const bead=new T.SphereGeometry(1,6,4);
  const head=new T.Group();head.name='Minion_Head';root.add(head);
  part(head,({add})=>{
    add(lathe(20,[[.343,.424,.398],[.714,.415,.391],[1.056,.408,.384],
      [1.183,.388,.366],[1.291,.335,.312],[1.38,.245,.229],[1.438,.131,.125],[1.456,0]]),skin);
    for(const s of [-1,1]) {
      for(let i=0;i<3;i++) {
        const w=.248+i*.029;
        add(surface(3,5,(u,v)=>{
          const a=tau*u, r=.0075*(1-.89*v);
          const x=s*(.023+w*v),y=1.448+(.163-i*.021)*v-.235*v*v;
          return [x,y+r*cos(a),.085*(i-1)+s*r*sin(a)];
        },true),ink);
      }
    }
    overalls(add,bead);
    face(add,bead);
  });
  const arm=part(head,({add})=>{
    add(surface(7,5,(u,v,j)=>{
      const [x,y,z,r]=[[.032,-.26,-.109,.026],[.081,-.212,-.076,.047],
        [.101,-.162,-.04,.048],[.079,-.108,-.012,.049],[.004,-.035,0,.055],[-.017,.005,0,.027]][j];
      return [x+r*sin(tau*u),y,z+r*cos(tau*u)];
    },true),skin);
    add(bead,ink,.039,-.247,-.112,.067,.079,.06,.44);
    add(bead,black,.064,-.22,-.062,.035,.04,.033);
  });
  const leg=part(root,({add})=>add(lathe(8,[[-1,.066,.078],[-.75,.079,.086],[0,.097,.101]]),denim));
  const boot=part(root,({add})=>{
    add(lathe(9,[[-.046,0,0,.03],[-.046,.105,.139,.03],[-.025,.109,.143,.03],
      [.022,.101,.135,.029],[.049,.063,.079,0],[.05,0,0]]),ink);
  });
  for(const [mesh,name] of [[arm,'Arm'],[leg,'Leg'],[boot,'Shoe']]){
    mesh.name='Minion_L'+name;
    mesh.receiveShadow=true;
    const other=mesh.clone();
    other.name='Minion_R'+name;
    other.scale.x=-1;
    mesh.parent.add(other);
  }
  return root;
}

let template;
export function createMinion(){
  // All walkers share the static vertex buffers, only the joint transforms differ.
  template ??= sculpt();
  const root=template.clone();
  const head=root.getObjectByName('Minion_Head');
  function side(name,s){
    const joint=part=>root.getObjectByName('Minion_'+name+part);
    const arm=joint('Arm'),leg=joint('Leg'),shoe=joint('Shoe');
    arm.position.set(.377*s,.64,0);
    return (u,bob,sway)=>{
      // Heel to toe roll, with the planted sole travelling backwards at walk speed.
      const v=max(0,(u-.53)/.47);
      const roll=.18*sin(2*PI*(u-.18));
      const pivot=roll<0?-.102:.164;
      const z=stride*(.265-u+v*v*(3-2*v))+.046*sin(roll)+pivot*(1-cos(roll));
      const y=.046*cos(roll)+pivot*sin(roll)+.062*sin(PI*v)**2;
      const x=s*.113;
      shoe.position.set(x,y,z);
      shoe.rotation.set(roll,s*.083,0);
      leg.position.set(x,.202+bob,0);
      const dz=z-.017, dy=leg.position.y-y-.016;
      leg.rotation.x=-Math.atan2(dz,dy);
      leg.scale.y=hypot(dz,dy);
      arm.rotation.set(.94*cos(tau*(u-.014))-.29,-s*.055,s*(.174+.066*sway));
    };
  }
  const left=side('L',1),right=side('R',-1);
  function walk(t){
    const u=t/cycle-Math.floor(t/cycle);
    const sway=sin(tau*u),bob=.018*(1-cos(2*tau*u-.22));
    head.position.set(.017*sway,bob,0);
    head.rotation.set(.019*sin(2*tau*u),-.084*cos(tau*u),-.031*sway);
    left(u,bob,sway);
    right((u+.5)%1,bob,-sway);
  }
  walk(0);
  return {root,head,walk};
}
