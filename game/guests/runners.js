import * as T from 'three';
import { part } from '../characters.js';

const {sin,cos,PI}=Math;
const ink=0x241c26, white=0xfffdf5, pink=0xf98b99;
const down=new T.Vector3(0,-1,0);

function joint(parent,name,x=0,y=0,z=0) {
  const node=new T.Group();
  node.name=name;
  node.position.set(x,y,z);
  parent.add(node);
  return node;
}

function oval(add,color,x,y,z,w,h,d,n=7,rx=0,ry=0,rz=0) {
  add(new T.SphereGeometry(1,n,Math.ceil(n/2)),color,x,y,z,w,h,d,rx,ry,rz);
}

function curve(add,color,r,path,n=4,k=4) {
  const spine=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
  add(new T.TubeGeometry(spine,n,r,k),color);
}

// A curved, triangular ear with a recessed pink inner panel.
function pointedEar(add,s,fur) {
  const p=[[.092,.245,.025],[.224,.341,.019],[.473,.478,-.073],
    [.402,.317,.012],[.385,.151,.045],[.282,.05,.08]];
  const ear=new T.BufferGeometry();
  const v=[],idx=[],c=[];
  for(const [scale,dz,tint] of [[1,0,fur],[.80,.031,fur],[.79,.03,pink]]) {
    const col=new T.Color(tint);
    for(const [x,y,z] of p) {
      v.push(s*(.30+(x-.30)*scale),.26+(y-.26)*scale,z+dz);
      c.push(col.r,col.g,col.b);
    }
  }
  v.push(.307*s,.245,.009,.29*s,.244,-.145);
  for(const tint of [pink,fur]) c.push(...new T.Color(tint).toArray());
  for(let i=0;i<6;i++) {
    const j=(i+1)%6;
    idx.push(i,6+i,j, j,6+i,6+j, 12+i,18,12+j, i,j,19);
  }
  ear.setAttribute('position',new T.Float32BufferAttribute(v,3));
  ear.setAttribute('color',new T.Float32BufferAttribute(c,3));
  ear.setIndex(s===1?idx:idx.reverse());
  ear.computeVertexNormals();
  add(ear,0xffffff);
}

function face(head,cat,fur,belly) {
  part(head,({add})=>{
    oval(add,fur,0,0,0,.376,.345,.336,12);
    for(const s of [-1,1]) {
      if(cat) {
        pointedEar(add,s,fur);
        for(const [y,a] of [[-.06,1.58],[-.139,1.97]]) {
          add(new T.ConeGeometry(1,1,7),fur,.341*s,y,.09,.106,.29,.122,0,0,-s*a);
        }
        oval(add,0xffe46b,s*.13,.061,.286,.098,.176,.057,12,-.13,s*.35,-s*.226);
        oval(add,0x488735,s*.111,.012,.339,.051,.095,.021,9,0,s*.30);
      } else {
        oval(add,fur,.352*s,.194,-.061,.218,.232,.089,8,-.12,s*.57);
        oval(add,0xf09784,.372*s,.199,-.001,.163,.182,.055,8,-.12,s*.57);
        oval(add,white,.137*s,.059,.291,.087,.14,.055,10,-.12,s*.38);
      }
      const x=s*(cat?.106:.128);
      oval(add,ink,x,.021,.353,.035,.075,.018,7,0,s*.35);
      oval(add,white,x-.008,.059,.367,.013,.018,.01,5);
      const b=cat?.244:.218;
      curve(add,ink,cat?.019:.012,[[s*.06,b-.021,.26],[s*.14,b,.21],[s*.207,b-.022,.166],[s*.244,b-.068,.158]],5);
    }
    // Open smile and overlapping muzzle lobes.
    oval(add,belly,0,-.17,.208,.238,.165,.125,9);
    oval(add,ink,0,-.178,.304,.14,.11,.042,8);
    oval(add,0xfa5772,0,-.226,.337,.071,.039,.018);
    for(const s of [-1,1]) {
      oval(add,belly,s*.096,-.113,.331,.122,.082,.087,8,0,s*.24,s*.17);
      for(let j=0;j<2;j++) {
        curve(add,ink,.005,[[s*.14,-.113,.368],[s*.28,-.091-.035*j,.347],[s*.434,-.04-j*.094,.27]],3,3);
      }
      add(new T.ConeGeometry(1,1,6),fur,.026*s,.347,.035,.047,.131,.051,-.5,0,-s*.61);
    }
    if(!cat) add(new T.BoxGeometry(),white,0,-.196,.355,.067,.051,.032);
    oval(add,ink,0,-.079,.418,.071,.049,.042,8);
    oval(add,white,-.021,-.061,.455,.016,.009,.006,5);
  });
}

export function createRunner(id) {
  const cat=id==='tom',fur=cat?0x707b91:0xbc682d,belly=cat?white:0xffcf8a;
  const size=cat?1:.483,cycle=cat?.585:.349;
  const root=new T.Group(),rig=joint(root,id);
  rig.scale.setScalar(size);
  const body=joint(rig,'Body'),head=joint(body,'Head',0,1.484,.168);
  face(head,cat,fur,belly);
  part(body,({add})=>{
    oval(add,fur,0,.773,.007,.262,.394,.222,cat?10:8,.14);
    oval(add,fur,0,1.092,.077,.221,.292,.177,cat?9:8,.22);
    oval(add,cat?0xd0d2d6:belly,0,.853,.183,.189,.349,.102,cat?12:8,.182);
  });
  const tail=joint(body,'Tail',0,.613,-.16);
  part(tail,({add})=>{
    if(cat) {
      curve(add,fur,.07,[[0,0,0],[0,-.05,-.236],[0,.128,-.459],[0,.17,-.568]],7,7);
      oval(add,white,0,.164,-.577,.072,.071,.061,8);
      add(new T.ConeGeometry(1,1,7),white,0,.156,-.645,.072,.183,.072,-1.72);
    } else {
      curve(add,0xa44b26,.027,[[0,0,0],[0,-.221,-.272],[0,-.183,-.613],[0,-.038,-.781]],7);
    }
  });
  const limbs=[-1,1].map(s=>{
    const side=s<0?'L':'R';
    const arm=joint(body,'Arm'+side,.179*s,1.133,.103);
    const hand=cat?white:fur;
    part(arm,({add})=>{
      curve(add,fur,cat?.071:.061,[[0,0,0],[s*.094,-.122,-.087],[s*.147,-.281,-.107],
        [s*.152,-.306,.003],[s*.151,-.251,.218]],7,6);
      oval(add,hand,s*.151,-.24,.235,.101,.106,.107,8);
      oval(add,hand,s*.077,-.221,.251,.047,.061,.066,6);
      if(cat) for(const j of [-1,0,1]) oval(add,hand,s*.16+j*.047,-.229,.302,.041,.064,.045,6);
    });
    const thigh=joint(body,'Thigh'+side,.116*s,.58,0);
    part(thigh,({add})=>oval(add,fur,0,-.432,0,.109,.85,.109,cat?10:8));
    const foot=joint(rig,'Foot'+side);
    part(foot,({add})=>{
      add(new T.CylinderGeometry(.092,.073,.246,8),fur,0,.122,0);
      oval(add,fur,0,.239,0,.094,.091,.094,7);
      oval(add,hand,0,0,.06,.116,.086,.176,8);
      if(cat) for(const j of [-1,0,1]) oval(add,hand,j*.059,-.006,.177,.053,.063,.077,6);
    });
    return {s,arm,thigh,foot};
  });
  const axis=new T.Vector3();
  function walk(t) {
    const u=t/cycle,angle=u*PI*2;
    body.position.y=.031-.044*cos(2*angle-2.45);
    head.rotation.set(-.15+.041*sin(2*angle),.043*sin(angle),.04*cos(angle),'YXZ');
    tail.rotation.set(.14+.118*sin(2*angle),.30*sin(angle+.25),.056*cos(angle));
    for(const {s,arm,thigh,foot} of limbs) {
      const phase=u+(s>0?.5:0),p=phase-Math.floor(phase);
      const v=Math.max(0,(p-.38)/.62),lift=sin(PI*v)**2;
      // Stance travels backward at exactly 1.8 units/s; swing recovers both feet.
      const forward=1.8*cycle*(.19-p+v*v*(3-2*v))/size;
      arm.rotation.x=.08+.82*cos(p*2*PI+.386);
      foot.position.set(s*.119,.086+.256*lift,forward);
      foot.rotation.x=lift*(.36+1.08*cos(PI*v));
      axis.set(0,.238,0).applyQuaternion(foot.quaternion).add(foot.position)
        .sub(body.position).sub(thigh.position);
      thigh.scale.y=axis.length();
      thigh.quaternion.setFromUnitVectors(down,axis.normalize());
    }
  }
  walk(0);
  return {root,head,walk};
}
