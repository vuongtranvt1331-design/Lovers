// Low teak frame with slanted legs, piped upholstery and lumbar bolsters.
export default function sofa({b,rod,fabric,cyl}) {
  const teak=0xb47044, cream=0xffe3c2, walnut=0x80492c;
  b(walnut,0,.238,0,2.43,.192,.997,.079);
  b(teak,0,.279,0,2.451,.125,1.049,.052);
  fabric(b(teak,0,.708,-.402,2.305,.858,.26,.124,-.12),0);
  for(const s of [-1,1]){
    for(const z of [-.344,.344]){
      rod(walnut,[s*1.1,.042,z],[s*.994,.247,z],.055);
      rod(teak,[s*1.121,.222,z],[s*1.154,.793,z],.043);
    }
    b(teak,s*1.147,.79,.008,.18,.114,1.057,.055);
    fabric(b(teak,s*.522,.472,.087,1.029,.313,.939,.149),2);
    fabric(b(teak,s*.513,.934,-.289,1.016,.756,.339,.161,-.158),1);
    for(const dx of [-.174,.174]) cyl(cream,s*.513+dx,.964,-.121,.03,.027,.03,Math.PI/2);
    cyl(s===1?cream:0xf29b52,s*.957,.758,.129,.15,.604,.15,Math.PI/2);
    cyl(teak,s*.957,.758,.436,.055,.027,.055,Math.PI/2);
  }
}
