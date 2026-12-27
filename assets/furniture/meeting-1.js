// A pale oval table with tambour pedestals and four upholstered shell chairs.
export default function ovalTable({disk,rounded,notebook,mug,plant}) {
  const wood=0xad714d, sage=0x438e85, cream=0xfffcec;
  for(const x of [4.692,6.847]) {
    disk(wood,x,.379,2.822,.314,.642);
    disk(0x70483f,x,.087,2.822,.357,.106);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      disk(0xe1a773,x+.313*Math.sin(a),.379,2.822+.313*Math.cos(a),.042,.627);
    }
    for(const s of [-1,1]) {
      const z=s<0 ? 1.739 : 3.928;
      disk(wood,x,.088,z,.32,.079);
      disk(wood,x,.251,z,.087,.333);
      rounded(sage,x,.42,z,.791,.133,.717,.066);
      rounded(sage,x,.7,z+s*.341,.821,.653,.183,.089).rotation.x=s*.116;
      rounded(0x92cabc,x,.74,z+s*.256,.685,.453,.107,.052).rotation.x=s*.116;
      notebook(x,.813,2.822+s*.347,s<0 ? sage : 0xf08c6a);
    }
    mug(x+.429,.79,2.748,0xf6b24d);
  }
  disk(wood,5.782,.66,2.822,1,.122).scale.set(2.117,.122,.798);
  disk(cream,5.782,.74,2.822,1,.094).scale.set(2.219,.094,.852);
  plant(5.782,.787,2.822,.673,sage);
}
