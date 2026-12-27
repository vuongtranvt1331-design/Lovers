// Pebble shell, floating foot rail, segmented back and capacitive arm pads.
export default function sofa({b,oval,fabric}) {
  const shell=0xe1eafa, slate=0x48567c, halo=0x6ff5ed;
  b(slate,0,.121,0,2.09,.242,.825,.119);
  b(halo,0,.176,0,2.238,.072,.919,.036);
  b(shell,0,.333,0,2.455,.284,1.086,.132);
  b(shell,0,.814,-.358,2.462,.997,.336,.166,-.103);
  fabric(b(slate,0,.499,.108,2.061,.256,.895,.127),2);
  for(const s of [-1,1]){
    fabric(b(slate,s*.502,.955,-.254,.986,.797,.353,.173,-.131),1);
    fabric(b(slate,s*1.116,.586,.004,.314,.696,1.071,.155),0);
    b(shell,s*1.189,.551,.002,.215,.602,1.062,.105);
    b(slate,s*1.126,.929,.224,.164,.029,.305,.013);
    for(const z of [.147,.237]) oval(halo,s*1.126,.949,z,.035,.013,.035);
    b(halo,s*1.112,.543,.538,.113,.032,.021,.01);
    b(0xcedefa,s*.488,1.261,-.377,.698,.198,.284,.095,-.176);
  }
}
