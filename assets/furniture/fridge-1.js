// French doors, maple grips, ice-water recess and full-width freezer drawer.
export default function fridge({b,cyl,oval}) {
  const dark=0x37475a, mist=0xe1e4db, white=0xfff9ec, wood=0xb87948;
  b(dark,0,.092,0,.912,.184,.778,.055);
  b(0x9ba9ad,0,1.04,-.086,1.038,1.916,.782,.079);
  b(dark,0,1.042,.309,1.01,1.816,.049,.022);
  for(const s of [-1,1]){
    b(s<0?mist:white,s*.262,1.352,.381,.505,1.262,.18,.058);
    b(wood,s*.058,1.338,.492,.043,.748,.068,.021);
  }
  b(mist,0,.406,.382,1.029,.568,.182,.062);
  b(wood,0,.602,.5,.72,.052,.069,.023);
  b(dark,-.294,1.316,.476,.302,.437,.044,.022);
  b(0x6a8694,-.294,1.275,.499,.24,.246,.016);
  b(dark,-.294,1.159,.511,.258,.041,.064,.015);
  for(const x of [-.354,-.288,-.222]) oval(0x96e5dd,x,1.457,.502,.019,.019,.009);
  cyl(0xd4ae68,.376,1.831,.472,.063,.018,.063,Math.PI/2);
}
