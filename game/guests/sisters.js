import { Group, SphereGeometry } from 'three';
import { part } from '../characters.js';
import { joint, rings, sweep, tau, step } from './sculpt.js';

const {sin,cos}=Math;
const skin=0xffc7a4, porcelain=0xffdac6, ink=0x301f34, gold=0xffc552;
const ice=0x96ebff, snow=0xf6fffd, berry=0xac186b, blue=0x2555ac;
const tiny=new SphereGeometry(1,5,3);
const oval=new SphereGeometry(1,8,5);
const pearl=new SphereGeometry(1,6,3);
const eye=new SphereGeometry(1,12,6);
const colors={
  elsa:[0xffedc2,0xfff7db,0xe7c88e],
  anna:[0x9a4623,0xc5652b,0x76351f]
};

function face(head,elsa,hair) {
  const [base,light,deep]=hair, cheek=elsa?porcelain:skin;
  part(head,({add})=>{
    add(rings(18,[
      [-.324,.045,.046,.096,cheek],[-.283,.172,.179,.068,cheek],[-.201,.282,.261,.033,cheek],
      [-.094,.335,.326,.012,cheek],[.089,.354,.344,0,cheek],[.215,.317,.292,0,cheek],
      [.31,.181,.162,0,cheek],[.324,.014,.018,0,cheek]
    ]),0xffffff);
    // Hairline sweeps behind the ears. Large locks keep their silhouette from overhead.
    add(new SphereGeometry(1,14,8),base,0,.043,-.084,.392,.398,.367);
    for(const s of [-1,1]) {
      add(pearl,cheek,.334*s,-.09,.028,.049,.071,.042);
      add(oval,base,s*.313,.059,-.018,.075,.228,.196,-.31,0,s*.076);
      add(oval,0xff9987,s*.207,-.121,.26,.057,.027,.015,0,s*.65);
      const r=s*.415;
      add(eye,ink,s*.145,.011,.308,.092,.058,.033,0,r,.12*s);
      add(eye,snow,s*.145,-.018,.319,.084,.065,.034,0,r);
      add(oval,elsa?0x188bcc:0x148985,s*.145,-.014,.336,.056,.062,.02,0,r);
      add(oval,0x162239,s*.149,-.006,.348,.039,.048,.014,0,r);
      add(pearl,snow,s*.15-.011,.013,.362-s*.005,.015,.018,.01);
      add(tiny,ink,s*.221,.034,.276,.033,.009,.014,0,r,s*.48);
      add(sweep(5,[
        [s*.073,.107,.333,.006,deep],[s*.126,.126,.32,.016,deep],
        [s*.181,.134,.291,.014,deep],[s*.221,.122,.265,.003,deep]
      ]),elsa?0x91654d:0x995e59);
      if(!elsa)for(let j=0;j<3;j++)
        add(tiny,0xb45c3e,s*(.152+.024*j),-.113-.014*(j%2),.303-.016*j,.006,.006,.005);
    }
    add(pearl,cheek,0,-.102,.333,.031,.025,.023);
    add(sweep(6,[[-.071,-.17,.301,.004,0xc04657],[-.034,-.185,.308,.012,0xb22a48],
      [.014,-.189,.31,.014,0xbb264e],[.055,-.176,.306,.008,0xc82a51],[.072,-.159,.302,.002,0xd05152]]),0xffffff);
    if(elsa) {
      // Platinum quiff gathered into the side braid.
      for(let k=-2;k<=2;k++) {
        const x=k*.126, d=Math.abs(k), c=k%2?base:light;
        add(sweep(9,[
          [x*.84,.223-.034*d,.235-.041*d,.045,deep],
          [x-.044,.26-.047*d,.242-.038*d,.089,base],
          [x-.048,.321-.04*d,.22-.04*d,.103,c],
          [x-.011,.366-.035*d,.176-.046*d,.109,c],
          [x+.031,.389-.034*d,.091-.021*d,.103,c],
          [x+.043,.38-.039*d,-.031,.101,c],
          [x+.016,.311-.038*d,-.223+.021*d,.093,base],
          [x*.69,.15,-.347+.033*d,.074,deep],[.071,-.163,-.323,.035,base]
        ]),0xffffff);
      }
    } else {
      // Copper fringe with an off-centre part.
      for(let k=0;k<3;k++){
        const c=k===1?light:base;
        add(sweep(8,[
          [.19,.301,.118-k*.072,.054,base],[.088,.31+k*.036,.209-k*.094,.098,c],
          [-.052,.25+k*.067,.28-k*.094,.085,c],[-.199,.194+k*.066,.235-k*.061,.084,c],
          [-.315,.12+k*.046,.146-k*.05,.063,base],[-.36,-.031,.055,.023,deep]
        ]),0xffffff);
      }
      add(sweep(8,[[.116,.343,.103,.067,light],[.237,.257,.198,.089,base],
        [.310,.136,.148,.071,base],[.362,-.024,.076,.027,deep]]),0xffffff);
    }
  });
}

function braid(parent,s,hair,elsa) {
  const b=joint(parent,s>0?'BraidL':'BraidR',.239*s,.58,.02);
  const [base,light,deep]=hair;
  part(b,({add})=>{
    add(oval,base,0,.058,-.056,.086,.18,.098,-.52);
    add(oval,base,0,-.036,.049,.075,.103,.092,-.67);
    for(let i=0;i<7;i++) {
      const w=(elsa?.082:.062)*(1-.065*i);
      const side=i%2?1:-1;
      add(pearl,side>0?light:base,side*w*.32-.011*s*i,-.089-i*.058,
        .123+Math.min(i,2)*.046,w*.95,w*1.42,w,-.25,0,side*.58);
    }
    add(pearl,elsa?0x52c6ed:berry,-.071*s,-.483,.223,.042,.03,.044);
    add(pearl,deep,-.092*s,-.55,.225,.043,.076,.039,0,0,-s*.26);
  });
  return b;
}

function dress(body,elsa) {
  const top=elsa?0x20bbd6:0x222239;
  part(body,({add})=>{
    add(rings(16,[
      [.062,.184,.139,0,top],[.182,.158,.117,0,top],[.391,.239,.182,.011,top],
      [.492,.227,.139,0,elsa?ice:0x73ceda],[.53,.096,.089,0,elsa?porcelain:berry],
      [.66,.086,.084,0,elsa?porcelain:skin]
    ]),0xffffff);
    add(rings(16,[[.117,.191,.14,0,0xffffff],[.157,.177,.136,0,0xffffff]]),elsa?ice:gold);
    if(!elsa){
      add(rings(18,[[.337,.348,.201,0,0x831651],[.37,.344,.207,0,berry],
        [.469,.293,.174,0,0xc32584],[.558,.135,.10,0,berry],[.586,.118,.103,0,berry]]),0xffffff);
      add(pearl,gold,0,.422,.192,.046,.047,.019);
      add(tiny,0x25bbc3,0,.422,.208,.023,.026,.012);
    }
    for(const s of [-1,1]){
      add(pearl,elsa?snow:0x368055,.045*s,.245,.149,.019,.065,.013,0,0,.65*s);
      add(tiny,elsa?snow:0xff75a9,.087*s,.302,.154,.026,.026,.016);
    }
  });
  const skirt=joint(body,'Hem',0,.13,0);
  part(skirt,({add})=>{
    const hem=elsa?0x079ac9:0x1a3b86;
    const c=elsa?0x35c9eb:blue;
    add(rings(24,[
      [-.787,.014,.018,-.058,hem],[-.778,.393,.366,-.057,hem],
      [-.743,.389,.36,-.057,elsa?ice:0x4782c0],[-.718,.383,.352,-.055,hem],
      [-.453,.299,.287,-.037,c],[-.204,.23,.193,-.018,c],[.01,.171,.138,0,c]
    ],.05),0xffffff);
    for(let j=0;j<7;j++){
      const a=j*.784;
      if (j===4)continue;
      const x=sin(a),z=cos(a);
      add(pearl,elsa?ice:0x3c9eb7,x*.357,-.603,z*.335-.047,.017,.081,.019,0,a);
      add(tiny,elsa?snow:0xf7639c,x*.338,-.537,z*.314-.043,.032,.039,.03);
      if(elsa)add(tiny,snow,x*.339,-.565,z*.321-.045,.055,.014,.026,0,a);
    }
  });
  // Narrow at the shoulders, widening aft. The train is separate from the legs.
  const cape=joint(body,'Train',0,.449,-.068);
  part(cape,({add})=>{
    const c=elsa?0x98e6ff:berry;
    add(rings(20,[
      [-1.197,.014,.013,-.571,c],[-1.169,.445,.136,-.576,elsa?0xc3f7ff:0x700c4a],
      [-1.122,.441,.134,-.547,c],[-.769,.382,.114,-.355,c],
      [-.34,.314,.098,-.186,c],[.026,.23,.074,-.056,elsa?0x52c7ed:0x911756]
    ],.04),0xffffff);
  });
  return {cape,skirt};
}

export function createSister(id) {
  const elsa=id==='elsa', hair=colors[id];
  const root=new Group(), body=joint(root,'Waist',0,.82),head=joint(body,'Head',0,.924,.02);
  face(head,elsa,hair);
  const {cape,skirt}=dress(body,elsa);
  const braids=[braid(body,1,hair,elsa)];
  if(!elsa)braids.push(braid(body,-1,hair,elsa));
  const limbs=[];
  for(const s of [-1,1]){
    const side=s>0?'L':'R', sleeve=elsa?0x86e0fc:0x66c9d3, shoe=elsa?0x4eadd9:ink;
    const arm=joint(body,side+'Arm',s*.232,.433,0);
    part(arm,({add})=>{
      add(sweep(8,[[0,.03,0,.034,sleeve],[s*.038,-.037,0,.077,sleeve],
        [s*.087,-.233,-.015,.06,sleeve],[s*.101,-.437,.078,.043,sleeve]]),0xffffff);
      add(pearl,elsa?porcelain:skin,s*.103,-.486,.102,.05,.084,.045,-.43);
    });
    const boot=joint(root,side+'Boot',s*.112,0,0);
    const leg=joint(root,side+'Leg',s*.112,0,0);
    if(s<0)part(leg,({add})=>add(oval,elsa?porcelain:ink,0,-.5,0,.063,.7,.067));
    else leg.add(limbs[0].leg.children[0].clone());
    if(s<0)part(boot,({add})=>{
      add(oval,shoe,0,.065,.039,.092,.069,.146);
      if(!elsa)add(pearl,gold,0,.108,.085,.018,.021,.015);
    });
    else boot.add(limbs[0].boot.children[0].clone());
    limbs.push({s,arm,boot,leg});
  }
  function walk(t) {
    const a=tau*t;
    body.position.set(.021*sin(a),.82+.021*(1-cos(2*a)),0);
    body.rotation.set(.023,-.049*cos(a),-.021*sin(a));
    head.rotation.set(-.19+.022*sin(2*a),.076*sin(a/2),.031*cos(a/2),'YXZ');
    skirt.rotation.set(.025+.014*cos(a*2),.082*cos(a),.038*sin(a-.32));
    cape.rotation.set(.045+.037*sin(2*a-.8),.072*sin(a-.5),.043*sin(a-.33));
    for(const [i,b] of braids.entries())
      b.rotation.set(-.026+.053*cos(a+.5*i),.076*sin(a),.105*sin(a-.62+i));
    for(const {s,arm,boot,leg} of limbs){
      step(boot,t+(s>0?.5:0),.87,.071);
      leg.position.y=.368;
      const dy=leg.position.y-boot.position.y-.054;
      leg.rotation.x=-Math.atan2(boot.position.z,dy);
      leg.scale.y=Math.hypot(dy,boot.position.z);
      arm.rotation.set(.505*s*cos(a-.17)-.15,0,s*(.033+.049*sin(a)**2));
    }
  }
  walk(0);
  return {root,body,head,walk};
}
