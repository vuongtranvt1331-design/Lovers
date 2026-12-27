// Passive hydroponic pod with luminous nutrient well and star-shaped bracts.
export default function plant({cyl,ring,oval,rod}) {
  const violet=0x596698, cyan=0x7affec;
  cyl(violet,0,.096,0,.339,.192,.267);
  cyl(cyan,0,.212,0,.307,.069,.319);
  cyl(0xe0ecff,0,.447,0,.354,.436,.302);
  ring(violet,0,.661,0,.34,.035,Math.PI/2);
  cyl(0x359998,0,.673,0,.319,.031);
  ring(cyan,0,.692,0,.239,.018,Math.PI/2);
  for(let i=0;i<10;i++){
    const a=i*2.4, x=Math.sin(a),z=Math.cos(a), t=1.12-i*.096;
    const leaf=oval(i%2?0x4eb9a1:0x45a09a,x*.162,.899+.021*i,z*.162,.116,.339,.081);
    leaf.rotation.set(t,a,0,'YXZ');
  }
  for(const [x,h,z] of [[-.172,1.388,.094],[.134,1.634,-.108]]){
    rod(0x346378,[0,.672,0],[x,h,z],.022);
    for(let i=0;i<5;i++){
      const a=i*2*Math.PI/5;
      const petal=oval(i%2?0xef9fd7:0xbb96e9,x+.093*Math.sin(a),h,z+.093*Math.cos(a),.079,.148,.06);
      petal.rotation.set(.983,a,0,'YXZ');
    }
    oval(0xffdc8b,x,h+.082,z,.089,.084,.089);
  }
}
