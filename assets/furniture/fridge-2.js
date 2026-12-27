// Insulated capsule with an illuminated cooling core and side vents.
export default function fridge({b,cyl,ring}) {
  const alloy=0x45557c, pearl=0xe1ebff, ice=0x7affed, dark=0x253453;
  b(dark,0,.099,0,.884,.198,.7,.084);
  b(ice,0,.143,0,.925,.045,.752,.022);
  b(alloy,0,1.086,-.051,1.049,1.923,.859,.199);
  b(pearl,0,1.334,.103,1.026,1.398,.772,.185);
  b(0xa8b7ef,0,.393,.088,1.014,.43,.746,.142);
  b(dark,0,1.362,.483,.208,1.173,.053,.026);
  for(const y of [.91,1.8]) b(ice,0,y,.514,.033,.219,.015);
  for(const [z,r,c] of [[.522,.251,dark],[.54,.202,alloy],[.559,.087,ice]])
    cyl(c,0,1.352,z,r,.029,r,Math.PI/2,0,24);
  ring(ice,0,1.352,.564,.181,.017);
  b(ice,0,.454,.464,.542,.034,.018);
  for(const s of [-1,1]) for(let i=0;i<3;i++)
    b(0x6377ac,s*.516,1.291,-.169+.094*i,.039,.744,.054,.018);
}
