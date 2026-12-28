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
/** A deliberately stylized test proxy, not Sei and not a shipped character asset. */
export function createProxyAvatar(){
 const scene=new THREE.Group();scene.name='SEI SDK proxy — not production character';
 const materials={porcelain:new THREE.MeshStandardMaterial({color:0xdadef6,roughness:.54,metalness:.12}),dark:new THREE.MeshStandardMaterial({color:0x151a2d,roughness:.35,metalness:.3}),accent:new THREE.MeshStandardMaterial({color:0x9de9e3,emissive:0x62cfcb,emissiveIntensity:.5}),pink:new THREE.MeshStandardMaterial({color:0xcc8ecc,roughness:.57}),base:new THREE.MeshStandardMaterial({color:0x5f6b91,metalness:.45,roughness:.42})};
 function mesh(parent,geometry,material,x,y,z,sx=1,sy=1,sz=1){const m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);parent.add(m);return m}
 const torso=new THREE.Group();torso.position.y=.85;scene.add(torso);
 mesh(torso,new THREE.SphereGeometry(.38,36,24),materials.porcelain,0,.35,0,1,.95,.77);
 mesh(torso,new THREE.SphereGeometry(.23,24,18),materials.dark,0,.31,.302,1,.62,.24);
 mesh(torso,new THREE.SphereGeometry(.1,24,16),materials.accent,0,.33,.362,1,.65,.22);
 mesh(scene,new THREE.CylinderGeometry(.25,.32,.13,40),materials.base,0,.18,0);
 for(const x of [-.24,.24])mesh(scene,new THREE.CapsuleGeometry(.105,.38,8,16),materials.porcelain,x,.46,0,1,1,1);
 const arms=[];for(const s of [-1,1]){const arm=new THREE.Group();arm.position.set(.39*s,.43,0);arm.rotation.z=s*-.16;torso.add(arm);mesh(arm,new THREE.CapsuleGeometry(.10,.32,8,16),materials.porcelain,0,-.21,0);mesh(arm,new THREE.SphereGeometry(.12,24,16),materials.pink,0,-.46,0);arms.push(arm);}
 mesh(torso,new THREE.CylinderGeometry(.13,.13,.14,24),materials.base,0,.76,0);
 const head=new THREE.Group();head.position.set(0,1.69,0);scene.add(head);
 mesh(head,new THREE.SphereGeometry(.43,48,32),materials.porcelain,0,0,0,1,.92,.88);
 mesh(head,new THREE.SphereGeometry(.37,48,32),materials.dark,0,-.01,.13,1,.61,.75);
 for(const s of [-1,1])mesh(head,new THREE.SphereGeometry(.12,24,16),materials.pink,.39*s,0,0,.7,1.15,1.15);
 const eyes=[-.14,.14].map(x=>mesh(head,new THREE.SphereGeometry(.067,24,16),materials.accent,x,.027,.423,1,1.25,.20));
 const mouth=mesh(head,new THREE.SphereGeometry(.064,24,16),materials.accent,0,-.115,.412,1.05,.17,.16);
 return {scene,kind:'Proxy',name:'Neutral test avatar',capabilities:[...EXPRESSIONS],hasHead:true,clips:[],playClip(){return false;},
  apply(v,state,t){const b=1-bounded(v.blink);for(const eye of eyes){eye.scale.y=(1.25+.22*bounded(v.surprised)-.3*bounded(v.happy))*Math.max(.06,b);eye.scale.x=1+.15*bounded(v.happy);}
   mouth.scale.y=.17+1.35*bounded(v.aa)+.15*bounded(v.surprised);
   mouth.scale.x=1.05+.55*bounded(v.happy)-.13*bounded(v.sad);
   head.rotation.set(.02*Math.sin(t*1.8)+(state==='thinking'?-.09:0),.09*Math.sin(t*.78)+(state==='listening'?.12:0),.035*Math.sin(t*.85)+.05*bounded(v.relaxed));
   torso.position.y=.85+.012*Math.sin(t*2);
   arms[0].rotation.z=.16+.09*Math.sin(t*1.4)+(state==='speaking'?.10:0);arms[1].rotation.z=-.16-.08*Math.sin(t*1.4);
  },dispose(){disposal(scene);}};
}
