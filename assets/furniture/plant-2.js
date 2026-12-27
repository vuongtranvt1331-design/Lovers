// Peach blossom in a celadon bowl. Each flower is one scalloped mesh with
// a raised pollen centre so the petals stay legible on tiny desk plants.
export default function peach({cyl, rod, oval}) {
  cyl(0x306459,0,.039,0,.218,.078,.209);
  cyl(0x78bfa9,0,.234,0,.316,.328,.204);
  cyl(0xffd481,0,.35,0,.31,.028,.297);
  cyl(0x9bdaca,0,.427,0,.333,.078);
  cyl(0x704437,0,.471,0,.287,.02);
  oval(0x95b954,-.085,.483,.043,.185,.067,.151,0,0,0,8,4);
  oval(0x619455,.122,.487,-.072,.127,.08,.152,0,0,0,8,4);

  const fork=[-.081,.858,-.033], crown=[.09,1.144,.013];
  const branches=[
    [0,.47,0], fork, crown, [-.022,1.405,.022], [.075,1.548,-.036],
    [-.328,1.049,.12], [-.317,1.213,.209], [-.353,1.293,-.099],
    [.321,1.246,.152], [.337,1.383,.076], [.17,1.175,-.316],
    [.042,1.087,.348], [-.149,1.404,-.242]
  ];
  const parents=[0,0,1,2,3,1,5,5,2,8,2,1,3];
  for (let i=1; i<branches.length; i++) {
    rod(i<3 ? 0x754035 : 0x985236, branches[parents[i]], branches[i], i<3 ? .061 : i<5 ? .036 : .024, 7);
  }
  for (const i of [5,6,7,8,9,10,11,12,3,4]) {
    const [x,y,z]=branches[i];
    const r=i===5 || i===8 ? .092 : .137;
    const a=.24+.97*z, b=-.22-1.06*x;
    const bloom=oval([0xf56896,0xffb3ce,0xff85ac][i%3],x,y,z,r,.068,r,a,i*1.3,b,20,4);
    const geo=bloom.geometry, p=geo.attributes.position;
    for (let j=0; j<p.count; j++) {
      const dx=p.getX(j), dz=p.getZ(j);
      const scallop=.83+.17*Math.cos(5*Math.atan2(dx,dz));
      p.setXYZ(j,dx*scallop,p.getY(j),dz*scallop);
    }
    geo.computeVertexNormals();
    const pollen=oval(0xffda76,x,y,z,.043,.03,.043,a,i*1.3,b,6,3);
    pollen.translateY(.065);
  }
  // Set each leaf's heel directly on its twig.
  for (const [i,tilt,turn] of [[5,.79,1.15],[8,.91,-1.36],[12,.36,.87],[10,1.21,-.63]]) {
    const start=branches[parents[i]];
    const [x,y,z]=branches[i].map((v,j)=>(start[j]+v)*.5);
    const blade=oval(0x80a84c,x,y,z,.057,.129,.043,tilt,0,turn,7,4);
    blade.translateY(.09);
  }
}
