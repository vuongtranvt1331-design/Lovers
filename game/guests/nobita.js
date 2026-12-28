import * as T from 'three';

// Shapes are assembled in joint space, one indexed colour mesh per rigid part.
const {PI,abs,pow,cos,sin,sqrt,atan2,acos,hypot,exp,min,max}=Math;
const tau=PI*2, signed=(n,p)=>Math.sign(n)*abs(n)**p;
const V=T.Vector3, sides=[-1,1], clamp=t=>min(1,max(0,t));
const skin=0xffc793, rose=0xf49873, ink=0x251f26, hair=0x201f28;
const navy=0x334988, yellow=0xffdb2e, white=0xfffdf7, blue=0x5bbce5;
const china=new T.MeshPhongMaterial({vertexColors:true,specular:0x17171a,shininess:12});
const satin=new T.MeshPhongMaterial({vertexColors:true,specular:0x28242b,shininess:28});
function joint(p,name,x=0,y=0,z=0){
  const n=new T.Group();n.name='Nobita_'+name;
  n.position.set(x,y,z);p.add(n);return n;
}
function grid(n,m,path){
  const data=[],index=[];
  for(let j=0;j<=m;j++)for(let i=0;i<n;i++){
    data.push(...path(tau*i/n,j/m,j));
    if(j<m){
      const a=j*n+i,b=j*n+(i+1)%n;
      index.push(a,b,a+n,b,b+n,a+n);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(data,3));
  g.setIndex(index);g.computeVertexNormals();return g;
}
function batch(parent,paint,finish=china){
  const P=[],N=[],C=[],I=[];
  function add(g,tint){
    const o=P.length/3, c=new T.Color();
    if(typeof tint!=='function') c.setHex(tint);
    P.push(...g.attributes.position.array);
    N.push(...g.attributes.normal.array);
    for(const i of g.index.array)I.push(i+o);
    for(let i=o*3;i<P.length;i+=3){
      if(typeof tint==='function')tint(c,P[i],P[i+1],P[i+2]);
      C.push(c.r,c.g,c.b);
    }
    g.dispose();
  }
  function ball(col,x,y,z,w,h,d,n=18,rx=0,ry=0,rz=0){
    n = Math.max(6, Math.round(n*.45));
    add(new T.SphereGeometry(1,n,Math.max(4,Math.ceil(n*.67))).scale(w,h,d)
      .rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z),col);
  }
  function shape(col,list,p=1,n=28){
    add(grid(Math.round(n*.45),list.length-1,(a,v,j)=>{
      const [y,w,d,z=0,x=0]=list[j];
      return [x+w*signed(sin(a),p),y,z+d*signed(cos(a),p)];
    }),col);
  }
  function line(col,r,pts,n=15,closed=false){
    const curve=new T.CatmullRomCurve3(pts.map(v=>new V(...v)),closed);
    add(new T.TubeGeometry(curve,max(4,Math.round(n*.44)),r,5,closed),col);
  }
  paint({add,ball,shape,line});
  const geo=new T.BufferGeometry();
  for(const [key,data] of [['position',P],['normal',N],['color',C]])geo.setAttribute(key,new T.Float32BufferAttribute(data,3));
  geo.setIndex(I);
  const mesh=new T.Mesh(geo,finish);mesh.name=parent.name+'_'+parent.children.length;
  mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);
}

const facePower=2.25;
function faceParams(y){
  const r=pow(max(1e-8,1-pow(abs(y/.302),facePower)),1/facePower);
  const w=.281*r*(1-.064*exp(-(((y+.238)/.063)**2)));
  const d=.259*r;
  const z=.007+.047*exp(-(((y+.205)/.123)**2));
  return [w,d,z];
}
function skinZ(x,y){
  const [w,d,z]=faceParams(y);
  return z+d*pow(max(0,1-pow(abs(x/w),facePower)),1/facePower);
}
function makeFace(head){
  const warm=new T.Color(0xff8675);
  // The smile and tongue conform to the curved cheeks and jaw.
  function smileShape(x1,x2,top,bottom,lift){
    return grid(20,3,(a,v)=>{
      const r=.0001+.9999*(1-v), t=.5*(1-r*sin(a));
      const x=x1+(x2-x1)*t;
      const y=(top(t)+bottom(t))*.5+(top(t)-bottom(t))*.5*r*cos(a)/sqrt(max(.00001,4*t*(1-t)));
      return [x,y,skinZ(x,y)+lift];
    });
  }
  batch(head,({add,ball,line})=>{
    add(grid(32,24,(a,v)=>{
      const y=.301999*sin((v-.5)*PI);
      const [w,d,z]=faceParams(y);
      return [signed(sin(a),2/facePower)*w,y,z+signed(cos(a),2/facePower)*d];
    }),(c,x,y,z)=>c.setHex(skin).lerp(warm,.53*exp(-(((abs(x)-.186)/.061)**2+((y+.116)/.043)**2))*clamp(z*5)));
    for(const s of sides){
      ball(skin,s*.280,-.078,.003,.058,.078,.048,24,-.15,0,-.2*s);
      ball(rose,s*.293,-.075,.032,.032,.045,.017,18,0,s*.28,-.2*s);
      ball(skin,s*.282,-.104,.036,.025,.026,.018,14);
      const brow=[[.050,.199],[.096,.216],[.157,.213],[.212,.183]];
      line(ink,.007,brow.map(([x,y])=>[x*s,y,skinZ(x,y)+.004]),22);
      for(const [x,y] of [brow[0],brow[3]])ball(ink,x*s,y,skinZ(x,y)+.004,.007,.007,.007,10);
    }
    ball(0xffb479,0,-.058,.277,.031,.029,.033,23);
    ball(0xffdcaa,-.005,-.05,.307,.011,.006,.004,11);
    const curve=t=>sqrt(max(0,4*t*(1-t)));
    add(smileShape(-.126,.126,t=>-.150+.010*curve(t),t=>-.150-.099*curve(t),.004),0x531f23);
    add(smileShape(-.114,.114,t=>-.155+.007*curve(t),t=>-.155-.085*curve(t),.008),0x912f31);
    add(smileShape(-.084,.084,t=>-.210+.030*curve(t),t=>-.210-.030*curve(t),.011),0xff756e);
    add(smileShape(-.061,.061,t=>-.150+.002*curve(t),t=>-.150-.009*curve(t),.011),0xffead3);
  });
  // Close-cut dark hair with a gently swept fringe sculpted around the forehead.
  batch(head,({add,ball})=>{
    const edge=a=>{
      const c=cos(a),p=clamp((c-.28)/.305),q=clamp((c+.40)/.7);
      return -.192+.212*q*q*(3-2*q)+.207*p*p*(3-2*p)+.012*sin(a*3+.5)*p;
    };
    add(grid(36,12,(a,v,j)=>{
      const lo=edge(a),u=max(0,(v*12-2)/10);
      const y=lo+(.301995-lo)*sin(u*PI*.5);
      const [w,d,z]=faceParams(y);
      const pad=j===0?-.010:j===1?.008:.0135+.003*cos(a*8+u*1.47);
      return [signed(sin(a),.892)*w*(1+pad/.281),y+(j===0?.007:j===1?-.003:pad*u),z-.006+signed(cos(a),.892)*d*(1+pad/.259)];
    }),hair);
    for(const s of sides){
      ball(hair,s*.266,.062,.093,.020,.100,.039,17,.105,.32*s,.11*s);
    }
  });
  function eyeZ(s,x,y){
    const dx=(x-s*.124)/.122,dy=(y-.055)/.134;
    return .255-.028*s*dx+.070*sqrt(max(0,1-dx*dx-dy*dy));
  }
  const chocolate = new T.Color(0x462820);
  const pupils=joint(head,'Eyes');
  batch(head,({add,ball,line})=>{
    for(const s of sides){
      const x=s*.124;
      add(grid(20,12,(a,u)=>{
        const el=(u-.5)*PI,X=sin(a)*cos(el);
        return [x+.122*X,.055+.134*sin(el),.255-.028*s*X+.070*cos(a)*cos(el)];
      }),white);
      const ring=Array.from({length:44},(_,i)=>{
        const a=tau*i/44;
        return [x+.122*cos(a),.055+.134*sin(a),.255-.028*s*cos(a)];
      });
      line(ink,.0088,ring,56,true);
      line(ink,.0068,[[s*.245,.037,.226],[s*.265,.034,.188],[s*.284,.016,.086],[s*.29,.005,.007],[s*.294,-.035,-.03]],20);
      ball(0xc49e64,s*.248,.037,.227,.009,.007,.008,11);
    }
    line(ink,.0072,[[-.019,.014,.283],[0,.018,.286],[.019,.014,.283]],8);
  },satin);
  batch(pupils,({add,ball})=>{
    for(const s of sides){
      const x=s*.086;
      add(grid(12,7,(a,u)=>{
        const k=(u-.5)*PI;
        const X=x+.0275*sin(a)*cos(k),Y=.048+.0455*sin(k);
        return [X,Y,eyeZ(s,X,Y)+.001+.0075*cos(a)*cos(k)];
      }),(c,x,y)=>c.setHex(0x120e14).lerp(chocolate,clamp((.033-y)/.03)));
      ball(0xffffff,x-.006,.064,eyeZ(s,x-.006,.064)+.009,.008,.011,.004,13);
      ball(0xe5ebee,x+.008,.029,eyeZ(s,x+.008,.029)+.008,.004,.004,.002,10);
    }
  },satin);
  return pupils;
}

// A pair of thick folded lapels, following the shirt around to the back.
function makeShirt(chest){
  batch(chest,({shape,add})=>{
    shape(skin,[[.45,.086,.072],[.51,.084,.075],[.569,.077,.062]]);
    shape(yellow,[
      [.087,.016,.018],[.09,.161,.120],[.092,.183,.130],[.099,.193,.133],
      [.112,.193,.134],[.144,.186,.129],[.203,.173,.126],[.253,.170,.121],
      [.347,.175,.118],[.417,.169,.114],[.457,.148,.105],[.49,.089,.082],[.496,.019,.009]
    ],.89,36);
    shape(0xffce1b,[[.091,.184,.133],[.094,.194,.135],[.103,.194,.135],[.111,.193,.135]],.89);
    shape(white,[[.465,.123,.103],[.491,.106,.096],[.511,.097,.091],[.52,.078,.071]]);
    for(const s of sides){
      const fold=grid(10,6,(a,v)=>{
        const y=.509-.168*v;
        const radius=max(.001,1-v**2.03);
        const x=s*(.057+.051*v+.057*radius*signed(sin(a),.55));
        const z=.099+.017*sin(v*PI)+.017*v+.014*radius*signed(cos(a),.58)-.033*(abs(x)/.13)**3;
        return [x,y,z];
      });
      if(s===1)fold.index.array.reverse();
      fold.computeVertexNormals();add(fold,white);
    }
  });
}
function arms(chest,s){
  const n=s<0?'R':'L';
  const shoulder=joint(chest,n+'Shoulder',s*.161,.416,-.003);
  const elbow=joint(shoulder,n+'Elbow',0,-.295);
  const wrist=joint(elbow,n+'Wrist',0,-.251);
  batch(shoulder,({shape})=>{
    shape(skin,[[-.353,.004,.003],[-.339,.039,.039],[-.309,.057,.056],[-.285,.061,.058],[-.16,.065,.061],[-.036,.065,.067]],1,20);
    shape(yellow,[
      [-.207,.064,.061],[-.208,.083,.086],[-.205,.086,.089],[-.178,.086,.09],
      [-.063,.086,.091],[-.021,.081,.088],[.022,.068,.071],[.044,.045,.051],[.054,.007,.012]
    ],1,24);
    shape(0xffce21,[[-.208,.084,.087],[-.204,.087,.09],[-.196,.087,.09],[-.194,.085,.089]],1,24);
  });
  batch(elbow,({shape})=>{
    shape(skin,[
      [-.28,.038,.038],[-.249,.053,.05],[-.204,.055,.053],[-.097,.064,.063],
      [-.042,.061,.06],[-.006,.059,.058],[.027,.051,.05],[.052,.026,.027],[.056,.003,.004]
    ],1,24);
  });
  batch(wrist,({ball,line,shape})=>{
    shape(skin,[
      [-.157,.003,.014],[-.131,.032,.066],[-.093,.048,.082],[-.058,.049,.073],
      [-.027,.049,.055],[.005,.05,.051],[.025,.042,.042]
    ],.9,18);
    for(let i=0;i<4;i++){
      const length=[.068,.084,.094,.083][i];
      const z=(i-1.5)*.039;
      const list=[[0,-.094,z*.9],[-s*.003,-.133,z],[-s*.011,-.132-.55*length,z*1.139],[-s*.026,-.132-length,z*1.21]];
      line(skin,.021,list,10);
      ball(skin,...list[3],.021,.021,.021,10);
    }
    const thumb=[[-s*.003,-.056,.028],[-s*.024,-.086,.067],[-s*.038,-.106,.106],[-s*.039,-.139,.133]];
    line(skin,.025,thumb,11);
    ball(skin,...thumb[3],.025,.025,.025,12);
  });
  return {shoulder,elbow,wrist};
}
function legs(hips,s){
  const n=s<0?'R':'L';
  const thigh=joint(hips,n+'Thigh',s*.095);
  const shin=joint(thigh,n+'Shin',0,-A);
  const ankle=joint(shin,n+'Shoe',0,-B);
  batch(thigh,({shape})=>{
    shape(skin,[
      [-.471,.003,.003],[-.461,.032,.034],[-.438,.052,.055],[-.402,.066,.069],
      [-.324,.064,.063],[-.159,.073,.074],[-.056,.078,.083],[.033,.057,.047]
    ],1,24);
    shape(navy,[
      [-.172,.061,.079],[-.172,.089,.112],[-.164,.094,.118],[-.045,.099,.122],
      [.026,.097,.122],[.069,.086,.102],[.076,.002,.002]
    ],.84,24);
    shape(0x2d417a,[[-.172,.087,.112],[-.171,.093,.119],[-.156,.095,.12],[-.151,.093,.118]],.84,24);
  });
  batch(shin,({shape})=>{
    shape(skin,[
      [-.241,.054,.052],[-.149,.065,.062],[-.067,.067,.067],[-.009,.066,.065],
      [.033,.054,.057],[.057,.02,.021],[.061,.003,.004]
    ],1,24);
    shape(white,[
      [-.421,.053,.051],[-.363,.063,.063],[-.302,.062,.061],[-.197,.069,.069],[-.074,.069,.068],[-.061,.059,.057]
    ],1,24);
    shape(0xf8f8ec,[[-.107,.059,.058],[-.105,.073,.073],[-.07,.074,.074],[-.067,.071,.071],[-.065,.052,.052]],1,24);
  });
  batch(ankle,({shape,ball,line})=>{
    shape(white,[
      [-.149,.002,.003,.061],[-.149,.089,.158,.061],[-.145,.103,.179,.065],
      [-.137,.109,.188,.066],[-.125,.111,.193,.067],[-.115,.108,.187,.067]
    ],.856,32);
    shape(blue,[
      [-.12,.094,.181,.067],[-.116,.111,.194,.067],[-.102,.112,.195,.066],
      [-.08,.111,.19,.062],[-.048,.104,.178,.055],[-.021,.096,.157,.042],
      [.000,.088,.13,.026],[.016,.081,.101,.004],[.023,.074,.072],[.02,.059,.058]
    ],.856,32);
    ball(white,0,.017,.07,.069,.057,.085,22,.49);
    line(0x3c97cb,.005,Array.from({length:26},(_,i)=>[.078*sin(i*tau/26),.018,.091*cos(i*tau/26)]),32,true);
  });
  return {thigh,shin,ankle};
}
const A=.408,B=.415, stride=.78*1.2;
function limbs(hips,chest,s){
  const {shoulder,elbow,wrist}=arms(chest,s);
  const {thigh,shin,ankle}=legs(hips,s);
  const ease=v=>clamp(v)**2*(3-2*clamp(v));
  return (phase,h,m)=>{
    const u=(phase+(s<0?.5:0))%1,k=tau*u;
    const air=max(0,(u-.57)/.43);
    const roll=m*(.298*ease((u-.44)/.153)*(1-ease((u-.62)/.165))-.146*(1-ease(u/.095)+ease((u-.845)/.155)));
    const pivot=roll<0?-.098:.22;
    const z=m*stride*(.25-u+ease(air))+.149*sin(roll)+pivot*(1-cos(roll));
    const y=.149*cos(roll)+pivot*sin(roll)+m*.118*sin(PI*air)**2;
    const d=min(A+B-.000001,hypot(h-y,z));
    const theta=-atan2(z,h-y)-acos((A*A+d*d-B*B)/(2*A*d));
    const phi=acos((d*d-A*A-B*B)/(2*A*B));
    thigh.rotation.set(theta,0,s*.017,'ZXY');
    shin.rotation.x=phi;
    ankle.rotation.set(roll-theta-phi,s*(.028+.029*(1-m)),0);
    const swing=m*cos(k-.05);
    shoulder.rotation.set(.055+.448*swing,s*.027,s*(.239-.025*swing),'ZXY');
    elbow.rotation.set(-.105-.168*m+.091*swing,0,-s*.11);
    wrist.rotation.set(-.013-.095*swing,s*(.49-.11*m),s*.017);
  };
}
export function createNobita(addHat){
  const root=new T.Group();root.name='Nobita';
  const hips=joint(root,'Hips'),chest=joint(hips,'Chest'),head=joint(chest,'Head',0,.823,.002);
  batch(hips,({shape})=>{
    shape(navy,[
      [-.082,.012,.016],[-.059,.112,.067],[-.034,.165,.104],[.018,.188,.115],[.107,.179,.123],[.119,.167,.113]
    ],.876);
  });
  makeShirt(chest);
  const pupils=makeFace(head);
  const left=limbs(hips,chest,-1),right=limbs(hips,chest,1);
  addHat(head,'nobita');
  function pose(t,motion=1){
    const m=+motion;
    const phase=t/1.2-Math.floor(t/1.2),a=tau*phase;
    const h=.967-m*(.027+.019*cos(2*a-.49));
    hips.position.set(.016*m*sin(a-.49),h+.00155,0);
    chest.rotation.set(.027*m,-.081*m*cos(a),-.027*m*sin(a));
    head.rotation.set(-.106-.079*m+.018*m*cos(a*2),.112*m*cos(a)+.114*m*sin(a+.65),.026*m*cos(a-.31));
    pupils.rotation.y=.0075*m*sin(a+.89);
    left(phase,h,m);right(phase,h,m);
  }
  pose(0,0);
  return {root,head,pose};
}
