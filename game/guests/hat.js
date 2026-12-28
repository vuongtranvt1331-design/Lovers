import * as T from 'three';
import {part} from '../characters.js';

const {sin,cos,PI}=Math,TAU=PI*2,V=T.Vector3;
function surface(m,n,point,invert=false){
 const positions=[],indices=[],colors=[];
 for(let j=0;j<=n;j++) for(let i=0;i<m;i++){
   const [v,rgb]=point(i*TAU/m,j/n,i,j);
   positions.push(v.x,v.y,v.z);colors.push(Math.min(1,rgb.r),Math.min(1,rgb.g),Math.min(1,rgb.b));
   if(j<n){
      const a=j*m+i,b=j*m+(i+1)%m;
      if(!invert)indices.push(a,b,a+m,b,b+m,a+m);
      else indices.push(a,a+m,b,b,a+m,b+m);
   }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
function silk(points,col,width){
 const c=new T.CatmullRomCurve3(points.map(p=>new V(...p)));
 const skin=new T.Color(col);
 return surface(6,14,(a,v)=>{
   const dir=c.getTangentAt(v);
   const normal=c.getPointAt(v).normalize();
   const binormal=dir.clone().cross(normal).normalize();
   normal.crossVectors(binormal,dir).normalize();
   const p=c.getPointAt(v).addScaledVector(binormal,width*.5*sin(a)).addScaledVector(normal,width*.18*cos(a));
   return [p,skin.clone().multiplyScalar(.88+.12*cos(a))];
 });
}
export function addHat(head,name){
 const robot=name==='doraemon',r=robot?.693:.552,h=robot?.448:.352;
 const base=new T.Group();base.name='NonLa';head.add(base);
 const cone=new T.Group();base.add(cone);
 cone.name='PalmLeaf';
 cone.position.set(0,robot?.237:.124,robot?-.054:-.024);
 cone.rotation.x=robot?-.411:-.245;
 cone.rotation.z=robot?-.012:.034;
 // Overlapping palm leaves, smoothly rounded crown and the underside ribbing.
 const crown=v=>h*(1-v)+.022*sin(PI*v);
 part(cone,({add})=>{
   for(const outside of [true,false]){
      const a0=new T.Color(outside?0xf4d38c:0xe5bf76);
      const a1=new T.Color(outside?0xffe5a6:0xffdf95);
      add(surface(48,4,(a,u,i)=>{
        const v=.028+.972*u;
        const plane=Math.floor(i/3);
        const seam=i%3===0,edge=i%3===1;
        const y=crown(v)+(outside?.002:-.013)+(seam?-.0013:.0006)*v;
        const tint=a0.clone().lerp(a1,.43+.16*sin(7*a)+.098*cos(3*a)+.13*sin(plane*135.8)+.08*(i%4));
        const detail=seam?.898:edge?1.04:1+.013*sin(i*9.4);
        return [new V(r*v*sin(a),y,r*v*cos(a)),tint.multiplyScalar(1+(detail-1)*Math.sqrt(v))];
      },outside),0xffffff);
   }
   function ring(t,thick,dy,color){
     const q=new T.TorusGeometry(t*r,thick,5,36);
     q.rotateX(PI/2).translate(0,crown(t)+dy,0);add(q,color);
   }
   ring(1,.012,-.004,0xb27337);
   ring(.989,.0095,.002,0xffdf94);
   for(let j=1;j<=3;j++)ring(j*.25,.006,-.014,0xbd833d);
   const cap=new T.SphereGeometry(1,10,6);
   cap.scale(r*.046,.018,r*.046).translate(0,h-.011,0);add(cap,0xe6ad5e);
 });
 part(base,({add})=>{

   for(const s of [-1,1]){
     const points=robot?
      [[.54,.33,.063],[.544,.17,.084],[.515,.017,.119],[.463,-.143,.169],[.381,-.267,.201],[.277,-.361,.207],[.17,-.403,.209],[-.001,-.422,.231]]:
      [[.362,.238,.044],[.34,.138,.09],[.318,.012,.116],[.283,-.086,.113],[.222,-.193,.138],[.119,-.269,.135],[-.001,-.297,.108]];
     const fitted=points.map(([x,y,z])=>[x*s,y,z]);

     const a=robot?.774:.652,b=robot?.206:.17;
     const anchor=new V(s*r*a,crown(Math.hypot(a,b))-.008,r*b).applyQuaternion(cone.quaternion).add(cone.position);
     fitted[0]=anchor.toArray();
     add(silk(fitted,robot?0xf54893:0x7841b9,robot?.057:.043),0xffffff);
   }
 });
 return base;
}
