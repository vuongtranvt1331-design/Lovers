import * as T from 'three';
const {sin,cos,abs,pow,max,min,exp,PI}=Math,TAU=2*PI;
const {Vector3:V,Color:C}=T;
const signed=(x,n)=>Math.sign(x)*abs(x)**n;
const sat=x=>max(0,min(1,x));
function grid(n,m,fn) {
  const pos=[],colors=[],ix=[];
  for(let j=0;j<=m;j++) for(let i=0;i<n;i++) {
    const [p,c]=fn(i/n,j/m,j);
    pos.push(...p);if(c) colors.push(c.r,c.g,c.b);
    if(j<m){const a=j*n+i,b=j*n+((i+1)%n);ix.push(a,b,a+n,b,b+n,a+n);}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  if(colors.length)g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(ix);g.computeVertexNormals();return g;
}

// Same swept curls, face profile, frames and projected features as the Studio
// sculptures. Tessellate at game resolution and batch by animated joint.
export function studioHead(ppa,face,part) {
  const layers = {base:[], locks:[], eyes:[], gaze:[], lids:[], smile:[], resting:[]};
  function put(layer,shape,tint,...transform) {
    layers[layer].push([shape,tint,...transform]);
  }
  function ball(layer,tint,x,y,z,w,h,d,rz=0) {
    const segments=w>.35?20:w>.08?12:8;
    put(layer,new T.SphereGeometry(1,segments,segments*.75),tint,x,y,z,w,h,d,0,0,rz);
  }
  function sweep(name,m,pts,seed=0) {
    const curve=new T.CatmullRomCurve3(pts.map(p=>new V(...p.slice(0,3))));
    const n=seed?max(13,3*(pts.length-1)):max(5,2*(pts.length-1));
    const frames=curve.computeFrenetFrames(n,false);
    const rings=Array.from({length:n+1},(_,j)=>{
      const v=j/n, at=curve.getUtoTmapping(v)*(pts.length-1),k=min(pts.length-2,Math.floor(at));
      return [curve.getPointAt(v),T.MathUtils.lerp(pts[k][3],pts[k+1][3],at-k)];
    });
    put(name,grid(seed?11:6,n,(u,v,j)=>{
      const [p,r]=rings[j],a=TAU*u;
      const w=sin(7*a+seed+.29*sin(6*v))+.47*sin(10*a-seed+.46*sin(3*v));
      const radius=r*(seed?1+.014*w:1);
      const pos=p.clone().addScaledVector(frames.normals[j],cos(a)*radius).addScaledVector(frames.binormals[j],sin(a)*radius);
      const light=sat((.87+.065*w+.04*cos(3*a+seed))*(.63+.37*sat(v*6))*(.72+.28*sat((1-v)*7)));
      return [pos,seed?new C(light,light,light):null];
    }),m);
  }
  const skin=ppa?0xffc398:0xf6af7e, base=new C(skin),peach=new C(ppa?0xff7868:0xf17756);
  const W=ppa?.848:.873,H=.797,D=.756,Y=.067,E=.87;
  const rx=y=>W*(1+.057*exp(-((y+.345)**2)/.051));
  const zFace=(x,y)=>D*pow(max(0,1-pow(abs((y-Y)/H),2/E)-pow(abs(x/rx(y)),2/E)),E/2);
  put('base',grid(48,36,(u,v)=>{
    const a=TAU*u,b=(v-.5)*PI,rr=cos(b)**E;
    const y=Y+H*signed(sin(b),E),x=rx(y)*rr*signed(sin(a),E),z=D*rr*signed(cos(a),E);
    const rose=exp(-(((abs(x)-.53)/.18)**2+((y+.26)/.12)**2))*.71;
    return [[x,y,z],base.clone().lerp(peach,z>0?rose:0)];
  }),0xffffff);
  // Facial details are curved surfaces projected on the rounded face.
  function panel(name,m,x,y,w,h,z,lift,bend=0,tint) {
    const g=grid(24,5,(u,v)=>{
      const a=cos(u*TAU)*max(.0004,v),b=-sin(u*TAU)*max(.0004,v);
      const X=x+w*a,Y=y+h*b+bend*a*a;
      return [[X,Y,zFace(X,Y)+z+lift*(1-v*v)],tint?.(a,b)];
    });
    put(name,g,m);
  }
  const stroke=(name,m,points,z)=>sweep(name,m,points.map(([x,y,r])=>[x,y,zFace(x,y)+z,r]));
  const sk=skin,ear=ppa?0xf79772:0xdf8058;
  const liner=0x261310,brows=ppa?0x562028:0x301e16;
  const white=0xfff6e4, pupil=0x211211, shine=0xfffdf0, iris=0xffffff;
  stroke('resting',0x742823,[[-.083,-.37,.003],[0,-.392,.012],[.083,-.37,.003]],.012);
  for(const s of [-1,1]){
    ball('base',sk,s*.842,-.224,.02,.197,.218,.15,-s*.31);
    ball('base',ear,s*.897,-.226,.128,.095,.13,.038,-s*.29);
    ball('base',sk,s*.854,-.295,.144,.06,.077,.038);
    const x=s*.34,y=-.079,ix=x-s*.008;
    panel('eyes',white,x,y,.163,.176,.011,.037);
    panel('gaze',iris,ix,y+.002,.107,.145,.052,.023,0,(a,b)=>new C(0x3a1d17).lerp(new C(0x935131),.75*sat(-b)));
    panel('gaze',pupil,ix,y+.021,.079,.106,.075,.015);
    ball('gaze',shine,ix-.032,y+.075,zFace(ix-.032,y+.075)+.096,.021,.024,.012);
    ball('gaze',shine,ix+.051,y-.056,zFace(ix+.051,y-.056)+.09,.009,.011,.009);
    stroke('eyes',liner,[[s*.178,-.06,.002],[s*.226,.041,.014],[s*.334,.093,.019],[s*.446,.061,.019],[s*.502,-.036,.014],[s*.507,-.088,.002]],.018);
    if(ppa)for(let k=0;k<2;k++)stroke('eyes',liner,[[s*(.47+.018*k),.036-.04*k,.009],[s*(.505+.015*k),.053-.04*k,.011],[s*(.534+.017*k),.087-.044*k,.0004]],.019);
    stroke('lids',liner,[[s*.194,-.078,.004],[s*.272,-.126,.019],[s*.366,-.133,.022],[s*.477,-.077,.005]],.016);
    const yb=ppa?.297:.24;
    stroke('base',brows,[[s*.161,yb-.027,.005],[s*.206,yb+.002,.035],[s*.317,yb+.027,.042],[s*.432,yb+.012,.032],[s*.529,yb-.054,.002]],.014);
    for(let k=0;k<3;k++){
      const a=s*(.485+.042*k);
      stroke('base',ear,[[a-.014,-.29,.001],[a,-.266,.005],[a+.014,-.241,.001]],.002);
    }
  }
  ball('base',ppa?0xffaf85:0xf79c6a,0,-.204,zFace(0,-.204)-.011,.049,.029,.035);
  panel('smile',0x742823,0,-.393,.14,.071,.007,.005,.046);
  panel('smile',0xf57a6b,0,-.434,.081,.026,.012,.004,.011);
  panel('smile',white,0,-.337,.094,.013,.015,.002,.006);
  if(ppa){
    const frames=0x3d211c,gold=0xe7af56;
    for(const s of [-1,1]){
      const ring=new T.TorusGeometry(.29,.031,7,36);
      const p=ring.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i)+s*.352;p.setXYZ(i,x,p.getY(i)-.057,p.getZ(i)+.869-.338*x*x);
      }
      ring.computeVertexNormals();put('base',ring,frames);
      ball('base',gold,s*.652,-.026,.744,.024,.021,.021);
      sweep('base',frames,[[s*.638,-.026,.723,.026],[s*.79,-.033,.518,.026],[s*.883,.01,.221,.019],[s*.904,-.009,.018,.022],[s*.906,-.092,-.037,.014]]);
    }
    sweep('base',frames,[[-.076,-.02,.865,.026],[0,.019,.873,.025],[.076,-.02,.865,.026]]);
  }
  const palette=ppa?[0x470e1b,0x711a29,0x842332,0x781628,0x922939]:[0x1b1414,0x291e1c,0x312322,0x291d1c,0x3a2926];
  ball('locks',palette[0],0,.331,-.235,.997,.786,.851);
  ball('locks',palette[0],0,-.047,-.432,.868,.692,.603);
  ball('locks',palette[0],0,.787,.412,.442,.326,.213);
  let k=0;
  function lock(color,s,keys){
    sweep('locks',palette[color],keys.map(([x,y,z,r])=>[x*s,y,z,r]),(++k)*.813);
  }
  for(const s of [-1,1]) {
    for(let j=0;j<5;j++){
      const a=j/4, ang=a*1.35+.22;
      const q=(r,y,d)=>{const twist=ang+.124*sin(3.92*y+.36*j)*s;return [sin(twist)*r,y-.068*cos(j*2.1+.88*s),-.15-cos(twist)*r,d]};
      const keys=[[.008,.98,.14-a*.62,.03],q(.49,1.023-.083*(1-a),.175),q(.855,.762,.207),q(1.012,.36,.243),q(.923,-.055,.255)];
      if(ppa)keys.push(q(1.047,-.36,.271),q(.928,-.677,.269),q(.748,-.926,.219),q(.6,-.897,.012));
      else keys.push(q(.785,-.363,.172),q(.61,-.585,.011));
      lock(1+(j%3),s,keys);
    }
    lock(3,s,[[.024,.766,.09,.09],[.295,1.02,.142,.232],[.69,.85,.163,.248],[.918,.482,.1,.239],[.913,.102,-.005,.195],[.797,-.223,-.029,.015]]);
    lock(2,s,[[-.025,.76,.313,.08],[.268,1.027,.356,.189],[.61,.936,.39,.225],[.837,.678,.361,.22],[1.065,.512,.341,.158],[1.182,.564,.274,.056],[1.198,.645,.238,.003]]);
    if(ppa) {
      lock(1,s,[[.38,.826,.171,.08],[.829,.561,.137,.202],[.964,.081,.057,.227],[1.157,-.212,.001,.215],[1.039,-.54,-.009,.23],[1.108,-.826,-.072,.212],[.894,-1.083,-.16,.185],[.74,-1.001,-.234,.018]]);
      lock(2,s,[[.62,.627,.338,.105],[.886,.416,.341,.16],[1.049,.187,.296,.19],[1.154,-.01,.225,.174],[.994,-.299,.211,.163],[1.028,-.521,.11,.14],[1.152,-.624,.092,.014]]);
      lock(3,s,[[.82,.416,.37,.019],[.928,.159,.281,.137],[1.123,-.089,.175,.193],[1.077,-.325,.127,.183],[.96,-.539,.125,.17],[.984,-.765,.096,.131],[.885,-.855,.086,.006]]);
      lock(1,s,[[.655,.368,.388,.025],[.729,.053,.483,.11],[.711,-.179,.495,.096],[.791,-.387,.449,.082],[.81,-.55,.435,.072],[.729,-.691,.431,.003]]);
      lock(3,s,[[-.019,.552,.563,.008],[.102,.642,.71,.087],[.283,.579,.742,.082],[.484,.46,.742,.083],[.63,.31,.71,.06],[.738,.302,.66,.002]]);
      lock(2,s,[[.829,.138,.111,.01],[1.114,.004,.116,.143],[1.22,-.257,.082,.165],[1.079,-.474,.091,.174],[1.195,-.733,.04,.176],[1.121,-.929,-.057,.143],[.983,-1.013,-.092,.006]]);
    } else {
      lock(1,s,[[.558,.683,.226,.04],[.827,.485,.354,.188],[.919,.224,.308,.168],[.786,.021,.295,.102],[.736,-.217,.315,.004]]);
      lock(3,s,[[.285,.85,.318,.08],[.66,.731,.464,.198],[.873,.432,.418,.217],[1.043,.222,.24,.154],[1.16,.303,.127,.004]]);
    }
    const bias=s<0?-.083:.012;
    lock(1,s,[[-.013,.616,.436,.012],[.203,.83,.55,.171],[.497,.78,.566,.218],[.701,.564,.573,.2],[.85,.38,.541,.174],[1.006,.367,.417,.125],[1.073,.473,.325,.004]]);
    if(ppa) {
      lock(s<0?3:2,s,[[.012,.619,.536,.008],[.178,.868-bias,.624,.15],[.441,.805,.699,.168],[.624,.551,.698,.158],[.782,.352,.674,.132],[.967,.284,.557,.121],[1.049,.379,.487,.009]]);
      lock(s<0?2:3,s,[[.003,.634,.587,.013],[.165,.731,.696,.097],[.374,.655,.744,.119],[.545,.438+bias,.743,.131],[.763,.335+bias,.686,.134],[.942,.234+bias,.541,.145],[1.001,.037+bias,.401,.137],[.915,-.148+bias,.33,.084],[.942,-.261+bias,.321,.005]]);
    } else {
      lock(s===1?2:3,s,[[-.034,.572,.576,.012],[.207,.807,.639,.149],[.467,.759,.68,.159],[.596,.529,.723,.159],[.746,.341-bias,.672,.177],[.913,.275,.531,.101],[1.002,.371,.466,.011]]);
      lock(1,s,[[-.019,.522,.59,.011],[.184,.695,.726,.126],[.37,.576,.778,.157],[.47,.384,.790,.14],[.591,.233+bias,.739,.118],[.735,.17,.698,.086],[.843,.235,.651,.005]]);
    }
  }
  lock(1,1,[[0,.968,-.15,.078],[0,.882,-.752,.19],[0,.432,-1.022,.222],[.028,.018,-.994,.213],[.024,ppa?-.687:-.463,-.82,.075],[0,ppa?-.869:-.512,-.706,.011]]);
  // Vary the sweep at the back of the part so the locks overlap like waves.
  for(const s of [-1,1]){
    lock(3,s,[[.02,1.075,.066,.026],[.294,1.088,-.175,.132],[.578,.91,-.563,.157],[.765,.73,-.71,.135],[.79,.53,-.73,.052],[.76,.44,-.751,.005]]);
    if(ppa)lock(2,s,[[.75,.047,-.751,.05],[.504,-.109,-1.04,.172],[.52,-.432,-1.124,.202],[.752,-.687,-.85,.19],[.679,-.887,-.673,.147],[.529,-.871,-.597,.009]]);
  }

  const meshes={};
  for (const [layer,shapes] of Object.entries(layers)) {
    const node=part(layer==='gaze'?meshes.eyes:face, ({add})=>{
      for (const shape of shapes) add(...shape);
    });
    node.name=layer;
    node.geometry.scale(.426,.432,.44);
    meshes[layer]=node;
  }
  // Make the mouth breathe about the tangent of the curved cheek, so that
  // the teeth don't sink into the face when the character smiles.
  const smile=meshes.smile;
  smile.position.set(0,-.393*.432,(zFace(0,-.393)+.01)*.44);
  smile.rotation.x=.49;
  smile.geometry.translate(0,-smile.position.y,-smile.position.z).rotateX(-.49);
  return meshes;
}
