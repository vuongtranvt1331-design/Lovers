// Dry-erase board with a magnetic fraction puzzle and a snap-on pen tray.
export default function whiteboard({rounded, box, disk, chalk, CylinderGeometry}) {
  const x=-5.437, sea=0x236a72, coral=0xf26352, gold=0xffbf40;
  rounded(sea,x,1.718,-4.775,4.97,2.298,.212,.103);
  rounded(0xe8fffb,x,1.718,-4.681,4.777,2.102,.116,.056);
  rounded(0x94c1ba,x,.707,-4.51,3.51,.129,.373,.061);
  for(const [i,color] of [sea,coral,gold].entries()) {
    const px=-6.781+.48*i;
    box(0xfff9f0,px,.819,-4.461,.354,.077,.092);
    box(color,px-.131,.819,-4.461,.127,.081,.097);
  }
  rounded(sea,-4.153,.839,-4.49,.434,.147,.23,.07);
  // The fourth quarter is pulled away from the other three.
  for(const [i,color] of [0x53bdad,gold,0x459bd7,coral].entries()) {
    const a=i*Math.PI/2, gap=i===3 ? .151 : .032;
    const px=-7.021+gap*Math.cos(a+.785), y=1.709+gap*Math.sin(a+.785);
    const slice=disk(color,px,y,-4.594,.571,.064);
    slice.geometry=new CylinderGeometry(1,1,1,10,1,false,a+Math.PI/2,Math.PI/2);
    slice.rotation.x=Math.PI/2;
  }
  chalk([[-6.289,.934],[-6.289,2.513]],0x8fc9cb,.016);
  for(const [i,color] of [gold,coral,sea].entries()) {
    disk(color,-5.703+i*.27,2.618,-4.585,.082,.08).rotation.x=Math.PI/2;
  }
  return {ink:0x164776,accent:0xe9504f,beam:0x179881};
}
