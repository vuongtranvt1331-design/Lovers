// Original toy-scale logistics props. Y is up, +Z is the front of the object.
// Every prop has an independent ground pivot, opaque surfaces and no texture maps.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';

const navy = 0x233858, ink = 0x162845, steel = 0x617B91, silver = 0xACC7D4, ice = 0xE3F0F4;
const milk = 0xFFF5DF, chalk = 0xFFFEF6, gold = 0xFFB52E, sun = 0xFFDA64, orange = 0xF77C26;
const coral = 0xF05C54, rust = 0xB83D45, mint = 0x39C7AC, deepMint = 0x13877C, jade = 0x0C6165;
const blue = 0x3578E2, cobalt = 0x254C9D, sky = 0x7FCFF5, glass = 0x306182, plum = 0x7756B6;
const oak = 0xC68050, birch = 0xEEB577, wood = 0x91583D, maple = 0xDB9961, cocoa = 0x673D30;
const P = Math.PI, H = P/2, both = [-1, 1];

export function makeProp(id) {
  const group = new THREE.Group();
  group.name = id;
  const materials = new Map();
  function put(geo, color, x, y, z, ax=0, ay=0, az=0) {
    if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({color, roughness:.73}));
    const part = new THREE.Mesh(geo, materials.get(color));
    part.position.set(x,y,z);
    part.rotation.set(ax,ay,az);
    part.castShadow = part.receiveShadow = true;
    group.add(part);
    return part;
  }
  function b(c,x,y,z,w,h,d,r=0,ax=0,ay=0,az=0) {
    const geo = r ? new RoundedBoxGeometry(w,h,d,1,Math.min(r,w*.46,h*.46,d*.46)) : new THREE.BoxGeometry(w,h,d);
    return put(geo,c,x,y,z,ax,ay,az);
  }
  function cyl(c,x,y,z,r,h,rBottom=r,ax=0,az=0,n=16) {
    return put(new THREE.CylinderGeometry(r,rBottom,h,n),c,x,y,z,ax,0,az);
  }
  function oval(c,x,y,z,rx,ry,rz,ax=0,ay=0,az=0) {
    return put(new THREE.SphereGeometry(1,12,8).scale(rx,ry,rz),c,x,y,z,ax,ay,az);
  }
  function ring(c,x,y,z,r,t,ax=0,ay=0) {
    return put(new THREE.TorusGeometry(r,t,6,20),c,x,y,z,ax,ay);
  }
  function rod(c,p0,p1,r,n=10) {
    const a = new THREE.Vector3(...p0), end = new THREE.Vector3(...p1);
    const v = end.clone().sub(a), mid = a.add(end).multiplyScalar(.5);
    const piece=cyl(c,mid.x,mid.y,mid.z,r,v.length(),r,0,0,n);
    piece.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());
  }
  function throwPillow(c,button,x,y,z,roll) {
    b(c,x,y,z,.45,.46,.28,.135,-.32,0,roll);
    cyl(button,x,y,z+.138,.039,.022,.035,H,0,10);
  }
  const fabric = (node, shade) => { node.userData.fabric = shade; };
  function feet(xs,zs,h=.13,r=.055) {
    for(const x of both)for(const z of both)cyl(wood,x*xs,h*.5,z*zs,r,h,r*.84);
  }
  function signals(x,y,z) {
    [mint,gold,coral].forEach((c,i)=>cyl(c,x+i*.079,y,z,.025,.024,.025,H,0,10));
  }
  function pipe(color,r,points) {
    const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    put(new THREE.TubeGeometry(path,points.length*3,r,8,false),color,0,0,0);
  }
  function tap(x,y,z,c=silver,k=1) {
    cyl(steel,x,y+.027,z,.064,.068,.081);
    pipe(c,.035,[[x,y,z],[x,y+.215*k,z],[x,y+.303*k,z+.058],
      [x,y+.307*k,z+.184],[x,y+.227*k,z+.244]]);
    cyl(steel,x,y+.227*k,z+.244,.047,.056);
    for(const s of both) {
      cyl(c,x+s*.157,y+.041,z,.049,.095);
      cyl(s===1?coral:blue,x+s*.157,y+.102,z,.059,.049,.059,0,0,8);
    }
  }
  function bowl(x,y,z,rx,ry,rz,c=chalk){
    const profile=[[0,0],[.42,.028],[.68,.193],[.89,.470],[1,.862],[1,.97],[.958,1],
      [.851,.987],[.797,.724],[.625,.426],[.361,.283],[0,.273]];
    const g=new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),24);
    put(g.scale(rx,ry,rz),c,x,y,z);
    cyl(steel,x,y+ry*.30,z,.051,.014,.051,0,0,12);
    cyl(ink,x,y+ry*.30+.008,z,.029,.011,.029,0,0,9);
  }
  function soap(x,y,z,c){
    b(c,x,y+.112,z,.133,.224,.112,.04);
    b(milk,x,y+.112,z+.057,.095,.081,.009);
    cyl(steel,x,y+.245,z,.033,.067);
    b(navy,x+.027,y+.288,z,.11,.026,.038,.01);
  }
  function bud(x,y,z,c,phase) {
    rod(0x31764D,[x-.062*Math.cos(phase),y-.293,z],[x,y,z],.018,6);
    const shapes = (col,px,py,pz,w,h,d,ax=0,ay=0,az=0)=>
      put(new THREE.SphereGeometry(1,7,5).scale(w,h,d),col,px,py,pz,ax,ay,az);
    shapes(0x379153,x-.063,y-.127,z,.105,.038,.063,0,0,-.59);
    shapes(0x7CC957,x+.068,y-.162,z,.104,.037,.068,0,0,.64);
    for(let i=0;i<5;i++){
      const a=i*.4*P+phase;
      shapes(c,x+.065*Math.sin(a),y+.046*Math.cos(a),z-.046*Math.cos(a),.064,.061,.056);
    }
    shapes(orange,x,y+.023,z+.032,.053,.051,.055);
  }
  switch(id) {

    case 'books':{
      [deepMint,gold,coral,blue].forEach((c,i)=>{
        const a=[-.15,.09,-.04,.17][i], w=[.53,.45,.44,.39][i], z=.33-i*.018;
        const y=.051+.102*i;
        b(milk,0,y,0,w-.03,.077,z,.011,0,a);
        for(const s of both)b(c,0,y+s*.044,0,w,.014,z+.023,.005,0,a);
        b(c,-(w-.023)*.5*Math.cos(a),y,(w-.023)*.5*Math.sin(a),.039,.1,z+.02,.011,0,a);
      });
      b(gold,.04,.375,.156,.043,.01,.10,.004,0,.17);
      break;
    }

    case 'radio':{
      b(gold,0,.213,0,.802,.427,.246,.051);
      for(const s of both) {
        b(navy,s*.199,.493,0,.043,.199,.056,.016);
        cyl(navy,s*.211,.187,.122,.149,.039,.149,H,0,22);
        cyl(steel,s*.211,.187,.146,.104,.029,.104,H);
        cyl(ink,s*.211,.187,.166,.056,.02,.056,H);
      }
      b(navy,0,.576,0,.439,.065,.058,.024);
      b(milk,0,.363,.127,.40,.063,.031,.012);
      b(coral,.05,.362,.147,.018,.049,.005);
      break;
    }
    case 'sofa':{
      feet(.986,.346,.194,.084);
      b(wood,0,.168,0,2.314,.088,.87,.033);
      fabric(b(0x418875,0,.305,0,2.41,.318,.963,.13),0);
      fabric(b(0x509a89,0,.774,-.392,2.398,.95,.297,.137,-.088),0);
      for(const s of both) {
        fabric(b(0x71ba98,s*1.121,.577,.016,.31,.69,1.08,.144),1);
        fabric(b(0x95d5b6,s*.492,.498,.096,.979,.261,.892,.126),2);
        fabric(b(0x71ba98,s*.491,.93,-.247,.973,.747,.342,.15,-.17),1);
        for(const dx of [-.183,.183])cyl(milk,s*.491+dx,.964,-.081,.024,.023,.024,H,0,10);
      }
      throwPillow(0xf5b747,orange,-.847,.83,.139,.266);
      throwPillow(milk,birch,.847,.831,.113,-.221);
      // A folded throw over the arm, three short fringes at the edge.
      b(milk,-1.113,.931,-.052,.36,.077,.511,.036);
      b(milk,-1.278,.718,-.052,.068,.464,.507,.031);
      for(const s of both)b(0xe7b780,-1.113,.971,-.052+s*.174,.336,.01,.02);
      for(let i=-1;i<=1;i++)b(milk,-1.288,.452,-.052+i*.17,.05,.116,.05,.015);
      break;
    }
    case 'table':{
      for(const x of both)for(const z of both) {
        b(wood,x*1.029,.415,z*.418,.129,.83,.129,.026);
        b(cocoa,x*1.029,.054,z*.418,.143,.108,.143,.024);
      }
      for(const s of both)b(oak,0,.756,s*.418,2.02,.174,.093,.019);
      b(maple,0,.881,0,2.45,.134,1.143,.058);
      for(const s of both) b(birch,0,.946,s*.26,2.391,.018,.515,.008);
      b(0x9bc0a3,.593,.959,0,.306,.012,1.066);
      for(const z of both)b(milk,.593,.968,z*.415,.311,.008,.041);
      break;
    }
    case 'chair':{
      feet(.251,.232,.515,.056);
      b(maple,0,.513,0,.687,.137,.66,.052);
      b(gold,0,.599,.025,.615,.101,.568,.046);
      for(const s of both)rod(wood,[s*.25,.494,-.23],[s*.25,1.186,-.341],.057);
      b(maple,0,1.09,-.332,.668,.316,.107,.05,-.135);
      b(birch,0,1.095,-.279,.508,.19,.019,.008,-.135);
      break;
    }
    case 'cabinet':{
      feet(.503,.214,.158,.069);
      b(wood,0,.596,0,1.203,.936,.562,.036);
      b(oak,0,1.069,0,1.294,.102,.653,.035);
      for(let i=0;i<3;i++){
        b([maple,birch,maple][i],0,.293+i*.292,.29,1.129,.274,.074,.022);
        for(const s of both) cyl(cocoa,s*.325,.291+i*.292,.349,.044,.06,.044,H);
      }
      break;
    }
    case 'bed':{
      feet(.545,.916,.221,.077);
      b(wood,0,.278,0,1.391,.243,2.215,.062);
      b(oak,0,.628,-1.07,1.423,1.032,.155,.063);
      b(birch,0,.856,-.992,1.252,.355,.062,.027);
      b(milk,0,.495,.054,1.334,.318,2.046,.153);
      fabric(b(0x638fd3,0,.619,.381,1.403,.271,1.479,.129),0);
      fabric(b(0x8fbaf3,0,.706,-.232,1.401,.18,.294,.088),1);
      for(const z of [.68,.749])b(milk,0,.758,z,1.212,.013,.023);
      b(0xf1dab7,0,.665,-.68,1.128,.172,.564,.084,-.09);
      b(chalk,0,.746,-.695,1.113,.264,.557,.127,-.17);
      break;
    }
    case 'plant':{
      cyl(0xb35a39,0,.244,0,.314,.488,.225);
      cyl(0xda8558,0,.469,0,.349,.118);
      cyl(cocoa,0,.529,0,.303,.019);
      ring(milk,0,.284,0,.275,.016,H);
      for(let i=0;i<8;i++){
        const a=2.4*i, y=.981+.125*Math.cos(i*2.28)+.042*i;
        const d=.198-.018*i;
        const x=Math.sin(a)*d,z=Math.cos(a)*d;
        rod(0x317E55,[0,.486,0],[x,y,z],.022,7);
        const leaf=oval([0x3e8351,0x92bf5e,0x66a14c,0x4e8d55][i%4],x*1.507,y+.071,z*1.507,.159,.34,.071);
        leaf.rotation.order='YXZ';leaf.rotation.set(.919-.08*i,a,0,'YXZ');
      }
      break;
    }
    case 'lamp':{
      cyl(navy,0,.045,0,.256,.09,.287);
      cyl(gold,0,.11,0,.185,.062,.228);
      cyl(wood,0,.88,0,.042,1.573,.058);
      cyl(0xffcd72,0,1.673,0,.249,.496,.437,0,0,22);
      cyl(milk,0,1.435,0,.435,.051,.447,0,0,22);
      ring(0xe69234,0,1.912,0,.259,.016,H);
      cyl(milk,0,1.926,0,.222,.012);
      rod(cocoa,[.184,1.456,0],[.184,1.185,0],.008,6);
      oval(coral,.184,1.181,0,.038,.047,.038);
      break;
    }
    case 'tv':{
      for(const s of both) {
        b(navy,s*.575,.032,0,.097,.064,.393,.026);
        b(ink,s*.575,.118,0,.065,.172,.068);
      }
      b(ink,0,.672,0,1.725,1.035,.117,.047);
      b(0x20405C,0,.683,.056,1.623,.91,.031,.014);
      b(glass,-.525,.798,.075,.078,.492,.006,0,0,0,-.565);
      b(glass,-.366,.838,.075,.032,.383,.006,0,0,0,-.565);
      cyl(mint,.719,.199,.06,.015,.011,.015,H,0,8);
      b(navy,0,.56,-.084,.876,.531,.119,.052);
      break;
    }
    case 'fridge':{
      b(0x316557,0,.096,0,.911,.193,.736,.043);
      b(0x478e77,0,1.029,-.059,1.027,1.911,.801,.103);
      b(0x85caa6,0,.744,.369,1.036,1.295,.222,.093);
      b(0x95d5b6,0,1.689,.367,1.036,.566,.222,.086);
      for(const y of [1.557,1.206])b(milk,-.273,y,.501,.327,.07,.088,.027);
      b(milk,.187,1.083,.487,.273,.325,.017,0,0,0,-.173);
      b(orange,.215,1.214,.511,.089,.081,.043,.018);
      for(let i=0;i<3;i++)b(steel,.188-.01*i,1.126-.059*i,.499,.154,.012,.005,0,0,0,-.173);
      cyl(gold,.228,1.746,.488,.073,.047,.073,H);
      for (const s of both) oval(0xd05259,-.302+s*.037,1.759,.496,.046,.08,.023,0,0,-s*.68);
      b(milk,-.198,.844,.488,.324,.398,.02,0,0,0,.136);
      b(sky,-.198,.875,.501,.279,.268,.01,0,0,0,.136);
      for(const s of both) oval(s>0?ink:rust,-.198+s*.064,.851,.516,.062,.072,.01);
      cyl(mint,-.212,1.021,.51,.043,.04,.043,H);
      break;
    }
    case 'washer':{
      b(steel,0,.085,0,.922,.17,.769,.044);
      b(ice,0,.626,0,.983,1.129,.883,.061);
      b(chalk,0,1.178,0,1.022,.099,.904,.042);
      b(silver,0,1.033,.456,.914,.158,.057,.023);
      signals(-.115,1.045,.487);
      cyl(navy,.315,1.028,.499,.076,.073,.076,H);
      b(milk,.315,1.058,.541,.016,.042,.008);
      cyl(steel,0,.553,.451,.358,.097,.358,H,0,24);
      ring(chalk,0,.553,.515,.303,.042);
      cyl(glass,0,.553,.508,.269,.053,.269,H,0,25);
      b(sky,-.103,.621,.54,.032,.197,.007,0,0,0,-.611);
      break;
    }
    case 'fan':{
      b(deepMint,0,.061,0,.459,.122,.424,.06);
      cyl(steel,0,.431,-.097,.051,.741);
      cyl(deepMint,0,.662,-.122,.137,.24,.137,H);
      for(let i=0;i<3;i++) {
        const a=i*P*2/3;
        oval(mint,.158*Math.sin(a),.68+.158*Math.cos(a),0,.094,.169,.044,0,0,-a+.251);
      }
      ring(navy,0,.68,-.041,.359,.023);
      ring(steel,0,.68,.069,.357,.022);
      for(let i=0;i<10;i++){
        const a=i*P/5;
        rod(steel,[0,.68,.112],[.355*Math.sin(a),.68+.355*Math.cos(a),.069],.009,6);
      }
      cyl(gold,0,.68,.093,.08,.109,.08,H);
      break;
    }
    case 'stove':{
      b(navy,0,.507,0,1.016,1.014,.854,.047);
      b(steel,0,.977,0,1.046,.099,.885,.034);
      b(silver,0,.442,.427,.91,.716,.082,.037);
      b(glass,0,.405,.471,.761,.454,.035,.017);
      b(ink,0,.725,.51,.743,.056,.084,.026);
      for(const x of both)for(const z of both){
        cyl(ink,x*.229,1.032,z*.196,.166,.038);
        cyl(steel,x*.229,1.049,z*.196,.098,.031);
      }
      for(let i=0;i<4;i++)cyl(i?ice:coral,-.344+.229*i,.895,.442,.054,.072,.054,H);
      break;
    }

    case 'mailbox':{
      b(wood,0,.536,0,.151,1.072,.136,.021);
      b(oak,0,1.04,0,.586,.084,.856,.02);
      b(cobalt,0,1.266,0,.576,.398,.734,.054);
      cyl(blue,0,1.409,0,.287,.738,.287,H,0,20);
      b(navy,0,1.478,.377,.371,.073,.035,.013);
      b(milk,0,1.25,.376,.253,.105,.023,.009);
      b(rust,.304,1.588,0,.055,.493,.052,.015);
      b(coral,.305,1.776,.078,.058,.137,.223,.016);
      cyl(gold,.324,1.386,0,.071,.069,.071,0,H);
      break;
    }

    case 'lampPost':{
      cyl(navy,0,.164,0,.151,.328,.222);
      cyl(steel,0,1.617,0,.064,2.807,.105);
      for(const y of [.331,2.933])cyl(gold,0,y,0,.123,.076);
      b(navy,0,3.031,0,.476,.135,.476,.031);
      b(sun,0,3.341,0,.391,.536,.392,.033);
      for(const x of both)for(const z of both)b(navy,x*.204,3.332,z*.204,.053,.521,.053);
      cyl(navy,0,3.688,0,.107,.24,.503,0,0,4).rotation.y=P/4;
      oval(gold,0,3.814,0,.074,.081,.074);
      break;
    }

    case 'toilet':{
      b(ice,0,.087,-.008,.574,.174,.723,.072);
      b(ice,0,.31,-.211,.481,.53,.531,.113);
      cyl(ice,0,.253,.054,.233,.337,.223).geometry.scale(1,1,1.16);
      bowl(0,.288,.136,.398,.36,.483);
      cyl(0x7ADCD9,0,.519,.136,.246,.021).geometry.scale(1,1,1.20);
      ring(ice,0,.646,.136,.333,.058,H).geometry.scale(1.02,1.244,1);
      b(chalk,0,.842,-.379,.692,.737,.331,.074);
      b(ice,0,1.193,-.379,.702,.05,.345,.022);
      b(chalk,0,1.246,-.379,.75,.081,.379,.039);
      cyl(steel,0,1.29,-.378,.087,.014);
      cyl(silver,0,1.303,-.378,.068,.018);
      b(steel,-.238,1.083,-.202,.132,.056,.058,.018);
      break;
    }
    case 'shower':{
      b(silver,0,.069,0,1.384,.138,1.303,.053);
      b(ice,0,.14,.051,1.277,.065,1.129,.027);
      for(const s of both)b(chalk,s*.645,.168,.015,.083,.116,1.257,.026);
      b(chalk,0,.166,.609,1.344,.117,.087,.026);
      cyl(steel,-.336,.177,-.18,.086,.01);
      for(let i=-1;i<=1;i++)b(navy,-.336+.033*i,.185,-.18,.012,.008,.118);
      b(silver,0,1.319,-.571,1.384,2.638,.133,.033);
      for(let i=-1;i<=1;i++)for(let j=0;j<6;j++)
        b(j===2?mint:(i+j)%2?0xC6E9EE:ice,.446*i,.382+.405*j,-.502,.433,.391,.043);
      b(deepMint,0,2.62,-.558,1.404,.081,.194,.023);
      pipe(steel,.035,[[.124,1.104,-.396],[.124,2.198,-.396],[.124,2.388,-.264],[.124,2.37,.038],[.124,2.282,.067]]);
      cyl(silver,.124,2.231,.067,.072,.121,.238);
      cyl(navy,.124,2.163,.067,.238,.033);
      for(let i=0;i<8;i++)cyl(sky,.124+.153*Math.sin(i*P/4),2.142,.067+.153*Math.cos(i*P/4),.019,.025,.019,0,0,6);
      b(silver,.124,1.09,-.39,.447,.133,.131,.053);
      for(const s of both)cyl(s>0?coral:blue,.124+s*.143,1.098,-.302,.064,.093,.064,H);
      b(chalk,-.44,1.336,-.368,.397,.063,.232,.027);
      soap(-.507,1.37,-.376,gold);
      soap(-.336,1.37,-.376,coral);
      break;
    }
    case 'vanity':{
      b(jade,0,.445,0,1.24,.883,.685,.043);
      for(const s of both){
        b(mint,.304*s,.468,.344,.576,.739,.066,.028);
        cyl(gold,s*.108,.702,.403,.043,.068,.043,H);
      }
      b(milk,0,.936,0,1.358,.116,.804,.043);
      b(deepMint,0,1.559,-.372,1.177,1.28,.07,.034);
      cyl(milk,0,1.741,-.307,.475,.082,.475,H,0,28);
      cyl(0x80C7DD,0,1.742,-.256,.421,.033,.421,H,0,28);
      b(ice,-.121,1.793,-.233,.052,.508,.014,0,0,0,-.548);
      b(ice,-.011,1.83,-.233,.024,.437,.014,0,0,0,-.548);
      bowl(0,.99,.086,.434,.194,.282);
      tap(0,.996,-.189,gold);
      soap(.521,.996,-.104,coral);
      break;
    }
    case 'kitchenSink':{
      b(wood,0,.491,0,1.784,.982,.706,.025);
      for(const s of both){
        b(0x7AC7BD,.437*s,.52,.356,.839,.819,.066,.026);
        b(milk,.227*s,.841,.406,.253,.042,.052,.018);
      }
      b(silver,0,1.006,-.001,1.896,.11,.83,.042);
      b(ice,0,1.084,-.349,1.89,.085,.137,.031);
      b(steel,-.29,1.059,.049,.938,.053,.57,.026);
      b(0x769EB3,-.29,1.087,.049,.829,.022,.487,.01);
      cyl(navy,-.259,1.104,.047,.061,.021);
      for(let i=0;i<6;i++)b(ice,.312+.097*i,1.065,.053,.034,.029,.481,.014);
      tap(-.307,1.128,-.337,silver,1.23);
      soap(.722,1.129,-.349,gold);
      break;
    }

    case 'counter':{
      b(wood,0,.518,0,1.662,1.036,.738,.046);
      b(cocoa,-.403,.552,.365,.746,.795,.046);
      b(birch,-.402,.569,.433,.807,.066,.205,.017);
      b(maple,-.402,.148,.433,.807,.066,.205,.017);
      for(let i=0;i<3;i++){
        b(0x7AC7BD,.397,.274+.283*i,.381,.759,.254,.084,.032);
        b(wood,.397,.295+.283*i,.442,.212,.049,.057,.024);
        const x=-.623+i*.218;
        cyl([milk,gold,mint][i],x,.724,.443,.091,.239,.078);
        cyl(cocoa,x,.847,.443,.064,.012);
        cyl(ice,x,.317,.443,.092,.267);
        cyl(coral,x,.461,.443,.097,.042);
      }
      b(birch,0,1.055,.03,1.819,.133,.965,.049);
      b(maple,.388,1.143,.097,.631,.044,.356,.021,0,.131);
      for(const [x,z] of [[.349,.107],[.534,.009]]){
        oval(coral,x,1.249,z,.098,.087,.1);
        cyl(0x2E9465,x,1.332,z,.034,.045,.051,0,0,7);
      }
      break;
    }

    case 'towelRack':{
      for(const s of both){
        b(navy,s*.53,.041,0,.122,.082,.523,.029);
        cyl(gold,s*.53,.594,-.093,.035,1.12);
        rod(steel,[s*.53,.798,-.093],[s*.53,.798,.137],.031);
      }
      cyl(gold,0,1.146,-.093,.036,1.118,.036,0,H);
      cyl(silver,0,.801,.137,.036,1.118,.036,0,H);
      b(mint,-.093,.813,-.093,.702,.786,.119,.051);
      for(const s of both)b(milk,-.093,.501,-.093+.058*s,.687,.054,.012);
      b(coral,.202,.578,.137,.41,.553,.122,.053);
      for(const y of [.356,.415])b(sun,.203,y,.197,.39,.024,.011);
      break;
    }
    case 'planter':{
      b(wood,0,.067,0,1.522,.134,.528,.044);
      b(0xCE6646,0,.327,0,1.696,.474,.645,.069);
      b(0xF39C62,0,.541,0,1.809,.123,.747,.052);
      b(cocoa,0,.6,0,1.624,.057,.553,.027);
      for(let i=0;i<6;i++){
        const x=-.667+i*.267;
        oval(i%2?0x339955:0x61B35B,x,.68,.023,.195,.127,.214);
        bud(x,.859+[.049,.135,0][i%3],i%2?-.088:.115,[sun,coral,milk,0xF19ACC][i%4],i);
      }
      break;
    }
    case 'fence':{
      for(const y of [.287,.795])b(wood,0,y,-.036,2.132,.158,.13,.023);
      for(let i=0;i<7;i++){
        const x=(i-3)*.306;
        const c=i%2?0xE9AB65:birch;
        b(c,x,.531,.069,.234,1.062,.104,.016);
        const tip=new THREE.Shape();
        tip.moveTo(-.117,0);tip.lineTo(.117,0);tip.lineTo(0,.172);tip.closePath();
        put(new THREE.ExtrudeGeometry(tip,{depth:.104,bevelEnabled:false}),c,x,1.046,.017);
        for(const y of [.287,.795])cyl(wood,x,y,.124,.024,.013,.024,H,0,7);
      }
      break;
    }

    default: throw new RangeError('Unknown prop '+id);
  }
  group.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(group,true);
  const offset = bounds.getCenter(new THREE.Vector3());
  offset.y = bounds.min.y;
  for(const child of group.children) child.position.sub(offset);
  group.updateMatrixWorld(true);
  return group;
}
