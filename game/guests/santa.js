import * as T from 'three';
import { part } from '../characters.js';

const { PI, sin, cos } = Math;
const red=0xdc2534, berry=0x9e2031, cream=0xfff6df, white=0xfffcf4;
const leather=0x352736, ink=0x2b1c27, gold=0xffbf35, skin=0xffbc89, mitten=0x176654;

// Cross-sections of the coat, folded cap and boots. +Z is the walking direction.
function shell(n, rows) {
  const xyz=[], faces=[];
  for (const [j,[y,xr,zr,x=0,z=0,tilt=0]] of rows.entries()) {
    for (let i=0;i<n;i++) {
      const a=i*2*PI/n;
      xyz.push(x+xr*sin(a)*cos(tilt),y+xr*sin(a)*sin(tilt),z+zr*cos(a));
      if (!j) continue;
      const k=j*n+i, b=j*n+(i+1)%n;
      faces.push(k-n,b-n,k,b-n,b,k);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

export function createSanta() {
  const root=new T.Group();
  const puff=new T.SphereGeometry(1,9,6);
  const dot=new T.SphereGeometry(1,7,4);
  const joint=(parent,name,x,y,z)=>{
    const g=new T.Group();
    g.name='Santa_'+name;
    parent.add(g);
    g.position.set(x,y,z);
    return g;
  };
  const body=joint(root,'Body',0,.7,0);
  const head=joint(body,'Head',0,.81,.025);
  const sack=joint(body,'Sack',-.09,.40,-.29);
  const hand=joint(body,'Wave',.313,.389,0);
  const bobble=joint(head,'Pom',-.46,.286,-.109);
  const torso=part(body,({add,box,line})=>{
    add(shell(18,[
      [.396,.01,.01],[.427,.36,.33],[.52,.424,.37],[.69,.435,.399,0,.022],
      [.86,.422,.39,0,.027],[1.02,.374,.313],[1.13,.325,.262],
      [1.22,.164,.18],[1.235,.01,.01]
    ]),red);
    add(shell(18,[[.421,.37,.35],[.428,.422,.387],[.48,.444,.405],[.524,.415,.38]]),cream);
    add(shell(18,[[.664,.439,.404,0,.023],[.679,.449,.411,0,.022],[.79,.446,.411,0,.026],[.8,.43,.4,0,.025]]),leather);
    box(gold,0,.734,.44,.212,.149,.041);
    box(leather,0,.734,.465,.131,.078,.018);
    box(gold,.054,.734,.478,.084,.022,.011);
    add(dot,gold,0,.888,.417,.032,.032,.023);
    // The right elbow bends towards the hand holding the strap.
    add(puff,red,-.395,1.018,0,.152,.226,.155,.12,0,-.56);
    add(puff,red,-.461,.919,.104,.124,.125,.175,-.42);
    line(0x784634,.042,[[-.25,1.025,-.415],[-.36,1.19,-.09],[-.40,1.12,.153],[-.401,1.027,.24]]);
    add(puff,cream,-.45,.966,.221,.145,.086,.147,.99,0,-.28);
    add(puff,mitten,-.405,1.061,.289,.119,.129,.099,-.21);
    add(dot,mitten,-.331,1.052,.342,.055,.074,.052);
  });
  torso.position.y=-.7;
  part(hand,({add})=>{
    add(puff,red,0,-.125,0,.145,.245,.146);
    add(puff,cream,0,-.306,0,.147,.083,.141);
    add(puff,mitten,0,-.433,0,.113,.143,.104);
    add(dot,mitten,-.087,-.415,.051,.06,.08,.058,0,0,-.39);
  });
  part(sack,({add,box})=>{
    add(shell(13,[
      [-.616,.01,.01],[-.584,.224,.184],[-.482,.335,.263],[-.258,.374,.292],
      [-.073,.322,.262],[.096,.203,.18],[.165,.237,.203],[.197,.156,.133]
    ]),0x98502c,0,0,-.173,1,1,1,-.27);
    add(puff,gold,0,.09,-.20,.228,.044,.193,-.27);
    for (const s of [-1,1]) {
      const x=.13*s, y=s>0?.232:.295;
      const paper=s>0?0xf14a51:0x1fa582;
      box(paper,x,y,-.26,.23,.31,.231,-.22,0,-s*.21);
      box(gold,x,y,-.26,.048,.322,.239,-.22,0,-s*.21);
      box(gold,x,y,-.26,.24,.049,.24,-.22,0,-s*.21);
    }
  });
  part(head,({add})=>{
    add(new T.SphereGeometry(1,16,10),skin,0,0,0,.394,.359,.347);
    add(puff,cream,0,-.065,-.095,.43,.343,.313);
    // Sculpt the beard as overlapping curls with a separate split moustache.
    add(puff,cream,0,-.226,.171,.38,.249,.231);
    for(const s of [-1,1]) {
      add(puff,skin,s*.373,-.009,.043,.071,.09,.07);
      add(puff,white,s*.335,.041,.077,.071,.138,.105,0,0,s*.24);
      add(puff,cream,s*.291,-.133,.186,.119,.172,.126,0,0,-s*.32);
      add(puff,white,s*.245,-.257,.231,.114,.135,.119);
      add(puff,white,s*.14,-.338,.244,.125,.136,.125);
      add(dot,0xfc7e6b,s*.213,-.061,.294,.076,.045,.026,0,s*.59);
      add(puff,ink,s*.143,.031,.322,.037,.054,.026,0,s*.37);
      add(dot,white,s*.143-.006,.047,.346,.011,.013,.008);
      add(puff,white,s*.153,.118,.303,.081,.032,.038,0,s*.38,-s*.18);
      add(puff,white,s*.107,-.129,.36,.145,.069,.065,0,s*.23,-s*.26);
    }
    add(puff,white,0,-.394,.249,.13,.113,.117);
    add(puff,0x772633,0,-.192,.394,.065,.043,.029);
    add(puff,0xff9070,0,-.068,.362,.093,.076,.085);
    add(shell(18,[
      [.187,.404,.367],[.263,.399,.357,-.019,-.012,.06],[.343,.327,.308,-.055,-.025,.244],
      [.383,.265,.26,-.108,-.038,.54],[.394,.201,.204,-.185,-.053,.96],
      [.404,.157,.164,-.261,-.071,1.39],[.395,.135,.127,-.337,-.09,1.85],
      [.351,.098,.092,-.399,-.097,2.35],[.282,.064,.068,-.454,-.105,2.79],
      [.219,.016,.017,-.47,-.113,3]
    ]),red);
    add(shell(20,[
      [.147,.373,.344],[.146,.415,.38],[.178,.443,.403],[.224,.438,.403],
      [.254,.415,.382],[.257,.364,.329]
    ]),white,0,0,0,1,1,1,0,0,.043);
  });
  part(bobble,({add})=>add(puff,white,-.045,-.067,-.024,.123,.126,.124));
  const legs=[];
  for(const s of [-1,1]){
    const side=s>0?'L':'R';
    const boot=joint(root,side+'Boot',s*.176,0,0);
    const leg=joint(root,side+'Leg',s*.176,0,0);
    if (legs.length) {
      boot.add(legs[0].boot.children[0].clone());
      leg.add(legs[0].leg.children[0].clone());
    } else {
      part(leg,({add})=>add(puff,berry,0,-.5,0,.142,.74,.137));
      part(boot,({add})=>{
        add(shell(12,[
          [0,.01,.01],[.008,.129,.195,0,.044],[.029,.146,.221,0,.057],[.064,.145,.213,0,.055],
          [.079,.124,.18,0,.051],[.082,.01,.01]
        ]),ink);
        add(puff,leather,0,.104,.063,.149,.103,.218);
        add(puff,leather,0,.18,-.012,.132,.152,.128);
        add(puff,0x5a3741,0,.253,0,.148,.054,.151);
      });
    }
    legs.push({s,boot,leg});
  }

  function walk(t) {
    const a=2*PI*t, sway=sin(a), bounce=.019*(1-cos(2*a));
    const wave=Math.max(0, -cos(a/4))**2;
    body.position.set(.031*sway,.7+bounce,0);
    body.rotation.set(.047+.016*sin(2*a),.079*cos(a),-.023*sway);
    head.rotation.set(-.312+.024*sin(2*a-.71)-.07*wave,.079*sin(a/2),.035*sway,'YXZ');
    hand.rotation.set(-.27-.44*cos(a)*(1-wave),0,.29+wave*(2.09+.31*sin(2*a)));
    sack.rotation.set(.034*sin(2*a-.65),-.084*cos(a),-.061*sin(a-.46));
    bobble.rotation.z=.29*sin(2*a-.92);
    for (const {s,boot,leg} of legs) {
      const step=t+(s>0?.5:0), u=step-Math.floor(step);
      const swing=Math.max(0,(u-.55)/.45);
      const stride=.92*(.275-u+swing*swing*(3-2*swing));
      const lift=sin(PI*swing)**2;
      boot.position.set(s*.176,.119*lift,stride);
      boot.rotation.set(.246*lift*cos(PI*swing),s*.069,0);
      const height=.563+bounce;
      leg.position.y=height;
      leg.rotation.x=-Math.atan2(stride,height-.2-boot.position.y);
      leg.scale.y=Math.hypot(stride,height-.2-boot.position.y);
    }
  }
  walk(0);
  return {root,body,head,walk};
}
