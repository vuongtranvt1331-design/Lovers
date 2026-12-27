import * as T from 'three';

// Cofi faces local +Z. Her dark moustache is on the viewer's left.
// Cut each patch along the coat surface. Adjacent colors share the exact
// boundary and smooth normals, even on the back of the head.
export const fur = 0x291915, white = 0xfffcf4;
const velvet = 0x211411, ink = 0x130d0d;
const sides = [-1, 1];

function coat(width, height, distance) {
  const sphere = new T.SphereGeometry(1,width,height);
  const xyz = sphere.attributes.position, triangles=sphere.index.array;
  const points = Array.from({length:xyz.count},(_,i)=>new T.Vector3().fromBufferAttribute(xyz,i));
  const values = points.map(v=>distance(v.x,v.y,v.z));
  return [fur,white].map((color,side)=>{
    const vertices=[], indices=[], shared=new Map();
    const inside = i => (values[i]>0) === Boolean(side);
    function vertex(i,j=i) {
      const key = Math.min(i,j)*xyz.count+Math.max(i,j);
      if(!shared.has(key)) {
        const v = points[i].clone();
        if(i!==j) v.lerp(points[j],values[i]/(values[i]-values[j])).normalize();
        shared.set(key,vertices.length/3);
        vertices.push(v.x,v.y,v.z);
      }
      return shared.get(key);
    }
    for(let n=0;n<triangles.length;n+=3) {
      const polygon=[];
      for(let k=0;k<3;k++) {
        const i=triangles[n+k], j=triangles[n+(k+1)%3];
        if(inside(i)) polygon.push(vertex(i));
        if(inside(i)!==inside(j)) polygon.push(vertex(i,j));
      }
      for(let k=2;k<polygon.length;k++) indices.push(polygon[0],polygon[k-1],polygon[k]);
    }
    const g = new T.BufferGeometry();
    const coords = new T.Float32BufferAttribute(vertices,3);
    g.setAttribute('position',coords);
    g.setAttribute('normal',coords);
    g.setIndex(indices);
    return {g,color};
  });
}

const skull = coat(48,30,(x,y,z) => {
  const axis=x+.013+.014*Math.sin(8*y);
  const blaze=.202-.083*y-Math.hypot(axis,.86*Math.max(0,y-.62))-.012*Math.sin(11*y);
  const bib=-.104-.26*Math.abs(x)+.083*Math.cos(4*x)-y;
  return Math.max(Math.min(blaze,z-.34),Math.min(bib,z-.12),-.55-y);
});
// Two dark saddle patches with a white shoulder, bib, belly and legs.
const saddle = coat(32,20,(x,y,z) => Math.min(
  (z+.51-.084*x)**2/.219 + (y-.72)**2/.439 - 1,
  (z-.343+.035*x)**2/.068 + (y-.86)**2/.251 - 1
));
export function coatBody({add},x,y,z,w,h,d,yaw=0) {
  for(const {g,color} of saddle) add(g,color,x,y,z,w,h,d,0,yaw);
}

export function bell({ball,line},x,y,z,scale=1) {
  for(const s of sides) {
    ball(0x94c5d2,x+s*.047*scale,y+.023*scale,z-.011*scale,.022*scale,.019*scale,.018*scale);
    ball(s===1?0xebaeac:0xb9d6d2,x+s*.025*scale,y+.016*scale,z,.016*scale,.013*scale,.015*scale);
  }
  ball(0xacb6bf,x,y,z+.006*scale,.031*scale,.032*scale,.028*scale);
  ball(white,x-.009*scale,y+.011*scale,z+.031*scale,.009*scale,.009*scale,.005*scale);
  line(0x55565a,.0038*scale,[[x-.024*scale,y-.004*scale,z+.025*scale],
    [x,y-.009*scale,z+.034*scale],[x+.024*scale,y-.004*scale,z+.025*scale]]);
  ball(0x38404b,x,y-.009*scale,z+.033*scale,.007*scale,.007*scale,.004*scale);
}

// A rounded triangular ear with a smaller recessed pink panel, dark all the
// way to the tip. The ear bases extend inside the skull through the twitch.
const earShell = new T.ConeGeometry(1,1,12,4);
function drawEar({add},s,x,y,tilt) {
  add(earShell,velvet,x,y,-.01,.099,.218,.084,.04,0,tilt);
  add(earShell,0xbb8282,x+s*.002,y-.003,.022,.067,.164,.066,.12,0,tilt);
}
function whiskers({line},s) {
  for(const j of [-1,1]) {
    line(0xfff8e9,.0036,[[s*.112,-.069,.158],[s*.197,-.066+j*.014,.156],
      [s*.292,-.075+j*.033,.138]],true);
  }
}
function closedEyes({line}) {
  for(const s of sides) {
    const points=[[s*.048,.004,.183],[s*.092,-.015,.172],[s*.138,.009,.15]];
    line(0xbca99d,.008,points.map(([x,y,z])=>[x,y-.006,z]),true);
    line(ink,.012,points,true);
  }
}

export function cofiHead(parent,batch,mode) {
  const walking=mode==='walk', sleeping=mode==='nap';
  const ears=[], feelers=[];
  const head=batch(parent,brush=>{
    const {add,ball,line}=brush;
    for(const {g,color} of skull) add(g,color,0,0,0,.237,.19,.183);
    for(const s of sides) {
      if(!walking) {
        drawEar(brush,s,s*.15,.16,-s*.37);
        whiskers(brush,s);
      }
      // Short cheek tufts and a white ruff under the dark eye markings.
      ball(white,s*.147,-.075,.055,.088,.072,.089,0,0,s*.4);
      ball(white,s*.173,-.073,.052,.072,.039,.067,0,0,s*.54);
      ball(s===-1?fur:white,s*.042,-.058,.165,.061,.05,.033);
    }
    ball(fur,-.069,-.051,.158,.041,.041,.034,0,0,.34);
    ball(fur,.013,-.12,.127,.053,.061,.046,0,0,.31);
    ball(fur,.043,-.13,.116,.039,.042,.041);
    ball(ink,0,-.034,.196,.029,.017,.015);
    ball(ink,0,-.044,.196,.016,.016,.013);
    ball(0x9b8b87,-.009,-.03,.208,.007,.004,.003);
    for(const s of sides) {
      line(ink,.005,[[0,-.045,.204],[0,-.069,.201],[s*.029,-.083,.196],[s*.049,-.072,.197]]);
    }
    if(sleeping) closedEyes(brush);
  });
  head.name='Cofi face';
  if(sleeping) return {head};
  const eyes = batch(head,({ball})=>{
    for(const s of sides) {
      ball(0xb0ad87, s*.095,.009,.165,.038,.032,.019,0,s*.35,s*.11);
      ball(0x110f14, s*.095,.012,.17,.031,.029,.02,0,s*.35);
      ball(white,s*.087,.024,.19,.009,.01,.006);
    }
  });
  const lids=batch(head,closedEyes);
  lids.visible=false;
  if(walking) {
    head.scale.setScalar(1.46);
    for (const s of sides) {
      const ear=batch(head,brush=>drawEar(brush,s,0,0,0));
      ear.position.set(s*.15,.16,0);
      ear.rotation.z=-s*.285;
      ears.push(ear);
      const tuft=batch(head,brush=>whiskers(brush,s));
      tuft.geometry.translate(-s*.112,.069,-.158);
      tuft.position.set(s*.112,-.069,.158);
      feelers.push(tuft);
    }
  }
  return {head,eyes,lids,ears,whiskers:feelers};
}
