import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {VRMLoaderPlugin,VRMUtils} from '@pixiv/three-vrm';
import {EXPRESSIONS,resolveMorphs,validateGLB} from './core.js';
const bounded=v=>Number.isFinite(v)?Math.max(0,Math.min(1,v)):0;
export function inspectGLB(bytes){
 validateGLB(bytes);const a=bytes instanceof ArrayBuffer?new Uint8Array(bytes):bytes;
 const v=new DataView(a.buffer,a.byteOffset,a.byteLength);
 const info=JSON.parse(new TextDecoder().decode(a.subarray(20,20+v.getUint32(12,true))));
 if(info.asset?.version!=='2.0')throw new Error('GLB asset version 2.0 required');
 for(const resource of [...(info.images??[]),...(info.buffers??[])])if(resource.uri&&!resource.uri.startsWith('data:'))throw new Error('External resources not permitted; export a self-contained model.');
 return info;
}
export function createMorphDriver(scene){
 const mappings=[];const names=new Set();
 scene.traverse(o=>{if(!o.morphTargetDictionary||!o.morphTargetInfluences)return;const channels=resolveMorphs(o.morphTargetDictionary);for(const [key,indices] of Object.entries(channels)){const valid=indices.filter(i=>i<o.morphTargetInfluences.length);if(valid.length){names.add(key);mappings.push([o,key,valid]);}}});
 return {capabilities:[...names],apply(values){for(const [mesh,key,indices] of mappings)for(const i of indices)mesh.morphTargetInfluences[i]=bounded(values[key]);}};
}
function disposal(scene){
 const resources=new Set();
 scene.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m){resources.add(m);for(const v of Object.values(m))if(v?.isTexture)resources.add(v);}});
 for(const r of resources)r.dispose?.();
 scene.removeFromParent();
}
export async function loadAvatarFile(file){
 if(!file||!(/\.(glb|vrm)$/i.test(file.name)))throw new Error('Choose a self-contained .glb or .vrm file');
 if(file.size>100*1024*1024)throw new Error('Model exceeds 100 MB');
 const data=await file.arrayBuffer();inspectGLB(data);
 const manager=new THREE.LoadingManager();manager.setURLModifier(url=>{if(/^data:|^blob:/.test(url))return url;throw new Error('External model resource blocked');});
 const loader=new GLTFLoader(manager);loader.register(parser=>new VRMLoaderPlugin(parser));
 const gltf=await loader.parseAsync(data,'');
 const vrm=gltf.userData.vrm;
 const scene=vrm?.scene??gltf.scene;
 if(vrm)VRMUtils.rotateVRM0(vrm);
 const morph=createMorphDriver(scene),expression=vrm?.expressionManager;
 const available=expression?EXPRESSIONS.filter(name=>!!expression.getExpression(name)):morph.capabilities;
 const head=vrm?.humanoid?.getNormalizedBoneNode('head');
 const base=head?.quaternion.clone();const e=new THREE.Euler();const q=new THREE.Quaternion();
 const mixer=gltf.animations.length?new THREE.AnimationMixer(scene):null;
 const clips=gltf.animations;let action=null;
 return{
  scene,kind:vrm?'VRM':'GLB',name:file.name,capabilities:available,
  clips:clips.map(c=>c.name),hasHead:!!head,
  playClip(name){const clip=clips.find(c=>c.name===name);if(!clip)return false;action?.fadeOut(.2);action=mixer.clipAction(clip);action.reset().fadeIn(.2).play();return true;},
  apply(values,state,t,dt=0){
   mixer?.update(dt);
   if(expression){for(const k of available)expression.setValue(k,bounded(values[k]));}
   else morph.apply(values);
   if(head&&base&&!action){e.set(.025*Math.sin(t*1.5)+(state==='thinking'?-.055:0),.065*Math.sin(t*.65)+(state==='listening'?.08:0),.022*Math.sin(t*.8));q.setFromEuler(e);head.quaternion.copy(base).multiply(q);}
   vrm?.update(dt);
  },
  dispose(){mixer?.stopAllAction();disposal(scene);}
 };
}
/** Procedural test rig. Its legacy scene name is kept for v0.1 integrations. */
export function createProxyAvatar() {
  const scene = new THREE.Group();
  scene.name = 'SEI SDK proxy — not production character';
  const shell = new THREE.MeshStandardMaterial({color:0xe8f1ee, roughness:.4, metalness:.12});
  const joint = new THREE.MeshStandardMaterial({color:0x20363d, roughness:.38, metalness:.4});
  const glass = new THREE.MeshStandardMaterial({color:0x07161c, roughness:.32, metalness:.65});
  const trim = new THREE.MeshStandardMaterial({color:0xb5ed70, roughness:.46});
  const light = new THREE.MeshBasicMaterial({color:0x92ffe5, toneMapped:false});
  const sphere = new THREE.SphereGeometry(1,48,32);
  const add = (parent, geometry, material, x,y,z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  };
  function oval(parent, material, x,y,z, rx,ry,rz) {
    const part = add(parent, sphere, material, x,y,z);
    part.scale.set(rx,ry,rz);
    return part;
  }

  // Fixed foot shells, hip joints and an independently moving upper body.
  for (const side of [-1,1]) {
    const x = side * .15;
    oval(scene, joint, x,.055,.044,.144,.055,.19);
    oval(scene, shell, x,.103,.05,.148,.102,.197);
    add(scene, new THREE.CapsuleGeometry(.102,.24,8,24), joint, x,.3,0);
    oval(scene, shell, x,.26,0,.121,.16,.131);
  }
  oval(scene, joint, 0,.49,0,.267,.158,.212);
  const body = new THREE.Group();
  scene.add(body);
  oval(body, shell, 0,.695,0,.333,.342,.26);
  oval(body, joint, 0,.995,0,.205,.115,.178);
  oval(body, glass, 0,.728,.242,.122,.108,.03);
  for (const side of [-1,1]) {
    const stroke = add(body, new THREE.CapsuleGeometry(.013,.087,5,10), light, side*.023,.727,.273);
    stroke.rotation.z = -side * .48;
  }
  const arms = [-1,1].map(side => {
    const arm = new THREE.Group();
    arm.position.set(side*.325,.82,0);
    body.add(arm);
    oval(arm, joint, 0,0,0,.104,.1,.107);
    oval(arm, shell, 0,-.155,0,.116,.205,.127);
    oval(arm, trim, 0,-.29,0,.097,.045,.106);
    oval(arm, joint, 0,-.362,.014,.086,.093,.09);
    return arm;
  });

  const head = new THREE.Group();
  head.position.y = 1.365;
  body.add(head);
  oval(head, shell, 0,0,0,.545,.431,.435);
  oval(head, joint, 0,-.03,.192,.487,.323,.318);
  oval(head, glass, 0,-.03,.207,.478,.314,.326);
  const eyes = [-1,1].map(side => {
    const pad = add(head, new THREE.CylinderGeometry(.16,.16,.115,40), joint, side*.517,0,0);
    pad.rotation.z=Math.PI/2;
    const disc = add(head, new THREE.CylinderGeometry(.135,.135,.13,40), trim, side*.533,0,0);
    disc.rotation.z=Math.PI/2;
    oval(head, shell, side*.60,0,0,.019,.095,.095);
    const eye = add(head, new THREE.CapsuleGeometry(.043,.072,8,20), light, side*.179,-.008,.505);
    eye.rotation.y = side*.25;
    return eye;
  });
  const mouth = oval(head, light, 0,-.143,.51,.05,.012,.015);

  return {
    scene, kind:'Proxy', name:'Neutral test avatar', capabilities:[...EXPRESSIONS], hasHead:true,
    clips:[], playClip(){return false;},
    apply(v,state,t) {
      const happy=bounded(v.happy), sad=bounded(v.sad), surprised=bounded(v.surprised);
      const open = Math.max(.06, 1-bounded(v.blink));
      for(const eye of eyes) {
        eye.rotation.z = Math.sign(eye.position.x)*(.57*bounded(v.angry)-.37*sad);
        eye.scale.y = open * (1+.32*surprised-.38*happy-.44*bounded(v.relaxed));
        eye.scale.x = 1+.16*happy;
      }
      mouth.scale.y=.012+.052*bounded(v.aa)+.026*surprised;
      mouth.scale.x=.05+.029*happy-.02*sad-.013*surprised;
      head.rotation.set(.02*Math.sin(t*1.8)+(state==='thinking'?-.09:0)+.14*sad,
        .09*Math.sin(t*.78)+(state==='listening'?.12:0), .035*Math.sin(t*.85)+.095*bounded(v.relaxed));
      body.position.y=.012*Math.sin(t*2);
      arms[0].rotation.z=-.23-.05*Math.sin(t*1.4)-(state==='speaking'?.16:0);
      arms[1].rotation.z=.23+.05*Math.sin(t*1.4)+.25*happy;
    },
    dispose(){disposal(scene);}
  };
}
