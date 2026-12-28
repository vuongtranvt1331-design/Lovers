import { Group, Shape, ExtrudeGeometry, BufferGeometry, Float32BufferAttribute } from 'three';
import { part } from '../characters.js';
import { joint, rings, oval, pearl, tau, step } from './sculpt.js';

const yellow=0xffd51c, sun=0xffdf27, amber=0xf3b80d, dark=0x241e29, brown=0x78402a;
const {sin, cos}=Math;

// Shallow solid lightning bolt. Its plane sweeps out from the back.
function bolt(points) {
  const path=new Shape();
  for(const [i,[x,y]] of points.entries()) i ? path.lineTo(x,y) : path.moveTo(x,y);
  path.closePath();
  const g=new ExtrudeGeometry(path,{depth:.062,bevelThickness:.01,bevelSize:.009,bevelSegments:1});
  g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
  return g;
}

// Mouth follows the curvature of the muzzle.
function mouth(width,height) {
  const p=[], triangles=[];
  for(let j=0;j<2;j++) for(let i=0;i<=8;i++) {
    const x=i/4-1;
    const y=-.066-.021*x*x-(j?height:.002)*(1-x*x);
    p.push(width*x,y,.348-.019*x*x+(y+.06)*.19);
    if(j&&i) {
      if(i>1)triangles.push(i-1,i+8,i);
      if(i<8)triangles.push(i,i+8,i+9);
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(p,3));g.setIndex(triangles);g.computeVertexNormals();
  for(const i of [0,17])g.attributes.normal.setXYZ(i,0,0,1);
  return g;
}

export function createPikachu() {
  const root=new Group(), body=joint(root,'PikaBody',0,.5), head=joint(body,'PikaHead',0,.467,.032);
  const tail=joint(body,'Bolt',.148,-.21,-.213);
  const sides=[];
  part(body,({add})=>{
    add(rings(18,[
      [-.408,.01,.01,0,amber],[-.391,.269,.206,0,yellow],[-.35,.353,.256,0,yellow],
      [-.271,.393,.299,0,yellow],[-.15,.398,.314,0,yellow],[.044,.363,.303,0,yellow],
      [.272,.31,.237,0,sun],[.377,.196,.155,0,sun]
    ]),0xffffff);
    for(const y of [-.067,.071])add(oval,brown,0,y,-.273,.226,.032,.045);
  });
  part(head,({add})=>{
    add(rings(24,[
      [-.335,.012,.01,0,yellow],[-.29,.223,.21,0,yellow],[-.201,.333,.288,0,yellow],
      [-.13,.368,.321,0,sun],[-.071,.372,.332,0,sun],[.041,.35,.318,0,sun],[.193,.295,.278,-.014,sun],
      [.268,.221,.202,-.027,sun],[.318,.112,.126,-.032,sun],[.332,.008,.008,-.034,sun]
    ]),0xffffff);
    add(pearl,dark,0,-.018,.339,.024,.013,.012);
    add(mouth(.083,.137),0x61172c);
    add(oval,0xf58788,0,-.155,.333,.047,.039,.012,-.21);
    for(const s of [-1,1]) {
      add(oval,0xe32934,s*.283,-.098,.21,.082,.1,.041,0,s*.79);
      add(oval,dark,s*.167,.045,.286,.068,.075,.036,0,s*.51);
      add(pearl,0xffffff,s*.174-.013,.071,.318-s*.007,.023,.024,.014,0,s*.45);
    }
  });
  part(tail,({add})=>{
    add(bolt([[0,0],[.197,.024],[.162,.133],[.298,.16],[.262,.226],[.078,.18],[.115,.091],[0,.077]]),brown);
    add(bolt([[.209,.141],[.394,.189],[.316,.323],[.791,.395],[.727,.74],
      [.066,.388],[.241,.255],[.159,.23],[.20,.184],[.202,.208],[.232,.174]]),yellow);
  });
  for(const s of [-1,1]) {
    const label=s<0?'R':'L';
    const ear=joint(head,label+'Ear',s*.20,.21,-.03);
    const foot=joint(root,label+'Paw',s*.211,0,0);
    const arm=joint(body,label+'Arm',s*.246,.185,.121);
    const leg=joint(root,label+'Leg',s*.194,0,0);
    if(s<0) {
      part(ear,({add})=>{
        add(rings(10,[[0,.054,.044,0,yellow],[.166,.083,.065,0,yellow],[.331,.075,.053,0,sun],[.41,.061,.043,0,sun]]),0xffffff);
        add(rings(10,[[.41,.061,.043,0,dark],[.49,.032,.022,0,dark],[.546,.003,.003,0,dark]]),0xffffff);
      });
      part(foot,({add})=>add(oval,amber,0,.074,.035,.082,.081,.145));
      part(leg,({add})=>add(oval,yellow,0,-.5,0,.074,.704,.066));
      part(arm,({add})=>{
        add(oval,yellow,0,-.148,.016,.091,.203,.091);
        for(let i=-1;i<=1;i++)add(pearl,yellow,i*.033,-.334,.03,.024,.036,.032);
      });
    } else for(const [key,item] of Object.entries({ear,foot,arm,leg})) item.add(sides[0][key].children[0].clone());
    sides.push({s,ear,foot,arm,leg});
  }
  function walk(t) {
    const p=t*1.5,a=tau*p, bounce=.037*(1-cos(2*a));
    body.position.set(.025*sin(a),.5+bounce,.012);
    body.rotation.set(.05+.026*sin(2*a),.085*cos(a),-.036*sin(a));
    head.rotation.set(-.32-.04*cos(2*a-.48),.08*sin(a/3),.051*sin(a/3),'YXZ');
    tail.rotation.set(.088*cos(2*a-.3),.36+.154*sin(a-.62),-.05+.09*sin(2*a-.55));
    for(const {s,ear,foot,arm,leg} of sides) {
      step(foot,p+(s>0?.5:0),.52,.099);
      leg.position.y=.222+bounce;
      const dy=leg.position.y-foot.position.y-.065;
      leg.rotation.x=-Math.atan2(foot.position.z,dy);
      leg.scale.y=Math.hypot(dy,foot.position.z);
      foot.rotation.y=s*.17;
      ear.rotation.set(-.17+.128*sin(2*a-.7+s*.2),0,-s*((s>0?.29:.88)+.13*sin(a-.47)));
      arm.rotation.set(-.78+s*.36*cos(a),0,-s*.43);
    }
  }
  walk(0);
  return {root,body,head,tail,walk};
}
