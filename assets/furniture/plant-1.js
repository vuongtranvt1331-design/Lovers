// A small cedar in a mossy, cream-glazed planter. Three soft skirts of
// needles flare out at the bottom, with the tips offset around the trunk.
export default function pine({cyl, oval}) {
  cyl(0x9d6046, 0,.035,0, .224,.07,.207);
  cyl(0xfce5b7, 0,.238,0, .31,.374,.215);
  cyl(0xf7b25d, 0,.344,0, .298,.044,.287);
  cyl(0xfff2d7, 0,.432,0, .327,.084);
  cyl(0x78503e, 0,.477,0, .278,.019);
  cyl(0x995a3d, 0,.643,0, .068,.37,.106,0,0,9);
  for (const [x,z,r] of [[-.134,.064,.112],[.1,.125,.089],[.126,-.111,.095]]) {
    oval(0x99b95c,x,.492,z,r,.055,r,0,0,0,8,4);
  }

  for (const [color,y,r,h,turn] of [
    [0x24705b,.874,.472,.253,0],
    [0x3a9c71,1.132,.379,.269,.52],
    [0x7abd68,1.402,.293,.267,.12]
  ]) {
    const skirt = oval(color,0,y,0,1,1,1,0,turn,0,24,8);
    const geo = skirt.geometry, p = geo.attributes.position;
    for (let i=0; i<p.count; i++) {
      const x=p.getX(i), t=p.getY(i), z=p.getZ(i);
      const tip = Math.cos(6*Math.atan2(x,z)+turn) * (1-t*t);
      const scale = r*(.79-.47*t+.08*tip);
      p.setXYZ(i,x*scale,h*(t-.25*(1-t*t)-.17*tip),z*scale);
    }
    geo.computeVertexNormals();
  }
}
