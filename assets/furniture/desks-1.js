// Adjustable desks with an all-in-one display and a soft swivel chair each.
export default function adjustable({rounded,box,disk,rod,ball,mug,plant},x,user) {
  const white=0xfffcf2, navy=0x305263, mist=0x99cdd3;
  const accent=user==='ppa'?0xec9176:0x4f9db9;
  for(const side of [-1,1]) {
    const leg=x+side*.947;
    rounded(navy,leg,.071,-2.081,.258,.093,.851,.039);
    box(mist,leg,.305,-2.081,.161,.465,.213);
    box(white,leg,.562,-2.081,.197,.268,.264);
  }
  rounded(mist,x,.662,-2.081,2.25,.095,.929,.046);
  rounded(white,x,.731,-2.081,2.412,.112,1.077,.055);
  rounded(0x60ae9e,x,.797,-2.284,1.156,.026,.593,.013);

  // The glow, power indicator and animated typing keys are supplied by the room.
  rounded(navy,x,.819,-1.873,.432,.047,.235,.021);
  rod(navy,[x,.819,-1.874],[x,.961,-1.689],.061);
  rounded(white,x,1.137,-1.694,1.065,.53,.148,.07);
  box(0x669ebc,x,1.144,-1.774,.978,.417,.02);
  rounded(accent,x,1.124,-1.627,.849,.371,.042,.021);
  disk(white,x,1.137,-1.603,.066,.019).rotation.x=Math.PI/2;
  rounded(white,x,.833,-2.409,.687,.051,.249,.024);
  for(let i=0;i<3;i++) box(navy,x,.858,-2.487+i*.067,.619,.019,.031);
  ball(white,x+.434,.837,-2.388,.09,.047,.116);
  mug(x+.848,.787,-2.369,accent);
  plant(x+.899,.787,-1.826,.526,navy);
  disk(mist,x-.967,.815,-1.815,.158,.056);
  rod(navy,[x-.967,.837,-1.815],[x-.967,1.514,-1.815],.038);
  rounded(mist,x-.763,1.512,-1.89,.529,.109,.186,.054).rotation.y=.32;
  rounded(0xffda7e,x-.739,1.457,-1.896,.447,.04,.156,.018).rotation.y=.32;
  rounded(accent,x-.829,.838,-2.312,.436,.098,.353,.044).rotation.y=.16;
  box(white,x-.826,.887,-2.312,.246,.018,.067).rotation.y=.16;

  disk(navy,x,.081,-2.914,.299,.094);
  disk(mist,x,.25,-2.914,.083,.316);
  rounded(accent,x,.415,-2.914,.831,.155,.718,.075);
  rounded(accent,x,.781,-3.233,.822,.731,.184,.091).rotation.x=-.11;
  rounded(white,x,.896,-3.142,.664,.344,.085,.042).rotation.x=-.11;
}
