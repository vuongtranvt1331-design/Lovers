import * as T from 'three';
import { section } from './bonsai.js';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';

const {sin, cos, PI} = Math;
const tau = 2 * PI;
const wood = 0xa65c3b, maple = 0xe29958, ivory = 0xffefce, gold = 0xffc644;
const ball = new T.IcosahedronGeometry(1, 0);
const cloud = new T.IcosahedronGeometry(1, 1);
const plank = new RoundedBoxGeometry(1, 1, 1, 1, .12);
const rod = new T.CylinderGeometry(1,1,1,10);
const water = new T.CylinderGeometry(1,1,1,36);
const sides = [-1,1];

// The central pot remains unobstructed. Each addition is baked to one draw
// and retained across previews, including when the tree goes back a stage.
export function createGardenMilestones(root, texture) {
  const levels = [];
  let current;
  function unlock(level, node, name) {
    node.name = name;
    node.userData.dynamic = true;
    levels.push({level, node});
    return node;
  }
  const daisies = section(root);
  for (const sign of sides) {
    for (let i = 0; i < 13; i++) {
      const x = sign * (1.93 + i*.18 + .36*cos(i*2.1)), z = 2.06+i*.25+.38*sin(i*2);
      const h = .17 + .059*sin(i);
      daisies.add(ball, 0x59995f,x,.067,z,.231,.117,.143,0,i);
      for(let j=0; j<5; j++) {
        const a = j*tau/5;
        daisies.add(ball, i%3 ? ivory : 0xf8919a, x+.105*cos(a),h,z+.105*sin(a),.086,.064,.086);
      }
      daisies.add(ball,gold,x,h+.027,z,.083,.077,.083);
    }
  }
  unlock(2,daisies.finish(),'Meadow');
  const fence = section(root);
  for (const sign of sides) {
    for (let j=0;j<7;j++) {
      const x = sign*(1.65+j*.388);
      fence.add(plank, j%2 ? ivory : 0xfce1b5,x,.41,-5.12,.335,.87,.104);
      fence.add(ball, maple,x,.67,-5.052,.038,.038,.019);
    }
    for(const y of [.22,.61]) fence.add(plank, maple, sign*2.815,y,-5.21,2.89,.134,.131);
  }
  unlock(3, fence.finish(),'Picket fence');
  // A single instanced pass for two wings per butterfly, replaced by fireflies after dark.
  const wings = new T.InstancedMesh(cloud, new T.MeshLambertMaterial(),12);
  const lights = new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    color:0xffeb83,map:texture,transparent:true,depthWrite:false,blending:T.AdditiveBlending
  }),6);
  for(let i=0;i<wings.count;i++) wings.setColorAt(i,new T.Color([0xffbc3a,0xff918f,0xfff3be][Math.floor(i/2)%3]));
  const stamp = new T.Object3D();
  for (const node of [wings,lights]) {
    node.name = node===wings ? 'Butterflies' : 'Fireflies';
    node.userData.dynamic=true;
    node.frustumCulled=false;
    root.add(node);
  }
  const pond=section(root);
  pond.add(water,0x488e81,0,.012,4.29,1.963,.045,1.1);
  pond.add(water,0x55bfc0,0,.038,4.29,1.822,.032,1.052);
  pond.add(water,0x84dbd1,-.18,.062,4.19,1.52,.021,.873);
  for(let i=0;i<27;i++) {
    const a=tau*i/27;
    pond.add(cloud,[0xe6d6b8,0xc1afa2,0x95b695][i%3],1.887*cos(a),.09,4.29+1.039*sin(a),.249,.163,.192,0,-a);
  }
  for(const sign of sides) {
    const x=sign*1.217,z=4.32+sign*.25;
    pond.add(rod,0x479b72,x,.086,z,.326,.025,.269);
    pond.add(rod,0x85b951,x-sign*.335,.087,z+.146,.197,.018,.212);
    for(let i=0;i<6;i++) pond.add(cloud,0xff9fba,x+.106*cos(i),.19,z+.106*sin(i),.085,.123,.086);
    pond.add(ball,gold,x,.233,z,.092,.116,.106);
  }
  unlock(5,pond.finish(),'Lotus pond');
  const fish=section(root);
  fish.add(cloud,0xfa774c,0,0,0,.235,.059,.113);
  fish.add(ball,ivory,-.229,0,0,.099,.042,.124);
  fish.add(cloud,ivory,.046,.027,0,.061,.043,.115);
  const koi=unlock(5,fish.finish(),'Koi');

  const support=section(root,3.12,0,-3.59), bench=section(root,3.12,2.24,-3.59);
  for (const sign of sides) {
    for (const front of sides) support.add(rod,wood,sign*1.17,1.135,front*.39,.093,2.42,.093,-front*.335);
    bench.add(rod,maple,sign*.898,-.818,0,.033,1.7,.033);
    bench.add(plank,sign===-1?0xff968a:0x7fbfa9,sign*.413,-1.637,.018,.78,.15,.638);
    bench.add(plank,ivory,sign*.413,-1.436,-.263,.786,.379,.134,-.178);
  }
  support.add(rod,maple,0,2.24,0,.123,2.964,.123,0,0,PI/2);
  bench.add(plank,wood,0,-1.752,0,2.029,.129,.701);
  unlock(6,support.finish(),'Swing frame');
  const swing=unlock(6,bench.finish(),'Swing seat');
  const garland=section(root);
  for (const sign of sides) {
    garland.add(rod,wood,sign*2.82,1.32,5.02,.058,2.64,.058);
    garland.add(cloud,gold,sign*2.82,2.677,5.02,.12,.141,.12);
  }
  garland.branch(wood,[[-2.82,2.597,5.02],[0,2.013,5.02],[2.82,2.597,5.02]],.021);
  const bokeh=new T.InstancedMesh(new T.PlaneGeometry(),lights.material.clone(),11);
  bokeh.frustumCulled=false;
  for (let i=-5;i<=5;i++) {
    const x=i*.498,y=1.84+.58*(x/2.82)**2;
    garland.add(rod,wood,x,y+.144,5.02,.043,.135,.043);
    garland.add(cloud,i%2 ? 0xffda6c : ivory,x,y,5.02,.106,.123,.106);
    stamp.position.set(x,y,5.122);
    stamp.scale.setScalar(1.51);
    stamp.rotation.x=-.67;
    stamp.updateMatrix();
    bokeh.setMatrixAt(i+5,stamp.matrix);
  }
  root.add(bokeh);
  unlock(7,garland.finish(),'Festoon');
  unlock(7,bokeh,'Festoon lights');
  const grove=section(root);
  for(const sign of sides) {
    const x=5.14*sign;
    grove.add(rod,wood,x,1.244,-5.71,.207,2.836,.207);
    for(let i=0;i<5;i++) {
      const a=i*1.257;
      grove.add(cloud,[0xe98483,0xf5939a,0xf7a999][i%3],x+cos(a),2.828+.24*cos(a),-5.7+sin(a),1.257,1.051,1.044);
    }
    grove.add(cloud,0xffb5b0,x,3.795,-5.72,1.486,1.169,1.401);
    for(let i=0;i<21;i++) {
      const y=2.11+i*.126;
      grove.add(ball,ivory,x+1.73*sin(i*2.41)*sin(y-1.75),y,-4.176+.29*cos(i),.12,.116,.111);
    }
  }
  unlock(8,grove.finish(),'Cherry grove');
  const arch=section(root);
  arch.branch(maple,[[-1.44,0,-5.291],[-1.44,2.44,-5.291],[0,3.63,-5.291],[1.44,2.44,-5.291],[1.44,0,-5.291]],.117);
  for(let j=0;j<=17;j++) {
    const a=j*PI/17,x=1.53*cos(a),y=2.24+1.432*sin(a);
    arch.add(cloud,0x519566,x,y,-5.28,.285,.275,.286);
    arch.add(cloud,j%2 ? ivory:gold,x,y+.071,-5.037,.16,.188,.151);
  }
  unlock(9,arch.finish(),'Blossom arch');

  function setStage(stage) {
    current = T.MathUtils.clamp(Math.trunc(stage)||1,1,9);
    for(const {node, level} of levels) node.visible=current>=level;
    wings.visible=lights.visible=false;
  }
  function update(t,night) {
    if (current<4) return;
    wings.visible=!night;
    lights.visible=night;
    for(let i=0;i<6;i++) {
      const a=i*2.39+t*.53;
      stamp.position.set(3.16*cos(a),1.32+.68*sin(a*3+i),2.287*sin(a)+.73);
      if (night) {
        stamp.scale.setScalar(.891+.42*sin(t*2.83+i));
        stamp.rotation.set(-.67,0,0);
        stamp.updateMatrix();
        lights.setMatrixAt(i,stamp.matrix);
      } else {
        for (const sign of sides) {
          stamp.rotation.set(.24,-a,sign*(.605+.424*sin(t*13+i)),'YXZ');
          stamp.scale.set(.136,.033,.111);
          stamp.position.x+=sign*.081;
          stamp.updateMatrix();
          wings.setMatrixAt(i*2+Number(sign>0),stamp.matrix);
          stamp.position.x-=sign*.081;
        }
      }
    }
    (night?lights:wings).instanceMatrix.needsUpdate=true;
    if (current>=5) {
      koi.position.set(.759*sin(t),.102,4.29-.416*cos(t));
      koi.rotation.y=-Math.atan2(.416*sin(t),.759*cos(t));
    }
    if (current>=6) swing.rotation.x=.154*sin(1.52*t);
    if (current>=7) bokeh.material.opacity=night ? .91+.085*sin(t*1.261) : .11;
  }
  setStage(1);
  return {setStage,update};
}
