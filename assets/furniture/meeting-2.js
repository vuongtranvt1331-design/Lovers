// A bevelled conference console. Its tabletop projector wakes for meetings.
export default function projectionTable({disk,rounded,box,seat,ball,litSurface}) {
  const navy=0x293257, white=0xdbe9ff, cyan=0x5ff1eb, violet=0x7359b8;
  for(const x of [4.692,6.847]) {
    rounded(navy,x,.094,2.822,.847,.134,.957,.063);
    rounded(white,x,.394,2.822,.529,.641,.742,.109);
    rounded(violet,x,.401,2.822,.557,.16,.778,.065);
    for(const s of [-1,1]){
      seat(x,s===-1?1.739:3.928,navy,-s);
      const z=2.822+s*.358;
      rounded(white,x,.811,z,.795,.048,.489,.023);
      box(violet,x,.836,z,.739,.025,.433);
      for(let i=0;i<3;i++) box(cyan,x-.072+i*.056,.852,z-.116+i*.116,.429-i*.078,.012,.046);
    }
  }
  rounded(navy,5.782,.673,2.822,4.178,.185,1.538,.089);
  rounded(cyan,5.782,.708,2.822,4.212,.041,1.549,.02);
  rounded(violet,5.782,.76,2.822,4.204,.054,1.548,.026);
  for(const s of [-1,1]) {
    rounded(white,5.782+s*2.038,.707,2.822,.371,.208,1.346,.101);
    disk(navy,5.782+s*2.038,.819,2.822,.1,.028);
  }
  disk(white,5.782,.828,2.822,.429,.082);
  disk(navy,5.782,.887,2.822,.373,.069);
  disk(cyan,5.782,.922,2.822,.284,.022);
  const orb=litSurface(ball(cyan,5.782,1.363,2.822,.258,.258,.258),cyan);
  const moon=litSurface(ball(white,5.782,1.363,2.822,.079,.079,.079),0xffcd7e);
  const beam=litSurface(disk(cyan,5.782,1.032,2.822,.086,.219),0x78bcff);
  orb.visible=moon.visible=beam.visible=false;
  return (t,active)=>{
    orb.visible=moon.visible=beam.visible=active;
    if(!active) return;
    const a=t*1.13;
    orb.position.y=1.371+.047*Math.sin(2*a);
    beam.scale.y=orb.position.y-1.128;
    beam.position.y=.93+beam.scale.y/2;
    moon.position.set(5.782+.47*Math.cos(a),orb.position.y+.149*Math.sin(a),2.822+.436*Math.sin(a));
  };
}
