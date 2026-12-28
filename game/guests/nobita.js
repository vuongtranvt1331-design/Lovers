import * as T from 'three';
import { part } from '../characters.js';

const {PI,abs,cos,sin,sqrt,atan2,acos,hypot,exp,min,max}=Math;
const tau=PI*2, signed=(n,p)=>Math.sign(n)*abs(n)**p;
const sides=[-1,1], clamp=t=>min(1,max(0,t));
const skin=0xffc793, rose=0xf49873, ink=0x251f26, hair=0x201f28;
const navy=0x334988, yellow=0xffdb2e, white=0xfffdf7, blue=0x5bbce5;
const A=.408,B=.415, stride=.78*1.2;

function joint(p,name,x=0,y=0,z=0){
  const n=new T.Group();n.name='Nobita_'+name;
  n.position.set(x,y,z);p.add(n);return n;
}

// Closed rings share their first and last edge. A ring may close to a point.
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

// Row: height, width radius, depth radius, forward offset.
function shape(rows,n=8,p=1){
  return grid(n,rows.length-1,(a,v,j)=>{
    const [y,w,d,z=0]=rows[j];
    return [w*signed(sin(a),p),y,z+d*signed(cos(a),p)];
  });
}

function profile(y){
  const r=max(1e-8,1-abs(y/.302)**2.25)**(1/2.25);
  return [.281*r*(1-.064*exp(-(((y+.238)/.063)**2))),.259*r,.007+.047*exp(-(((y+.205)/.123)**2))];
}
function skinZ(x,y){
  const [w,d,z]=profile(y);
  return z+d*max(0,1-abs(x/w)**2.25)**(1/2.25);
}

// The glasses, pupils, hair and mouth move with the head in a single draw.
function makeFace(head,bead){
  part(head,({add})=>{
    add(grid(20,13,(a,v)=>{
      const y=.301999*sin((v-.5)*PI),[w,d,z]=profile(y);
      return [signed(sin(a),.889)*w,y,z+signed(cos(a),.889)*d];
    }),skin);
    add(grid(20,7,(a,v,j)=>{
      const c=cos(a),p=clamp((c-.28)/.305),q=clamp((c+.40)/.7);
      const lo=-.192+.212*q*q*(3-2*q)+.207*p*p*(3-2*p)+.012*sin(a*3+.5)*p;
      const u=max(0,(j-1)/6),y=lo+(.301995-lo)*sin(u*PI*.5);
      const [w,d,z]=profile(y),pad=j===0?-.01:.021;
      return [signed(sin(a),.889)*w*(1+pad/.281),y+(j===0?.008:pad*u),z-.006+signed(cos(a),.889)*d*(1+pad/.259)];
    }),hair);
    // A diamond cross-section follows the temples and eyebrows.
    function line(points,r){
      const frames=points.map((p,i)=>{
        const a=points[max(0,i-1)],b=points[min(i+1,points.length-1)];
        const dir=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
        const across=new T.Vector3(-dir.z,0,dir.x).normalize();
        const up=new T.Vector3().crossVectors(dir,across);
        return [new T.Vector3(...p),across,up];
      });
      add(grid(4,points.length-1,(a,v,i)=>{
        const [p,x,y]=frames[i];
        return p.clone().addScaledVector(x,r*cos(a)).addScaledVector(y,r*sin(a)).toArray();
      }),ink);
    }
    const iris=new T.SphereGeometry(1,8,5);
    const glasses=new T.TorusGeometry(1,.083,4,16);
    for(const s of sides){
      add(bead,skin,s*.280,-.078,.003,.058,.078,.048,-.15,0,-.2*s);
      add(bead,rose,s*.293,-.075,.032,.032,.045,.017,0,s*.28,-.2*s);
      add(bead,hair,s*.266,.062,.093,.023,.10,.043,.105,.32*s,.11*s);
      const x=s*.124;
      // The rear of each lens is buried in the face.
      add(grid(16,4,(a,u)=>{
        const radius=cos(u*PI/2),dx=radius*cos(a);
        return [x+.122*dx,.055+.134*radius*sin(a),.255-.028*s*dx+.070*sin(u*PI/2)];
      }),white);
      add(glasses,ink,x,.055,.255,.125,.134,.126,0,.226*s);
      add(iris,0x1d1821,s*.086,.048,.327,.028,.046,.011,0,-s*.08);
      add(bead,white,s*.086-.006,.064,.337,.009,.011,.005);
      line([[s*.245,.037,.226],[s*.284,.016,.086],[s*.294,-.035,-.03]],.009);
      line([[.055,.196],[.11,.213],[.149,.21],[.195,.187]].map(([x,y])=>[x*s,y,skinZ(x,y)+.004]),.009);
    }
    add(bead,ink,0,.018,.286,.024,.009,.009);
    add(iris,0xffb479,0,-.058,.277,.032,.029,.033);
    // Thin smile patches follow the jaw without adding interior mouth geometry.
    function smile(color,width,y,upper,lower,lift){
      add(grid(16,2,(a,v)=>{
        const x=width*cos(a)*(1-v),h=y+(sin(a)>0?upper:lower)*sin(a)*(1-v);
        return [x,h,skinZ(x,h)+lift];
      }),color);
    }
    smile(0x672127,.126,-.15,.011,.098,.005);
    smile(0xff756e,.084,-.209,.028,.029,.012);
    smile(0xffead3,.061,-.15,.002,.009,.012);
  }).receiveShadow=true;
}

function makeShirt(chest){
  part(chest,({add})=>{
    add(shape([[.45,.086,.072],[.57,.077,.062]]),skin);
    add(shape([
      [.087,.016,.018],[.09,.181,.130],[.103,.194,.134],[.23,.17,.122],
      [.36,.175,.118],[.45,.151,.105],[.49,.089,.082],[.496,.019,.009]
    ],10,.89),yellow);
    add(shape([[.465,.123,.103],[.502,.103,.093],[.52,.078,.071]]),white);
    for(const s of sides){
      const fold=grid(6,3,(a,v)=>{
        const radius=1-v*v;
        const x=s*(.057+.051*v+.057*radius*signed(sin(a),.55));
        const z=.099+.017*sin(v*PI)+.017*v+.014*radius*signed(cos(a),.58)-.033*(abs(x)/.13)**3;
        return [x,.509-.168*v,z];
      });
      if(s===1){fold.index.array.reverse();fold.computeVertexNormals()}
      add(fold,white);
    }
  }).receiveShadow=true;
}

// Mirror the forearms and reuse the same buffers on both sides.
function limbMeshes(bead){
  const paint={
    shoulder({add}){
      add(shape([[-.353,.007,.008],[-.315,.056,.056],[-.285,.061,.058],[-.15,.065,.061]],6),skin);
      add(shape([[-.207,.059,.061],[-.208,.086,.089],[-.063,.086,.091],[.022,.068,.071],[.054,.007,.012]]),yellow);
    },
    elbow({add}){
      add(shape([[-.335,.047,.045],[-.249,.053,.05],[-.097,.064,.063],[-.006,.059,.058],[.041,.041,.039],[.055,.003,.004]],6),skin);
      add(shape([[-.469,0,0],[-.454,.031,.075],[-.377,.049,.088],[-.305,.049,.075],[-.264,.053,.049]],8,.88),skin,0,0,0,1,1,1,0,.4);
      add(bead,skin,.004,-.353,.083,.032,.062,.039,-.58);
    },
    thigh({add}){
      add(shape([[-.471,.004,.004],[-.438,.053,.055],[-.402,.066,.069],[-.324,.064,.063],[-.13,.073,.074]]),skin);
      add(shape([[-.172,.06,.072],[-.172,.092,.118],[-.045,.099,.122],[.046,.093,.118],[.076,.006,.006]],8,.84),navy);
    },
    shin({add}){
      add(shape([[-.102,.062,.06],[-.009,.066,.065],[.033,.054,.057],[.06,.005,.005]]),skin);
      add(shape([[-.421,.053,.051],[-.34,.063,.063],[-.07,.072,.072],[-.061,.058,.057]]),white);
    },
    shoe({add}){
      add(shape([[-.149,.002,.003,.061],[-.149,.097,.166,.061],[-.124,.111,.193,.067],[-.115,.108,.187,.067]],10,.856),white);
      add(shape([[-.12,.11,.192,.067],[-.10,.112,.195,.066],[-.051,.104,.178,.055],[.016,.081,.101,.004],[.023,.059,.058]],10,.856),blue);
      add(bead,white,0,.017,.07,.069,.057,.085,.49);
    }
  };
  const cache={};
  return (node,key)=>{
    if(!cache[key]){
      cache[key]=part(node,paint[key]);
      cache[key].receiveShadow=true;
      return cache[key];
    }
    const mesh=cache[key].clone();
    node.add(mesh);
    return mesh;
  };
}
function limbs(hips,chest,s,dress){
  const n=s<0?'R':'L';
  const shoulder=joint(chest,n+'Shoulder',s*.161,.416,-.003);
  const elbow=joint(shoulder,n+'Elbow',0,-.295);
  const thigh=joint(hips,n+'Thigh',s*.095);
  const shin=joint(thigh,n+'Shin',0,-A);
  const ankle=joint(shin,n+'Shoe',0,-B);
  dress(shoulder,'shoulder');
  dress(elbow,'elbow').scale.x=s;
  dress(thigh,'thigh');
  dress(shin,'shin');
  dress(ankle,'shoe');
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
  };
}
export function createNobita(addHat){
  const root=new T.Group();root.name='Nobita';
  const hips=joint(root,'Hips'),chest=joint(hips,'Chest'),head=joint(chest,'Head',0,.823,.002);
  part(hips,({add})=>add(shape([
    [-.082,.012,.016],[-.034,.165,.104],[.018,.188,.115],[.107,.179,.123],[.119,.167,.113]
  ],10,.876),navy)).receiveShadow=true;
  const bead=new T.SphereGeometry(1,6,4);
  makeShirt(chest);
  makeFace(head,bead);
  const meshes=limbMeshes(bead);
  const left=limbs(hips,chest,-1,meshes),right=limbs(hips,chest,1,meshes);
  addHat(head,'nobita');
  function pose(t,motion=1){
    const m=+motion;
    const phase=t/1.2-Math.floor(t/1.2),a=tau*phase;
    const h=.967-m*(.027+.019*cos(2*a-.49));
    hips.position.set(.016*m*sin(a-.49),h+.00155,0);
    chest.rotation.set(.027*m,-.081*m*cos(a),-.027*m*sin(a));
    head.rotation.set(-.106-.079*m+.018*m*cos(a*2),.112*m*cos(a)+.114*m*sin(a+.65),.026*m*cos(a-.31));
    left(phase,h,m);right(phase,h,m);
  }
  pose(0,0);
  return {root,head,pose};
}
