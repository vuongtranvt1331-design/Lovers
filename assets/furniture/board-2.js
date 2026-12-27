// An orbital science display. Keep the teaching plane flush with the stylus.
export default function observatory({rounded, box, ball, chalk}) {
  const x=-5.437, frame=0x363464, mint=0x65fce6;
  rounded(frame,x,1.721,-4.785,5.149,2.365,.223,.111);
  rounded(0x7fa3ff,x,1.721,-4.725,4.959,2.161,.139,.064);
  rounded(0x172e56,x,1.721,-4.679,4.872,2.078,.116,.057);
  for(const s of [-1,1]) {
    rounded(frame,x+s*2.546,1.72,-4.619,.224,1.404,.199,.092);
    rounded(mint,x+s*2.546,1.72,-4.505,.082,.938,.057,.028);
    for(let i=0;i<3;i++) {
      box(mint,x+s*(1.912+.145*i),2.845,-4.663,.079,.086,.041).rotation.z=-.39;
    }
  }
  // Planet, tilt of its ring and a tiny moon, in shallow relief.
  ball(0xb893ff,-7.052,1.72,-4.605,.439,.439,.153);
  const ring=[];
  for(let i=0;i<=24;i++) {
    const a=i*Math.PI/12;
    ring.push([-7.052+.682*Math.cos(a),1.72+.262*Math.cos(a)+.149*Math.sin(a)]);
  }
  chalk(ring,0xffdb82,.034);
  for(const [px,y,r] of [[-7.554,2.359,.064],[-6.544,2.377,.121],[-6.552,1.144,.061],[-7.628,1.099,.085]]) {
    ball(mint,px,y,-4.596,r,r,r*.71);
  }
  rounded(frame,x,.654,-4.562,1.312,.196,.244,.088);
  box(mint,x,.653,-4.431,.879,.055,.024);
  return {ink:0xccfffb,accent:0xff9eec,beam:mint};
}
