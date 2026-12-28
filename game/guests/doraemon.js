import * as T from 'three';
import {part} from '../characters.js';

// Coordinates in this sculpt are measured against the uploaded nón lá portrait.
// +Z faces the viewer. The head and torso are independent surfaces of revolution.
const {sin,cos,sqrt,PI,pow,abs,min,max}=Math, tau=2*PI;
const V=(...p)=>new T.Vector3(...p),sides=[-1,1];
const cyan=0x009ecc,white=0xfffdf8,pearl=0xfffefb;
const red=0xe53144,lacquer=0xe42636,ink=0x271e26;
const pupil=0x191821,slate=0x514858,hem=0x9297a0;
const gold=0xffbe29,shade=0xae5f10,glint=0xfffdfa;

function joint(parent,name,x=0,y=0,z=0){
 const g=new T.Group();g.name='Dora_'+name;g.position.set(x,y,z);parent?.add(g);return g;
}
// Bake all rigid details into their moving joint exactly once. This also
// collapses the eye, pupil and bell transforms after fitting their surfaces.
function mesh(p,geometry,color,x=0,y=0,z=0){
 const n=new T.Object3D();
 n.position.set(x,y,z);n.geometry=geometry;n.tint=color;
 p.add(n);return n;
}
function pack(joint, moving){
 const pieces=joint.children.filter(o=>!moving.has(o));
 if(!pieces.length)return;
 part(joint,({add})=>{
   function paint(node,parentMatrix){
     node.updateMatrix();
     if(parentMatrix)node.matrix.premultiply(parentMatrix);
     if(node.geometry)add(node.geometry.applyMatrix4(node.matrix),node.tint);
     for(const child of node.children)paint(child,node.matrix);
   }
   for(const piece of pieces)paint(piece);
 });
 joint.remove(...pieces);
}
function oval(p,m,x,y,z,rx,ry=rx,rz=rx,n=8){
 const a=mesh(p,new T.SphereGeometry(1,n,Math.ceil(.6*n)),m,x,y,z);
 a.scale.set(rx,ry,rz);return a;
}
function stroke(parent,material,r,points,n=6){
 const path=new T.CatmullRomCurve3(points.map(p=>V(...p)));
 return mesh(parent,new T.TubeGeometry(path,n,r,3),material);
}
function strip(n,m,point,back=false){
 const positions=[],normals=[],idx=[];
 for(let j=0;j<=m;j++)for(let i=0;i<n;i++){
  const [x,y,z,N]=point(tau*i/n,j/m);
  positions.push(x,y,z);
  if(N)normals.push(N.x,N.y,N.z);
  if(j<m){const a=j*n+i,b=j*n+(i+1)%n;idx.push(a,b,a+n,b,b+n,a+n)}
 }
 const g=new T.BufferGeometry();g.setIndex(back?idx.reverse():idx);
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 if(normals.length)g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 else g.computeVertexNormals();
 return g;
}
const faceZ=(x,y)=>.473*sqrt(max(0,1-(x/.507)**2-(y/.472)**2));
function makeHead(head){
 // The two shell patches share a geometric edge and analytical ellipsoid normals.
 // This keeps the white/blue boundary sharp and free of flicker at any distance.
 for(const whiteSide of [true,false]){
  const g=strip(22,whiteSide?6:8,(a,t)=>{
    const rim=1.114-.142*sin(a)+.018*cos(2*a);
    const az=whiteSide?rim*t:rim+(PI-rim)*t;
    const X=cos(a)*sin(az),b=sin(a)*sin(az),c=cos(az);
    const Y=b*cos(.244)-c*sin(.244),Z=b*sin(.244)+c*cos(.244);
    return [X*.507,Y*.472,Z*.473,V(X/.507,Y/.472,Z/.473).normalize()];
  },true);
  mesh(head,g,whiteSide?white:cyan);
 }
 const line=(path,r,n)=>stroke(head,ink,r,path.map(([x,y])=>[x,y,faceZ(x,y)+.0035]),n);
 // Slightly raised curved ink strokes conform to the cheeks.
 line([[0,.145],[0,.021],[0,-.119],[0,-.204],[0,-.258]],.006,8);
 for(const s of sides){
   line([[0,-.258],[s*.09,-.25],[s*.192,-.221],[s*.282,-.174],[s*.346,-.109],[s*.368,-.052],[s*.361,.001],[s*.351,.017]],.0077,12);
   const whiskers=[
     [[.207,.124],[.283,.155],[.364,.183],[.436,.204]],
     [[.211,.031],[.309,.044],[.401,.049],[.492,.041]],
     [[.208,-.059],[.294,-.074],[.387,-.099],[.475,-.133]]
   ];
   for(const row of whiskers){
    const path=row.map(([x,y],i)=>[s*x,y,faceZ(x,y)+[.003,.005,.012,.034][i]]);
    stroke(head,slate,.0063,path);
   }
   const eye=joint(head,s<0?'EyeLeft':'EyeRight',s*.111,.277,faceZ(.111,.277)+.007);
   eye.rotation.set(-.607,s*.17,-s*.039,'YXZ');
   oval(eye,slate,0,0,.001,.115,.166,.029,12);
   oval(eye,pearl,0,0,.002,.109,.16,.055,12);
   const lens=joint(eye,'Pupil'+(s>0?'R':'L'),-s*.047,-.025,.051);
   lens.rotation.set(.042,-s*.23,0);
   oval(lens,pupil,0,0,0,.033,.055,.014);
   oval(lens,glint,-.006,.009,.013,.011,.020,.004,6);
 }
 oval(head,lacquer,0,.156,.474,.063,.062,.059,10);
 oval(head,glint,-.018,.181,.523,.012,.014,.004,6).rotation.set(-.44,-.35,0);
}
const bodyZ=(x,y)=>-.014+.301*sqrt(max(0,1-(x/.334)**2-((y-.5)/.35)**2));
const tummyZ=(x,y)=>bodyZ(x,y)+.022-.018*((x/.273)**2+((y-.499)/.248)**2);
function makeBody(body){
 oval(body,cyan,0,.5,-.014,.334,.35,.301,14);
 // Smooth white belly and raised, open four-dimensional pocket.
 const bib=strip(16,4,(a,t)=>{
   const x=.273*t*cos(a),y=.499+.248*t*sin(a);
   return [x,y,tummyZ(x,y)];
 },true);
 mesh(body,bib,white);
 function pocket(a,t){
  const x=.213*cos(a),y=.507-.008*sin(a)**2-t*.183*sin(a);
  return [x,y,tummyZ(x,y)+.008+.015*sin(a)*(1-t*t)];
 }
 const points=[],indices=[],top=[],bottom=[];
 const rows=3, columns=12, width=columns+1;
 for(let j=0;j<=rows;j++){
   for(let i=0;i<=columns;i++){
     const a=i*PI/columns,t=j/rows;
     const vertex=pocket(a,t);points.push(...vertex);
     if(j===0)top.push(vertex);if(j===rows)bottom.push(vertex);
     if(j<rows&&i<columns){const q=j*width+i;indices.push(q,q+1,q+width,q+1,q+width+1,q+width);}
   }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setIndex(indices);g.computeVertexNormals();
 const N=g.attributes.normal;
 N.setXYZ(0,N.getX(1),N.getY(1),N.getZ(1));
 const i=N.count-1;
 N.setXYZ(i,N.getX(i-1),N.getY(i-1),N.getZ(i-1));
 mesh(body,g,pearl);
 // Close the pocket slit at grazing angles with a slim recessed lining.
 const lining=[];
 for(const [x,y,z] of top)lining.push(x,y,z,x,y-.002,tummyZ(x,y)-.003);
 const inside=new T.BufferGeometry();
 inside.setAttribute('position',new T.Float32BufferAttribute(lining,3));
 inside.setIndex(Array.from({length:columns},(_,i)=>[2*i,2*i+1,2*i+2,2*i+1,2*i+3,2*i+2]).flat());
 inside.computeVertexNormals();mesh(body,inside,hem);
 stroke(body,slate,.0075,top,10);
 stroke(body,hem,.0065,bottom,12);
 const collar=mesh(body,new T.TorusGeometry(.301,.031,5,18),red,0,.738,-.002);
 collar.rotation.x=PI/2;collar.scale.y=.938;
 const bell=joint(body,'Bell',0,.742,.309);
 // A single rim and the cutout remain readable at street scale. The bead
 // follows the torso instead of requiring an extra draw for its own pivot.
 bell.rotation.x=-.125;
 oval(bell,shade,0,-.017,.012,.016,.027,.015,6);
 const bead=joint(bell,'Brass',0,-.084,.025);
 oval(bead,gold,0,0,0,.078);
 const cut=mesh(bead,new T.TorusGeometry(.077,.0055,3,10),shade,0,.0175,0);
 cut.rotation.x=PI/2;
 oval(bead,ink,0,-.014,.074,.019,.018,.006,6).rotation.x=.194;
 stroke(bead,ink,.005,[[0,-.019,.075],[0,-.042,.064],[0,-.066,.04],[0,-.076,.02],[0,-.078,0]],4);
 const tail=joint(body,'Tail',0,.306,-.248);
 stroke(tail,ink,.01,[[0,0,0],[-.081,.008,-.128],[-.213,-.009,-.152],[-.336,.001,-.112],[-.404,.005,-.083]]);
 oval(tail,red,-.41,.008,-.08,.059,.059,.059,6);
 return tail;
}
function makeLimb(root,body,s){
 const suffix=s>0?'R':'L';
 const arm=joint(body,'Arm'+suffix,s*.277,.643,-.009);
 const length=s===1?.385:.283;
 mesh(arm,strip(8,5,(a,t)=>{
    const f=t*PI, y=length*(1.16*t-.206);
    const radius=.109*min(1,.025+pow(max(0,sin(f)),.33)*1.082)*(1-.10*t);
    const curve=.03*sin(t*PI);
    return [sin(a)*radius,y,cos(a)*radius+curve];
 }),cyan);
 oval(arm,pearl,0,length,0,.09,.09,.09,10);
 const leg=joint(body,'Leg'+suffix,s*.143,.356,-.007);
 // Merge the rounded ankle into the leg. Scale from the hip to the planted shoe.
 const legProfile=[[.01,-1.24],[.098,-1.17],[.136,-1],[.155,-.74],[.169,-.38],[.162,.01]];
 mesh(leg,strip(8,5,(a,t)=>{
    const [r,y]=legProfile[Math.round(5*t)];
    return [r*sin(a),y,r*1.03*cos(a)];
 }),cyan);
 const foot=joint(root,'Shoe'+suffix,s*.172,.081,.052);
 const sole=strip(12,6,(a,t)=>{
    const u=PI*(t-.5),r=max(0,cos(u))**.82;
    const y=sin(u);return [sin(a)*.178*r,.081*Math.sign(y)*abs(y)**.82,cos(a)*.219*r+.019*r];
 });
 mesh(foot,sole,pearl);
 return {s,arm,leg,foot};
}
const UP=new T.Vector3(0,1,0),DOWN=new T.Vector3(0,-1,0);
export function createDoraemon(addHat){
 const root=joint(null,'Model'),body=joint(root,'Body'),head=joint(body,'Head',0,1.134,0);
 makeHead(head);const tail=makeBody(body);

 const limbs=sides.map(s=>makeLimb(root,body,s)),axis=V(),anchor=V(),inverse=new T.Quaternion();
 const moving = new Set([head,body,tail]);
 for(const {arm,foot,leg} of limbs){
   moving.add(arm).add(foot).add(leg);
 }
 for(const joint of moving)pack(joint,moving);
 addHat(head,'doraemon');
 function pose(t,motion=1){
   const u=t/1.2,phi=u*tau,step=phi*2;
   const bounce=sin(step)**2, sway=cos(step);
   body.position.set(.021*motion*sin(step),motion*(.033*bounce-.013),0);
   body.rotation.set(.012*motion*cos(2*step),-.068*motion*sway,.032*motion*sin(step));
   inverse.copy(body.quaternion).invert();
   head.rotation.set(-.036-motion*(.022*cos(2*step)+.013),-.032-motion*(.106*sin(phi+.31)-.055*sway),motion*.04*sin(phi-.291),'YXZ');
   tail.rotation.y=motion*.214*sin(phi+.424);tail.rotation.z=motion*.098*cos(step);
   for(const {s,arm,leg,foot} of limbs){
     if(s>0){
       const waving=.671+motion*(.188*sin(phi+.32)-.141);
       axis.set(cos(waving),sin(waving),.16+motion*.11*sin(step));
     }else axis.set(-.015-motion*.353,-.866+.034*sin(step)*motion,-.645+motion*(.765-.865*cos(step)));
     arm.quaternion.setFromUnitVectors(UP,axis.normalize());
     const p=(2*u+(s>0?.5:0))%1, v=max(0,(p-.57)/.43);
     const lift=sin(PI*v)**2, fwd=.468*(.285-p+v*v*(3-2*v));
     foot.position.set(s*.18,.081+motion*.078*lift,.045+motion*fwd);
     foot.rotation.set(.169*motion*lift*(1-1.55*v),.089*s,0);
     anchor.copy(foot.position);anchor.y+=.08;anchor.z-=.035;
     anchor.sub(body.position).applyQuaternion(inverse);
     axis.subVectors(anchor,leg.position);
     const length=axis.length();
     leg.quaternion.setFromUnitVectors(DOWN,axis.normalize());
     leg.scale.y=length;
   }
 }
 pose(0,0);return {root,head,pose};
}
