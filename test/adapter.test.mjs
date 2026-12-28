import {test} from 'node:test';import assert from 'node:assert/strict';import * as THREE from 'three';
import {createMorphDriver,createProxyAvatar,inspectGLB} from '../src/avatar.js';
test('morph driver detects capabilities and only drives mapped channels',()=>{
 const scene=new THREE.Group(),m=new THREE.Mesh();m.morphTargetDictionary={mouthOpen:0,eyeBlinkLeft:1,custom:2};m.morphTargetInfluences=[0,0,.4];scene.add(m);
 const d=createMorphDriver(scene);assert.deepEqual(d.capabilities,['aa','blink']);d.apply({aa:.7,blink:.9,happy:1});assert.deepEqual(m.morphTargetInfluences,[.7,.9,.4]);d.apply({aa:0,blink:0});assert.deepEqual(m.morphTargetInfluences,[0,0,.4]);
});
test('placeholder speaks and blinks without actual character assets',()=>{
 const a=createProxyAvatar();assert.ok(a.capabilities.includes('aa'));a.apply({aa:1,blink:.8,happy:.5},'speaking',.1);assert.equal(a.scene.name,'SEI SDK proxy — not production character');a.dispose();
});
test('GLB inspection rejects external network dependencies',()=>{
 function glb(json){let s=JSON.stringify(json);s=s.padEnd(Math.ceil(s.length/4)*4,' ');let a=new ArrayBuffer(s.length+20),v=new DataView(a);v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,a.byteLength,true);v.setUint32(12,s.length,true);v.setUint32(16,0x4e4f534a,true);new Uint8Array(a,20).set(new TextEncoder().encode(s));return a}
 assert.throws(()=>inspectGLB(glb({asset:{version:'2.0'},images:[{uri:'https://example.com/a.png'}]})),/external/i);
 assert.equal(inspectGLB(glb({asset:{version:'2.0'},images:[{bufferView:0}]})).asset.version,'2.0');
});
test('synthetic VRM 1.0 hierarchy parses and exposes semantic expression driver',async()=>{
 const {loadAvatarFile}=await import('../src/avatar.js');
 const bones=[['hips',-1,[0,.9,0]],['spine',0,[0,.25,0]],['head',1,[0,.4,0]],['leftUpperLeg',0,[.13,-.1,0]],['leftLowerLeg',3,[0,-.4,0]],['leftFoot',4,[0,-.4,.05]],['rightUpperLeg',0,[-.13,-.1,0]],['rightLowerLeg',6,[0,-.4,0]],['rightFoot',7,[0,-.4,.05]],['leftUpperArm',1,[.22,.23,0]],['leftLowerArm',9,[.3,0,0]],['leftHand',10,[.25,0,0]],['rightUpperArm',1,[-.22,.23,0]],['rightLowerArm',12,[-.3,0,0]],['rightHand',13,[-.25,0,0]]];
 const nodes=bones.map(([name,,translation])=>({name,translation,children:[]}));bones.forEach(([,parent],i)=>{if(parent>=0)nodes[parent].children.push(i)});for(const n of nodes)if(!n.children.length)delete n.children;
 const json={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes,extensionsUsed:['VRMC_vrm'],extensions:{VRMC_vrm:{specVersion:'1.0',meta:{name:'Synthetic test fixture',authors:['SDK fixture'],licenseUrl:'https://vrm.dev/licenses/1.0/'},humanoid:{humanBones:Object.fromEntries(bones.map(([n],i)=>[n,{node:i}]))},expressions:{preset:{happy:{},aa:{},blink:{}}}}}};
 let s=JSON.stringify(json);s=s.padEnd(Math.ceil(s.length/4)*4,' ');const buf=new ArrayBuffer(s.length+20),v=new DataView(buf);v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,buf.byteLength,true);v.setUint32(12,s.length,true);v.setUint32(16,0x4e4f534a,true);new Uint8Array(buf,20).set(new TextEncoder().encode(s));
 const model=await loadAvatarFile(new File([buf],'fixture.vrm'));assert.equal(model.kind,'VRM');assert.equal(model.hasHead,true);assert.ok(model.capabilities.includes('aa'));model.apply({aa:.8,happy:.6,blink:.4},'speaking',1,.016);model.dispose();
});
