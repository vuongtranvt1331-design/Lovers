import { BufferGeometry, Float32BufferAttribute, Group, SphereGeometry, Color, Vector3 } from 'three';

export function joint(parent,name,x=0,y=0,z=0) {
  const pivot=new Group();
  pivot.name=name;
  pivot.position.set(x,y,z);
  parent.add(pivot);
  return pivot;
}

export const pearl = new SphereGeometry(1,7,4);
export const oval = new SphereGeometry(1,10,6);
export const tau = Math.PI*2;

// Wrap a row of vertices around each section without doubling the seam.
function surface(n,rows,point) {
  const positions=[], colors=[], indices=[];
  for(let j=0;j<rows.length;j++) {
    const tint=new Color(rows[j].at(-1));
    for(let i=0;i<n;i++) {
      positions.push(...point(j,tau*i/n));
      colors.push(tint.r,tint.g,tint.b);
      if(!j) continue;
      const a=j*n+i,b=j*n+(i+1)%n;
      indices.push(a-n,b-n,a,b-n,b,a);
    }
  }
  const g=new BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position',new Float32BufferAttribute(positions,3));
  g.setAttribute('color',new Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  return g;
}

// Horizontal rings [height, radius X, radius Z, offset Z, tint].
export function rings(n,rows,pleat=0) {
  return surface(n,rows,(j,a)=>{
    const [y,xr,zr,z]=rows[j];
    const r=1+pleat*Math.cos(a*8)*(1-j/rows.length);
    return [xr*Math.sin(a)*r,y,z+zr*Math.cos(a)*r];
  });
}

// Swept tapered locks and sleeves [x,y,z,radius,tint]. Transport the
// local frame along the centre line so bends have continuous normals.
export function sweep(n,rows) {
  const centers=rows.map(p=>new Vector3(...p));
  let side=new Vector3(1,0,0);
  const axes=centers.map((_,i)=>{
    const dir=centers[Math.min(centers.length-1,i+1)].clone().sub(centers[Math.max(0,i-1)]).normalize();
    if(Math.abs(dir.dot(side))>.995) side.set(0,1,0);
    const front=side.clone().cross(dir).normalize();
    side=dir.cross(front).normalize();
    return [side,front];
  });
  return surface(n,rows,(i,a)=>{
    const r=rows[i][3];
    return centers[i].clone().addScaledVector(axes[i][0],r*Math.sin(a))
      .addScaledVector(axes[i][1],r*Math.cos(a)).toArray();
  });
}

// The planted foot cancels forward velocity. Only advance it during swing.
export function step(foot,cycle,distance,lift) {
  const u=cycle-Math.floor(cycle), f=Math.max(0,(u-.54)/.46);
  const up=Math.sin(Math.PI*f)**2;
  foot.position.z=distance*(.27-u+f*f*(3-2*f));
  foot.position.y=lift*up;
  foot.rotation.x=.21*up*Math.cos(Math.PI*f);
}
