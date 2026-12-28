import './studio.css';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {AvatarRuntime,EMOTIONS,EXPRESSIONS,validateMessage} from './core.js';
import {createProxyAvatar,loadAvatarFile} from './avatar.js';
import {askProvider,selectLocalVoice} from './conversation.js';
const $=id=>document.getElementById(id),rt=new AvatarRuntime();
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(35,1,.01,100);
const mount=new THREE.Group();scene.add(mount);
let renderer,controls,avatar,frameTime=0,elapsed=0,cameraReady=false;
let modelSequence=0,conversationSequence=0,requestController,lastReply=null,history=[],motionTimer=0,speechTimeout=0,voiceGeneration=0,selectedEmotion='neutral';
const canvas=$('canvas');
try{
 renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
 controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.minDistance=.8;controls.maxDistance=15;
 const hemi=new THREE.HemisphereLight(0xc7e1ff,0x7e597c,2);scene.add(hemi);
 for(const [color,power,pos] of [[0xffe6e5,3.7,[3,5,4]],[0x9bc5ff,2.8,[-4,3,0]],[0xdac0ff,3.0,[0,3,-4]]]){const l=new THREE.DirectionalLight(color,power);l.position.set(...pos);scene.add(l)}
 const floor=new THREE.Mesh(new THREE.CircleGeometry(5,80),new THREE.MeshStandardMaterial({color:0x25334c,metalness:.15,roughness:.85,transparent:true,opacity:.55}));floor.rotation.x=-Math.PI/2;floor.position.y=-.024;scene.add(floor);
 const grid=new THREE.GridHelper(10,24,0x526984,0x33445e);grid.material.opacity=.27;grid.material.transparent=true;grid.position.y=-.012;scene.add(grid);
 new ResizeObserver(resize).observe($('viewport'));resize();
}catch(e){$('renderError').hidden=false;$('renderError').textContent='WebGL is not available on this device. Text and SDK controls still work.'}
function resize(){if(!renderer)return;const r=$('viewport').getBoundingClientRect();renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();}
function fit(){const box=new THREE.Box3().setFromObject(mount);if(box.isEmpty())return;const size=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());const extent=Math.max(size.y,size.x,size.z,.2);const distance=extent/Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*.60;camera.position.set(center.x+extent*.12,center.y+extent*.12,center.z+distance);camera.lookAt(center);controls?.target.copy(center);controls?.update();cameraReady=true;}
function place(a){
 avatar?.dispose();mount.clear();avatar=a;mount.position.set(0,0,0);mount.scale.setScalar(1);mount.add(a.scene);a.scene.updateMatrixWorld(true);
 const b=new THREE.Box3().setFromObject(a.scene);if(!b.isEmpty()){const s=b.getSize(new THREE.Vector3());const ext=Math.max(s.x,s.y,s.z,.0001);mount.scale.setScalar(2.15/ext);const c=b.getCenter(new THREE.Vector3());mount.position.set(-c.x*mount.scale.x,-b.min.y*mount.scale.y,-c.z*mount.scale.z);}
 $('modelLabel').textContent=a.kind==='Proxy'?'NEUTRAL TEST AVATAR':a.name;
 $('modelType').textContent=a.kind==='Proxy'?'SDK PROXY · NOT THE FINAL SEI MODEL':a.kind+' · LOCAL MODEL · NOT UPLOADED';
 $('modelName').textContent=a.name;$('capabilities').replaceChildren(...EXPRESSIONS.map(k=>{let s=document.createElement('span');s.textContent=k;s.className=a.capabilities.includes(k)?'':'off';s.title=a.capabilities.includes(k)?'Detected':'Not present on this model';return s}));
 $('capNote').textContent=a.kind==='Proxy'?'Neutral proxy for SDK testing only.':a.capabilities.length?'Detected morph/VRM expressions. Missing channels are left untouched.':'Static model: no supported face morphs; no fake deformation.';
 $('clipGroup').hidden=!a.clips.length;$('clips').replaceChildren(new Option('Choose animation',''),...a.clips.map(c=>new Option(c,c)));fit();
}
$('clips').addEventListener('change',e=>{if(e.target.value)avatar?.playClip(e.target.value)});
place(createProxyAvatar());
$('resetCamera').onclick=fit;$('resetAvatar').onclick=()=>{modelSequence++;$('modelFile').value='';$('modelError').textContent='';place(createProxyAvatar());setEmotion('neutral');};
$('modelFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;const seq=++modelSequence;$('modelError').textContent='Loading local model…';try{const a=await loadAvatarFile(file);if(seq!==modelSequence){a.dispose();return}place(a);$('modelError').textContent='';}catch(err){if(seq===modelSequence){$('modelError').textContent=err.message||'Model could not be loaded';$('modelFile').value='';}}};
function setState(state){rt.setState(state);$('state').textContent=state.toUpperCase();$('state').dataset.state=state}
function setEmotion(emotion){selectedEmotion=emotion;rt.setEmotion(emotion,Number($('intensity').value));$('emotionLabel').textContent=emotion.toUpperCase();for(const b of $('emotions').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.emotion===emotion));}
for(const emotion of EMOTIONS){const b=document.createElement('button');b.textContent=emotion[0].toUpperCase()+emotion.slice(1);b.dataset.emotion=emotion;b.type='button';b.setAttribute('aria-pressed','false');b.onclick=()=>setEmotion(emotion);$('emotions').append(b)}
setEmotion('neutral');$('intensity').oninput=()=>{$('intensityValue').textContent=Math.round(Number($('intensity').value)*100)+'%';setEmotion(selectedEmotion)};
function animate(now){const dt=frameTime?Math.min(.08,(now-frameTime)/1000):0;frameTime=now;elapsed+=dt;const values=rt.update(dt);avatar?.apply(values,rt.state,elapsed,dt);controls?.update();if(renderer&&cameraReady)renderer.render(scene,camera);requestAnimationFrame(animate)}
requestAnimationFrame(animate);
function stopMotion(){voiceGeneration++;clearInterval(motionTimer);clearTimeout(speechTimeout);motionTimer=0;try{window.speechSynthesis?.cancel()}catch{}rt.setMouth(0);setState('idle')}
function speak(text){stopMotion();const gen=voiceGeneration;setState('speaking');const duration=Math.max(1.4,Math.min(18,text.length*.10));let i=0;const segments=Array.from(text);motionTimer=setInterval(()=>{const char=segments[i%segments.length]??'';i++;rt.setMouth(/[\s,.!?、。]/.test(char)?0:.18+.56*Math.abs(Math.sin(i*2.13)));},110);
 const finish=()=>{if(gen===voiceGeneration)stopMotion()};
 speechTimeout=setTimeout(finish,duration*1000+1500);
 if(!$('voice').checked||!('speechSynthesis'in window)||!('SpeechSynthesisUtterance'in window)){$('voiceStatus').textContent='Motion-only preview · no audio.';return}
 try{
  const utterance=new SpeechSynthesisUtterance(text);utterance.lang=/[가-힣]/.test(text)?'ko-KR':/[\u3040-\u30ff]/.test(text)?'ja-JP':'en-US';utterance.rate=.96;
  const preferred=selectLocalVoice(window.speechSynthesis.getVoices(),utterance.lang);if(!preferred){$('voiceStatus').textContent='No installed local voice for this language · motion-only. Use replay after installing a local voice.';return;}utterance.voice=preferred;
  utterance.onstart=()=>{if(gen===voiceGeneration){$('voiceStatus').textContent='Browser TTS · approximate mouth animation';clearTimeout(speechTimeout);speechTimeout=setTimeout(finish,30000)}};
  utterance.onend=finish;utterance.onerror=()=>{if(gen===voiceGeneration)$('voiceStatus').textContent='Browser TTS not available · motion-only preview.';};
  window.speechSynthesis.speak(utterance);$('voiceStatus').textContent='Requesting browser speech…';
 }catch{$('voiceStatus').textContent='Voice unavailable · motion-only preview.'}
}
function addMessage(role,text,source=''){const wrap=document.createElement('div');wrap.className='msg '+role;let label=document.createElement('span');label.textContent=source||(role==='user'?'YOU':role==='error'?'ERROR':'SDK DEMO');const p=document.createElement('p');p.textContent=text;wrap.append(label,p);$('conversation').append(wrap);$('conversation').scrollTop=$('conversation').scrollHeight;}
$('provider').onchange=()=>{$('providerNotice').textContent=$('provider').value==='mock'?'Offline demo mode · No AI provider requests. Sample replies are generated locally.':'Grok mode sends text to your local server and Grok API only when you press Send. API usage may cost money. No model files are sent.';};
$('message').addEventListener('focus',()=>{if(rt.state==='idle')setState('listening')});$('message').addEventListener('blur',()=>{if(rt.state==='listening')setState('idle')});
$('stop').onclick=()=>{conversationSequence++;requestController?.abort();$('send').disabled=false;stopMotion()};
$('replay').onclick=()=>{if(lastReply)speak(lastReply.text)};
$('chatForm').onsubmit=async e=>{
 e.preventDefault();const mode=$('provider').value;let msg;try{msg=validateMessage($('message').value)}catch{return}
 if(mode==='grok'&&location.protocol==='file:'){addMessage('error','Grok mode requires the local server (npm run server). No request was sent.');return}
 requestController?.abort();requestController=new AbortController();const seq=++conversationSequence;stopMotion();$('send').disabled=true;setState('thinking');addMessage('user',msg);$('message').value='';
 const prev=history.slice(-8);
 try{
  const r=await askProvider(msg,{mode,history:prev,signal:requestController.signal});if(seq!==conversationSequence)return;
  lastReply=r;history.push({role:'user',text:msg},{role:'assistant',text:r.text});history=history.slice(-8);addMessage('bot',r.text,mode==='mock'?'SDK DEMO':'GROK');
  $('intensity').value=r.intensity;$('intensityValue').textContent=Math.round(r.intensity*100)+'%';setEmotion(r.emotion);$('replay').disabled=false;speak(r.text);
 }catch(err){if(seq===conversationSequence){addMessage('error',err.message||'Request failed');setState('idle')}}finally{if(seq===conversationSequence)$('send').disabled=false}
};
window.addEventListener('pagehide',()=>{requestController?.abort();stopMotion();avatar?.dispose();renderer?.dispose()},{once:true});
