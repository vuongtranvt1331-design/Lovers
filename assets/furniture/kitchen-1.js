// Oak fronts, warm brass pulls and a continuous ivory worktop.
export default function kitchen({id,b,cyl,tap}) {
  const timber=0xbc8050, oak=0xe2ae70, ivory=0xfff3d9, charcoal=0x4e554f;
  const bank=(w,h,d,n,wall=false)=>{
    const step=w/n;
    b(charcoal,0,.075,0,w-.15,.15,d-.1,.034);
    b(timber,0,h*.539,0,w,h*.922,d,.044);
    for(let i=0;i<n;i++){
      const x=(i-(n-1)/2)*step;
      b(wall?ivory:oak,x,h*.545,d*.5,step-.024,h-.137,.086,.03);
      b(wall?timber:charcoal,x,wall?.181:h-.174,d*.5+.06,.272,.036,.054,.017);
    }
  };
  if(id==='wallCabinets'){
    bank(2.573,.819,.416,3,true);
    b(oak,0,.05,.019,2.605,.067,.492,.022);
  }else if(id==='island'){
    bank(3.1,.726,.837,4);
    b(ivory,0,.741,0,3.253,.102,.973,.049);
    for(const s of [-1,1]){
      b(0x845336,1.545*s,.418,0,.039,.524,.823,.019);
      for(let i=-2;i<=2;i++) b(oak,s*1.565,.416,.151*i,.036,.503,.09,.016);
    }
  }else if(id==='kitchenSink'){
    bank(1.834,.965,.72,2);
    b(ivory,0,1.006,0,1.894,.11,.828,.041);
    b(charcoal,-.29,1.071,.047,.965,.036,.539,.016);
    b(0x95a8ae,-.29,1.092,.047,.874,.016,.453,.008);
    cyl(charcoal,-.26,1.102,.041,.044,.015);
    for(let i=0;i<5;i++) b(0xe7d4bc,.341+.095*i,1.065,.051,.029,.019,.474,.008);
    tap(-.307,1.062,-.312,0xc49b65,1.23);
  }else if(id==='counter'){
    bank(1.73,1.026,.753,2);
    b(ivory,0,1.057,0,1.812,.122,.891,.051);
    b(timber,.127,1.143,.019,.839,.045,.421,.018,0,.097);
  }
}
