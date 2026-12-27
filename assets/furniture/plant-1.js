// Bird of paradise in a satin cream planter on a three-legged oak stand.
export default function plant({cyl,ring,rod,oval}) {
  for(let i=0;i<3;i++){
    const a=2*Math.PI*i/3, x=Math.cos(a), z=Math.sin(a);
    rod(0x935935,[.323*x,.032,.323*z],[.276*x,.395,.276*z],.036);
  }
  cyl(0xc78851,0,.221,0,.324,.078);
  cyl(0xf6dec1,0,.432,0,.31,.43,.265);
  ring(0xf9b251,0,.58,0,.302,.018,Math.PI/2);
  cyl(0x644338,0,.653,0,.277,.021);
  for(let i=0;i<8;i++){
    const angle=2.4*i, sn=Math.sin(angle), cs=Math.cos(angle);
    const tilt=1.142-.129*i, d=.178-.012*i, h=.893+.076*i;
    rod(0x456545,[0,.64,0],[sn*d,h,cs*d],.019,7);
    const r=d+.221*Math.sin(tilt), y=h+.221*Math.cos(tilt);
    const leaf=oval([0x347b63,0x4c9461,0x85b65a][i%3],r*sn,y,r*cs,.136,.297,.057);
    leaf.rotation.set(tilt,angle,0,'YXZ');
    rod(0xb6d66c,[sn*(d+.053),h,cs*(d+.053)],
      [sn*(r+.039),y+.051,cs*(r+.039)],.011,6);
  }
}
