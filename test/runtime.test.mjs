import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AvatarRuntime, normalizeReply, mockReply, validateMessage, validateGLB, resolveMorphs} from '../src/core.js';
test('emotions and invalid values normalized',()=>{
 assert.deepEqual(normalizeReply({text:' hi ',emotion:'unexpected',intensity:Infinity}),{text:'hi',emotion:'neutral',intensity:0.6});
 assert.equal(normalizeReply({text:'yes',emotion:'happy',intensity:3}).intensity,1);
 assert.throws(()=>normalizeReply({text:''}));
});
test('mouth is bounded, closes when leaving speech, and expression eases',()=>{
 const rt=new AvatarRuntime();rt.setEmotion('happy',1);rt.setState('speaking');rt.setMouth(2);
 let a=rt.update(.1);assert.ok(a.aa>0&&a.aa<=1);assert.ok(a.happy>0&&a.happy<=1);
 rt.setState('idle');a=rt.update(.6);assert.equal(a.aa,0);
});
test('automatic blink has isolated finite range',()=>{
 const rt=new AvatarRuntime();for(let i=0;i<1000;i++){const f=rt.update(.016);assert.ok(f.blink>=0&&f.blink<=1);}
 assert.ok(rt.update(.016).blink<=1);
});
test('input validation bounds and local deterministic reply',()=>{
 assert.equal(validateMessage(' hello '),'hello'); assert.throws(()=>validateMessage(''));assert.throws(()=>validateMessage('x'.repeat(1001)));
 assert.equal(mockReply('안녕').emotion,'happy'); assert.ok(mockReply('hello').text.length>0);
});
test('GLB validation rejects invalid bytes and accepts structurally valid binary header',()=>{
 assert.throws(()=>validateGLB(new Uint8Array(11)));
 const b=new ArrayBuffer(20),v=new DataView(b);v.setUint32(0,0x46546c67,true);v.setUint32(4,2,true);v.setUint32(8,20,true);v.setUint32(12,0,true);v.setUint32(16,0x4e4f534a,true);assert.equal(validateGLB(b),true);
 v.setUint32(8,100,true);assert.throws(()=>validateGLB(b));
});
test('GLB morph mapping is semantic and ignores unknown names',()=>{
 assert.deepEqual(resolveMorphs({mouthOpen:0,eyeBlinkLeft:1,eyeBlinkRight:2,smile:3,nonsense:4}),{aa:[0],blink:[1,2],happy:[3]});
});
