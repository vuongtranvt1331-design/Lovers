// A wraparound display, cantilevered work surface and capsule chair.
export default function cockpit({box,rounded,ball,disk,rod},x,user) {
  const dark=0x283258, white=0xf1f2ff, blue=0x59f1ef, violet=0x7462bd;
  const accent=user==='ppa'?0xfb91db:0x7cbdfc;
  for(const s of [-1,1]) {
    const leg=x+s*.881;
    rounded(dark,leg,.088,-2.081,.275,.118,.911,.052);
    rounded(white,leg,.37,-2.065,.221,.668,.453,.079).rotation.x=.48;
    box(blue,leg,.368,-1.82,.112,.378,.043).rotation.x=.48;
  }
  rounded(dark,x,.683,-2.081,2.355,.165,1.019,.08);
  rounded(blue,x,.716,-2.081,2.389,.055,1.052,.027);
  rounded(violet,x,.761,-2.081,2.385,.052,1.029,.025);
  box(dark,x,.798,-2.315,1.184,.036,.484);
  rounded(0x514c8a,x,.839,-2.409,.718,.045,.255,.022);
  for(let i=0;i<3;i++) box(blue,x,.858,-2.487+i*.067,.644,.021,.025);
  ball(accent,x+.452,.843,-2.387,.086,.044,.128);

  // Angled side screens wrap around the operator. The centre aligns with
  // the same light, power switch and keyboard animations as the base model.
  disk(dark,x,.846,-1.766,.169,.127);
  rounded(dark,x,1.137,-1.704,.981,.532,.122,.059);
  box(0x5288de,x,1.137,-1.769,.926,.465,.027);
  rounded(white,x,1.137,-1.645,.898,.456,.072,.035);
  disk(violet,x,1.137,-1.609,.077,.02).rotation.x=Math.PI/2;
  for(const s of [-1,1]){
    const mid=x+s*.671;
    rounded(dark,mid,1.137,-1.797,.446,.524,.119,.058).rotation.y=s*.481;
    box(0x65bcff,mid-s*.031,1.137,-1.855,.401,.441,.03).rotation.y=s*.481;
    rounded(accent,mid+s*.028,1.137,-1.741,.378,.44,.041,.02).rotation.y=s*.481;
    rounded(blue,mid+s*.028,1.409,-1.797,.417,.035,.079,.017).rotation.y=s*.481;
  }
  rod(white,[x-1.023,.791,-1.799],[x-1.023,1.528,-1.799],.047);
  rod(white,[x-1.023,1.528,-1.799],[x-.696,1.528,-1.941],.046);
  disk(dark,x-.696,1.544,-1.941,.182,.071);
  disk(blue,x-.696,1.49,-1.941,.154,.048);

  disk(white,x,.086,-2.914,.372,.108);
  disk(violet,x,.254,-2.914,.154,.288);
  rounded(white,x,.381,-2.914,.876,.177,.757,.086);
  rounded(dark,x,.455,-2.914,.781,.09,.675,.042);
  rounded(white,x,.768,-3.253,.89,.773,.217,.107).rotation.x=-.095;
  rounded(dark,x,.815,-3.155,.763,.615,.141,.067).rotation.x=-.095;
  rounded(accent,x,1.059,-3.101,.492,.143,.1,.049);
}
