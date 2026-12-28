import * as T from 'three';
import {part} from '../characters.js';

const {PI,sin,cos,sqrt}=Math;
const fur=0x777262, belly=0xf0e3a0, ink=0x282327, claw=0x524e4c;
// Continuous forehead, shoulders and haunches, measured against the supplied drawing.
// Each ring gives height, width radius, depth radius, and forward offset.
const coat=[
  [.105,.01,.01,.03],[.133,.272,.273,.04],[.222,.45,.422,.052],
  [.432,.576,.548,.071],[.682,.642,.612,.057],[.951,.637,.577,.043],
  [1.148,.588,.521,.025],[1.34,.51,.461,.012],[1.462,.461,.407,0],
  [1.59,.424,.375,-.019],[1.679,.358,.316,-.027],[1.752,.259,.241,-.031],
  [1.788,.12,.125,-.035],[1.797,.001,.001,-.035]
];

function shape(n,m,point,loop=false) {
  const position=[],index=[],stride=loop ? n : n+1;
  for(let j=0;j<=m;j++) for(let i=0;i<stride;i++){
    position.push(...point(i/n,j/m,j));
    if(j<m && i<n){
      const a=j*stride+i,b=j*stride+(i+1)%stride;
      index.push(a,b,a+stride,b,b+stride,a+stride);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(position,3));
  g.setIndex(index);g.computeVertexNormals();
  return g;
}
function rings(profile,n){
  return shape(n,profile.length-1,(u,v,j)=>{
    const [y,w,d,z,x=0]=profile[j];
    return [x+w*sin(2*PI*u),y,z+d*cos(2*PI*u)];
  },true);
}
function section(y){
  const j=coat.findIndex(row=>row[0]>=y),lo=coat[j-1],hi=coat[j];
  const f=(y-lo[0])/(hi[0]-lo[0]);
  return lo.map((p,i)=>p+(hi[i]-p)*f);
}
function front(x,y,pad){
  const [,w,d,z]=section(y);
  return [x,y,z+d*sqrt(Math.max(0,1-(x/w)**2))+pad];
}
function markings(add){
  // Wrap the bib around the same profile as the torso. The staggered 3+4
  // pattern stays visible from the side as the character waddles past.
  const bib=[.129,.133,.158,.222,.31,.432,.553,.682,.806,.951,1.049,1.148,1.201,1.234,1.252,1.259];
  add(shape(16,bib.length-1,(u,v,j)=>{
    const y=bib[j], [,w,d,z]=section(y);
    const phi=(2*u-1)*1.315*sqrt(Math.max(0,1-((y-.694)/.565)**2));
    return [(w+.013)*sin(phi),y,z+(d+.013)*cos(phi)];
  }),belly);
  for(const x of [-.312,0,.312,-.406,-.135,.135,.406]){
    const y=(x===0 || Math.abs(x)===.312 ? 1.081 : .931)-.21*x*x;
    add(shape(6,1,(u,v)=>{
      const k=2*u-1;
      return front(x+.093*k,y+(.024+.049*v)*(1-Math.abs(k)**1.52)+.005*v,.024);
    }),0x6a665d);
  }
  // The teeth sit on a curved ribbon, with narrow separators instead of boxes.
  function grin(u,v,pad,inset){
    const k=(2*u-1)*inset;
    return front(.342*k,1.433+(v-.765)*.148*(1-k*k),pad);
  }
  add(shape(16,4,(u,v)=>grin(u,v,.009,1)),ink);
  add(shape(16,4,(u,v)=>grin(u,.055+.89*v,.015,.956)),0xfffef4);
  for(let i=-2;i<=2;i++)add(shape(1,4,(u,v)=>
    grin(.5+i*.176+(u-.5)*.012,v,.021,1)),claw);
}

export function createTotoro(){
  const root=new T.Group(), body=new T.Group(), limbs=[];
  root.name='totoro';body.name='totoro-body';root.add(body);
  const dot=new T.SphereGeometry(1,6,4),eye=new T.SphereGeometry(1,8,6);
  const tip=new T.ConeGeometry(1,2,5,1,true);
  const whisker=new T.CylinderGeometry(.005,.011,1,4,1,true);
  part(body,({add})=>{
    add(rings(coat,24),fur);
    markings(add);
    add(eye,fur,0,.415,-.53,.266,.204,.294,.08);
    add(dot,ink,0,1.53,.388,.066,.023,.036);
    for(const s of [-1,1]){
      const p=front(s*.248,1.549,.007);
      add(eye,0xfffff6,...p,.071,.068,.048,0,s*.51);
      add(dot,ink,p[0]+s*.013,1.553,p[2]+.047,.032,.033,.021);
      add(dot,0xffffff,p[0]+s*.008,1.567,p[2]+.066,.009,.009,.007);
      for(let i=-1;i<=1;i++)
        add(whisker,ink,s*.551,1.459+i*.063,.228,.99,.335,.99,0,s*.16,s*(-PI/2+i*.178));
    }
  });
  for(const s of [-1,1]){
    const ear=part(body,({add})=>add(rings([
      [-.035,.042,.05,0],[.067,.043,.051,0],[.139,.091,.076,0],
      [.236,.083,.062,0],[.32,.052,.049,.006],[.367,.012,.017,.016]
    ],8),fur));
    ear.position.set(s*.238,1.726,-.025);
    const arm=part(body,({add})=>{
      add(rings([
        [-.849,.045,.057,.094,s*.162],[-.738,.09,.114,.064,s*.19],
        [-.5,.118,.143,.017,s*.187],[-.248,.122,.157,0,s*.127],
        [-.045,.109,.136,0,s*.034],[.102,.012,.039,0,-s*.038]
      ],10),fur);
      for(let i=-1;i<=1;i++)add(tip,claw,s*.155+.038*i,-.852,.119,.02,.066,.019,PI-.22);
    });
    arm.position.set(s*.46,1.26,0);
    const foot=part(root,({add})=>{
      add(new T.SphereGeometry(1,10,6),0x696455,0,0,0,.165,.142,.249);
      for(let i=-1;i<=1;i++)add(tip,claw,i*.072,.061,.215-.019*i*i,.027,.068,.028,1.83);
    });
    foot.name='totoro-foot-'+limbs.length;
    foot.position.x=s*.285;
    limbs.push({s,ear,arm,foot});
  }
  function walk(t){
    const cycle=t/1.04,a=cycle*2*PI,sway=sin(a);
    body.position.set(-.037*sway,.018*(1-cos(2*a)),.049);
    body.rotation.set(-.13+.015*cos(2*a),-.104*cos(a),.033*sway);
    for(const {s,ear,arm,foot} of limbs){
      const phase=(cycle+(s>0 ? .5 : 0))%1;
      const u=Math.max(0,(phase-.56)/.44), lift=sin(PI*u)**2;
      foot.position.z=.167+.9*1.04*(.28-phase+u*u*(3-2*u));
      foot.position.y=.142+.111*lift;
      foot.rotation.set(.179*lift*(1-2*u),s*.099,0);
      arm.rotation.x=-s*.277*cos(a-.05);
      ear.rotation.set(.099*sin(2*a+s*.33),0,-s*.152-.054*sin(a-.7));
    }
  }
  walk(0);
  return {root,walk,head:body};
}
