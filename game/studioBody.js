import * as T from 'three';

// The Studio pattern, retessellated for the mobile rig. Pieces are baked
// independently in joint space and mirrored at the bone, never per frame.
const {sin,cos,PI,abs,pow} = Math;
const tau=2*PI, vec=(...a)=>new T.Vector3(...a);
const lerp=(a,b,t)=>a+(b-a)*t;
const rounded=(x,p=.86)=>Math.sign(x)*pow(abs(x),p);
const curve=points=>new T.CatmullRomCurve3(points.map(p=>vec(...p)));
const along=(list,t)=>{
  const f=Math.min(t,.999999)*(list.length-1),i=Math.floor(f),u=f-i;
  const a=list[Math.max(0,i-1)],b=list[i],c=list[i+1],d=list[Math.min(i+2,list.length-1)];
  return b.map((v,k)=>v+.5*u*(c[k]-a[k]+u*(2*a[k]-5*v+4*c[k]-d[k]+u*(3*(v-c[k])+d[k]-a[k]))));
};


function builder() {
  const verts=[], norms=[], colors=[], ind=[], tint=new T.Color();
  function add(mat,geom){
    const off=verts.length/3;
    tint.setHex(mat);
    const v=geom.attributes.position.array,n=geom.attributes.normal.array;
    for(let i=0;i<v.length;i+=3) {
      verts.push(v[i],v[i+1],v[i+2]);
      norms.push(n[i],n[i+1],n[i+2]);
      colors.push(tint.r,tint.g,tint.b);
    }
    for(const i of geom.index.array) ind.push(i+off);
    geom.dispose();
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(norms,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(ind);
    verts.length=norms.length=colors.length=ind.length=0;
    return g;
  }
  function surface(mat,na,nb,fn,wrap=false,flip=false){
    const v=[],idx=[],w=wrap?na:na+1;
    for(let j=0;j<=nb;j++){
      for(let i=0;i<w;i++){
        const p=fn(i/na,j/nb);
        v.push(...p);
        if(!j||i>=na)continue;
        const a=(j-1)*w+i,b=(j-1)*w+(i+1)%w;
        if(flip)idx.push(a,a+w,b,b,a+w,b+w);
        else idx.push(a,b,a+w,b,b+w,a+w);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(mat,g);
  }
  function oval(mat,p,w,h,d,rz=0,rx=0,ry=0,n=7){
    const shape=new T.SphereGeometry(1,n,Math.max(4,Math.ceil(n*.58)));
    shape.scale(w,h,d).rotateZ(rz).rotateX(rx).rotateY(ry).translate(...p);
    add(mat,shape);
  }
  function thread(mat,path,r=.006,n=6,m=4){
    add(mat,new T.TubeGeometry(curve(path),n,r,m));
  }
  function edge(mat,n,fn,r=.006,m=4){
    thread(mat,Array.from({length:n+1},(_,i)=>fn(i/n)),r,n,m);
  }

  function revolved(mat,profile,n=12,steps=profile.length-1){
    surface(mat,n,steps,(u,v)=>{
      const [r,y,x=0,z=0,ratio=1]=along(profile,v);
      return [x+r*sin(u*tau),y,z+r*ratio*cos(u*tau)];
    },true);
  }
  return {finish,surface,oval,thread,edge,revolved};
}

function palette(ppa) {
  return {
    skin:ppa?0xffc398:0xf6af7e,
    shirt:ppa?0xffebd3:0x343337,
    stripe:0x202c3e,
    jacket:ppa?0x436887:0x8b8784,
    trim:ppa?0x6484a2:0xaba5a0,
    crease:ppa?0x284558:0x625e60,
    jeans:ppa?0x3b343c:0x465675,
    piping:ppa?0x73606a:0x758298,
    cuff:ppa?0x66575a:0x8c8b93,
    sock:0xfff6eb,
    shoe:ppa?0xf9ebd7:0xf58e90,
    sole:ppa?0xe7caa3:0xd96771,
    welt:ppa?0xd0ac86:0xffb7ad,
    lace:0xfff4db,
    button:ppa?0xc78c44:0x6e5d51,
    dark:0x524238,
    cup:ppa?0xffdfae:0x94a875,
    rim:ppa?0xffedc8:0xcad7ac,
    tea:0x814523,
    sprout:0x456f3a
  };
}

function torso(b,m,ppa) {
  const {surface,oval,thread,edge,revolved}=b;
  const chest=ppa?1:1.065;
  // Neck overlaps the underside of the head to accommodate a slight tilt.
  revolved(m.skin,[[.18,.98],[.235,1.09],[.239,1.35],[.245,1.58],[.003,1.60]],12,8);
  const shirt=(angle,v,offset=0)=>{
    const [y,x,z]=along([[-.04,.567,.437],[.32,.579,.419],[.74,.541,.401],
      [1.12,.479,.354],[1.265,.344,.289],[1.29,.166,.158]],v);
    return [(x+offset)*sin(angle)*chest,y,(z+offset)*cos(angle)];
  };
  surface(m.shirt,20,14,(u,v)=>shirt(tau*u,v),true);
  surface(m.shirt,20,1,(u,v)=>shirt(tau*u,0,-.148*v),true,true);
  edge(m.shirt,18,u=>shirt(tau*u,.026,.002),.017);
  if(ppa){
    for(const c of [.147,.26,.374,.488,.603,.707])
      surface(m.stripe,8,1,(a,v)=>shirt((a-.5)*1.88,c+v*.037,.012));
    edge(m.trim,17,u=>shirt(tau*u,.859,.005),.018);
  } else {
    // Fold-down inner polo lapels visible between the outer jacket panels.
    thread(m.crease,[[0,.87,.39],[0,.99,.377],[0,1.12,.365]],.018);
    for(const y of [.925,1.037])oval(m.button,[0,y,.39],.021,.023,.013);
    for(const s of [-1,1]){
      const collar=(u,v)=>{
        const [x,y,z]=along([[.014,1.135,.391],[.155,1.033,.397],[.252,1.119,.348]],u);
        return [s*lerp(x,.055+.211*u,v),lerp(y,1.289,v)+.018*sin(v*PI),lerp(z,.289,v)+.021*sin(v*PI)];
      };
      surface(m.shirt,6,4,collar,false,s<0);
      edge(m.dark,5,u=>collar(u,0),.012);
    }
  }
  const jacket=(u,v,off=0)=>{
    const [y,w,d,gap]=along([
      [-.088,.674,.492,.65],[-.061,.692,.508,.636],[.053,.673,.51,.578],
      [.246,.658,.514,.478],[.496,.668,.509,.403],[.83,.664,.489,.367],
      [1.08,.64,.45,.365],[1.236,.589,.398,.484],[1.31,.399,.33,.78],[1.32,.235,.251,.873]
    ],v);
    const a=gap+u*(tau-gap*2), fold=(.013*sin(8*a+v*7)+.007*sin(13*a-4*v))*sin(PI*v);
    const gather=.021*cos(a*6+v*1.75)*pow(1-v,2);
    return [chest*(w+off+fold+gather)*sin(a),y+.06*pow(1-v,3)*cos(a)-(ppa ? .02 : 0), (d+off+fold+gather)*cos(a)-.016];
  };
  surface(m.jacket,28,18,jacket);
  surface(m.crease,28,2,(u,v)=>{
    const [x,y,z]=jacket(u,0,-.068*v);
    return [x,y-.014*sin(v*PI),z];
  });
  edge(m.crease,24,u=>jacket(u,.035,.001),.023);
  edge(m.trim,25,u=>jacket(u,.089,.005),.018);
  edge(m.crease,14,u=>jacket(.5,u,.003),.013);
  edge(m.trim,19,u=>jacket(.31+.38*u,.66,.002),.020);
  for(const s of [-1,1]){
    const mirrored=u=>s===1?u:1-u;
    const panel=(u,v,off=0)=>jacket(mirrored(u),v,off);
    // Turned placket with contrast stitch, antique brass snaps and flap.
    surface(m.trim,2,13,(u,v)=>panel(.019*u,v*.86,.009),false,s<0);
    edge(m.crease,14,v=>panel(0,v*.86),.018);
    surface(m.crease,1,12,(u,v)=>{
      const [x,y,z]=panel(0,v*.86);
      return [x-.02*s*u,y,z-.111*u];
    },false,s<0);
    if(s===-1){
      for (const v of [.164,.305,.434,.563,.693]){
        const [x,y,z]=panel(.011,v,.014);
        oval(m.button,[x-.003,y,z+.009],.034,.034,.019,0,0,-.24);
      }
    }
    const pocket=(u,v,off=0)=>panel(.036+.077*u,.452+.131*v+.022*abs(2*u-1)*(1-v),off);
    surface(m.jacket,4,3,(u,v)=>pocket(u,v,.016),false,s<0);
    edge(m.trim,8,u=>pocket(u,.977,.022),.022);
    for(const u of [.02,.98]) edge(m.crease,4,v=>pocket(u,v,.018),.008);
    edge(m.crease,5,u=>pocket(u,0,.02),.009);
    oval(m.button,pocket(.5,.644,.035),.027,.028,.017,0,0,.52*s);
    const lapel=(u,v)=>{
      const [x,y,z]=along([[.204,1.29,.23],[.338,1.307,.196],[.458,1.243,.164]],u);
      const [tx,ty,tz]=along([[.208,1.057,.443],[.375,1.114,.405],[.506,1.014,.312]],u);
      return [s*lerp(x,tx,v)*chest,lerp(y,ty,v)+.035*sin(PI*v),lerp(z,tz,v)+.053*sin(PI*v)];
    };
    surface(m.jacket,7,4,lapel,false,s===1);
    edge(m.trim,8,u=>lapel(u,1),.015);
    edge(m.trim,5,v=>lapel(0,v),.015);
  }
}


function mug(b,m,ppa) {
  const {revolved,thread,surface,edge}=b;
  const z=.972;
  const R=ppa ? .262 : .282;
  const h=ppa ? .866 : .905;
  const base=ppa ? .385 : .351;
  revolved(m.cup,[
    [.0001,base],[.151,base],[.211,base+.017],[R-.013,base+.068],[R,.672],
    [R,h-.027],[R-.006,h],[R-.027,h],[R-.033,h-.029],[R-.04,h-.128],[.0001,h-.131]
  ].map(([r,y])=>[r,y,0,z]),20,10);
  edge(m.rim,21,t=>[(R-.015)*sin(t*tau),h+.001,z+(R-.015)*cos(t*tau)],.013);
  revolved(m.tea,[[R-.032,h-.052,0,z],[R-.047,h-.054,0,z],[.001,h-.055,0,z]],16,2);
  thread(m.cup,[[.206,h-.07,z],[.363,h-.092,z],[.399,.64,z],[.355,.51,z],[.209,.507,z]],.036,10,6);
  if(!ppa)return;
  const glaze=(x,y,d=.012)=>[x,y,z+Math.sqrt(R*R-x*x)+d];
  edge(m.sprout,5,t=>glaze(.009*sin(PI*t),.466+.202*t),.010);
  for(const side of [-1,0,1]){
    const leaf=(u,v)=>{
      const width=.0005+.036*sin(v*PI), s=(u*2-1)*width;
      const x=side*(.011+.098*v)+s*(side ? .68 : 1);
      const y=side ? .537+.088*v-s*side*.8 : .628+.123*v;
      return glaze(x,y,.012+.009*sin(u*PI)*sin(v*PI));
    };
    surface(m.sprout,3,6,leaf);
  }
}

function footwear(b,m,ppa) {
  const {surface,edge,thread,oval}=b;
  const p=(x,y,z)=>[x,y,z];
  // The cuff belongs to the shin, while the sock tilts with the shoe.
  // Taper the hidden end so it stays inside the jeans as the feet swing.
  b.revolved(m.sock,[[.209,.216],[.212,.378],[.21,.575],[.168,.713],[.125,.772]]);
  const rim=(a,w,h)=>p(.349*w*rounded(sin(a),.86)*(1+.061*cos(a)),h,.167+.532*w*rounded(cos(a),.77));
  const base=(u,v)=>{
    const [w,h]=along([[.0001,0],[.671,0],[.914,0],[.98,.012],[1,.041],[1,.101],[.977,.133],[.919,.142],[.55,.142],[.0001,.142]],v);
    return rim(u*tau,w,Math.max(0,h));
  };
  surface(m.sole,16,9,base,true);
  edge(m.welt,25,t=>rim(t*tau,1,.078),.012);
  // Last measured from heel to toe. Flat bottom, rounded instep and toe box.
  const last=ppa?
    [[-.333,.001,.108],[-.286,.19,.329],[-.207,.262,.447],[-.049,.308,.537],[.142,.328,.539],[.329,.346,.464],[.507,.319,.371],[.615,.215,.277],[.683,.001,.109]]:
    [[-.263,.001,.108],[-.222,.169,.263],[-.136,.221,.362],[.033,.249,.477],[.197,.264,.466],[.391,.271,.396],[.51,.242,.345],[.614,.16,.294],[.653,.001,.185]];
  const upper=(u,v,extra=0)=>{
    const [d,width,height]=along(last,v);
    const a=u*tau;
    // Pinch the very last heel and toe ribs into smooth poles instead of
    // terminating them in a vertical slit. Sink lower arch into the footbed.
    const center=.096+(height-.096)*.41, amplitude=Math.max(0,height-center)*Math.min(width/.06,1);
    return p((width+extra)*rounded(sin(a),.89),center+(amplitude+extra)*rounded(cos(a),.83),d);
  };
  surface(ppa?m.shoe:m.sock,14,16,upper,true,true);
  if(!ppa){
    const strap=(u,v)=>{
      const a=(u-.5)*PI;
      const [depth,off]=along([[.198,.008],[.194,.032],[.208,.052],[.283,.049],[.414,.054],[.464,.049],[.477,.023],[.471,.006]],v);
      return p((.281+off)*sin(a),.121+(.357+off-(depth-.198)*.272)*pow(Math.max(0,cos(a)),.79),depth);
    };
    surface(m.shoe,12,8,strap,false,true);
    surface(m.shoe,12,1,(u,v)=>strap(u,0).map((val,i)=>lerp(val,strap(u,1)[i],v)));
    for(const d of [.355,.695])edge(m.welt,15,t=>strap(t,d),.006);
  }else{
    edge(m.welt,17,t=>upper(-.21+.42*t,.709,.008),.010);
    for(const a of [-.115,.115]){
      edge(m.welt,7,t=>upper(a,.21+.425*t,.008),.010);
    }
    for(let i=0;i<3;i++){
      const j=.414+.097*i;
      const v0=upper(-.083,j,.012),v1=upper(.083,j,.012);
      thread(m.lace,[v0,upper(-.042,j-.006,.016),upper(.005,j-.016,.025),upper(.047,j-.009,.017),v1],.025,7,4);
    }
    const tie=upper(0,.488,.038);
    oval(m.lace,tie,.048,.032,.043);
    for(const side of [-1,1]){
      const knot=(a,b,c)=>[tie[0]+a*side,tie[1]+b,tie[2]+c];
      thread(m.lace,[tie,knot(.123,.055,-.066),knot(.191,.017,-.041),knot(.138,.003,.014),tie],.02,8,4);
      thread(m.lace,[tie,knot(.057,.012,.057),knot(.113,-.015,.11)],.018,5,4);
    }
  }
}

// The arm rig stretches the Y axis from shoulder to elbow, then elbow to
// palm. Rounded joint overlaps keep the two sleeves touching through flexion.
function sleeves(b,m) {
  b.revolved(m.jacket,[
    [.002,-1.26],[.05,-1.21],[.079,-1.12],[.091,-.92],[.094,-.65],
    [.101,-.37],[.103,-.115],[.099,.074],[.08,.212],[.046,.3],[.002,.33]
  ]);
  b.thread(m.crease,[[.078,-1.08,.032],[.086,-.75,.038],[.094,-.29,.039],[.091,.055,.039]],.003,6);
  const upper=b.finish();
  b.revolved(m.jacket,[
    [.002,-.928],[.065,-.853],[.088,-.74],[.094,-.54],[.096,-.4],
    [.092,-.34],[.098,-.212],[.096,.003],[.081,.165],[.05,.31],[.002,.36]
  ]);
  b.revolved(m.trim,[
    [.061,-.834],[.09,-.851],[.097,-.82],[.102,-.65],[.101,-.622],[.092,-.608]
  ]);
  b.edge(m.crease,13,t=>[.099*sin(t*tau),-.634,.099*cos(t*tau)],.004);
  b.oval(m.button,[.08,-.74,.055],.018,.059,.012,0,0,.91);
  return {upper,lower:b.finish()};
}

function trousers(b,m){
  b.revolved(m.jeans,[
    [.002,-.267],[.055,-.258],[.09,-.218],[.102,-.157],[.106,-.062],
    [.107,-.003],[.09,.04],[.055,.066],[.002,.073]
  ]);
  b.thread(m.piping,[[.09,-.216,.01],[.102,-.161,.011],[.106,-.056,.009],[.106,.002,.007]],.003,6);
  const thigh=b.finish().scale(1,1,1.08);
  b.revolved(m.jeans,[
    [.047,-.164],[.085,-.147],[.092,-.106],[.096,-.055],[.095,-.023],
    [.098,-.01],[.083,.035],[.055,.062],[.002,.07]
  ]);
  b.thread(m.piping,[[.093,-.115,.015],[.095,-.062,.016],[.096,-.009,.014],[.084,.031,.014]],.003,6);
  b.revolved(m.cuff,[
    [.061,-.153],[.085,-.158],[.099,-.151],[.103,-.119],[.101,-.111],[.091,-.107]
  ]);
  b.edge(m.piping,14,t=>[.102*sin(t*tau),-.119,.102*cos(t*tau)],.003);
  return {thigh,shin:b.finish().scale(1,1,1.06)};
}

function palm(b,m){
  b.oval(m.skin,[.005,0,-.005],.072,.075,.066,0,0,0,10);
  for(let i=0;i<3;i++){
    b.oval(m.skin,[-.012+.005*i,.033-i*.033,.049],.067-.004*i,.025,.032,-.085,.05,.24,9);
  }
  b.oval(m.skin,[-.051,.038,.025],.04,.034,.045,-.23,-.26,.35,9);
  return b.finish();
}

export function studioBody(ppa) {
  const b=builder(),m=palette(ppa);
  torso(b,m,ppa);
  b.oval(m.jeans,[0,.058,0],.59,.32,.415,0,0,0,14);
  const jacket=b.finish().scale(.328,.323,.333);
  footwear(b,m,ppa);
  const shoe=b.finish().scale(.294,.3,.3).translate(0,-.111,0);
  mug(b,m,ppa);
  const cup=b.finish().translate(0,-.626,-.972).scale(.39,.333,.39);
  return {torso:jacket,...sleeves(b,m),...trousers(b,m),shoe,hand:palm(b,m),mug:cup};
}
