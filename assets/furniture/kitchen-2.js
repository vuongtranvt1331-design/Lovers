// Rounded monocoque units with an inset control strip and ceramic countertop.
export default function kitchen({id,b,cyl,tap}) {
  const pearl=0xe3eafe, alloy=0x7286b9, navy=0x374669, glass=0x496489, cyan=0x69ffeb;
  const unit=(w,h,d)=>{
    b(navy,0,.083,0,w-.243,.166,d-.146,.071);
    b(cyan,0,.137,0,w-.12,.058,d-.067,.029);
    b(alloy,0,h*.55,0,w,h-.112,d,.128);
    for(const s of [-1,1]){
      b(pearl,s*w*.239,h*.555,d*.4,w*.467,h-.191,.234,.098);
      b(navy,s*w*.244,h*.673,d*.4+.117,w*.269,.042,.026,.011);
    }
    b(pearl,0,h-.014,0,w+.035,.111,d+.089,.055);
  };
  if(id==='wallCabinets'){
    b(pearl,0,.431,0,2.558,.824,.438,.159);
    for(const s of [-1,1]){
      b(glass,.608*s,.454,.177,1.195,.617,.157,.074);
      b(cyan,.608*s,.225,.258,.555,.035,.019,.009);
    }
    b(cyan,0,.042,.014,2.238,.037,.305,.017);
  }else if(id==='island'){
    unit(3.2,.750,.87);
    b(navy,0,.422,.489,.537,.346,.069,.034);
    for(let i=-1;i<=1;i++) cyl(i===0?cyan:0x9ab7ef,i*.149,.423,.534,.047,.03,.047,Math.PI/2);
  }else if(id==='kitchenSink'){
    unit(1.852,1.018,.737);
    b(navy,-.29,1.07,.05,.957,.057,.531,.028);
    b(0x85c8df,-.29,1.102,.05,.827,.017,.45,.008);
    cyl(glass,-.26,1.117,.045,.059,.014);
    tap(-.307,1.063,-.316,navy,1.23);
    b(glass,.517,1.067,0,.415,.043,.569,.021);
    for(let i=-1;i<=1;i++) b(cyan,.517,1.094,.121*i,.247,.012,.023);
  }else if(id==='counter'){
    unit(1.757,1.077,.801);
    b(navy,0,1.118,0,1.266,.031,.598,.015);
    b(glass,0,1.138,0,1.199,.014,.52,.007);
    b(cyan,-.339,1.15,.156,.307,.011,.029);
  }
}
