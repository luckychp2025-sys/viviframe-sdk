import './studio.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AvatarRuntime, EMOTIONS, EXPRESSIONS, validateMessage } from './core.js';
import { createProxyAvatar, loadAvatarFile } from './avatar.js';
import { askProvider, selectLocalVoice, listProviders } from './conversation.js';
import { initPanels, initProfile, initTasks } from './studio-panels.js';
const $ = (id) => document.getElementById(id),
  rt = new AvatarRuntime();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
const mount = new THREE.Group();
scene.add(mount);
let renderer,
  controls,
  avatar,
  frameTime = 0,
  elapsed = 0,
  cameraReady = false;
let profile,
  taskPose = null;
let modelSequence = 0,
  conversationSequence = 0,
  requestController,
  lastReply = null,
  history = [],
  motionTimer = 0,
  speechTimeout = 0,
  voiceGeneration = 0,
  selectedEmotion = 'neutral';
const canvas = $('canvas');
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.minDistance = 0.8;
  controls.maxDistance = 15;
  const hemi = new THREE.HemisphereLight(0xdaf2ff, 0x759b9b, 1.85);
  scene.add(hemi);
  for (const [color, power, pos] of [
    [0xfff1e2, 3.3, [3, 5, 4]],
    [0x9bc5ff, 2.8, [-4, 3, 0]],
    [0xb1fff8, 4.0, [0, 3, -4]]
  ]) {
    const l = new THREE.DirectionalLight(color, power);
    l.position.set(...pos);
    scene.add(l);
  }
  const grid = new THREE.GridHelper(14, 30, 0x91c4b6, 0x80b7ae);
  grid.material.opacity = 0.13;
  grid.material.transparent = true;
  grid.position.y = -0.012;
  scene.add(grid);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.3),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 xy; void main(){ xy = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader:
        'varying vec2 xy; void main(){ gl_FragColor = vec4(0.02,0.065,0.065,0.7 * exp(-23.0 * dot(xy,xy))); }'
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  new ResizeObserver(resize).observe($('viewport'));
  resize();
} catch (e) {
  $('renderError').hidden = false;
  $('renderError').textContent = 'WebGL is not available on this device. Text and SDK controls still work.';
}
function resize() {
  if (!renderer) return;
  const r = $('viewport').getBoundingClientRect();
  renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false);
  camera.aspect = r.width / Math.max(1, r.height);
  camera.updateProjectionMatrix();
}
function fit() {
  const box = new THREE.Box3().setFromObject(mount);
  if (box.isEmpty()) return;
  const size = box.getSize(new THREE.Vector3()),
    center = box.getCenter(new THREE.Vector3());
  const extent = Math.max(size.y, size.x, size.z, 0.2);
  const distance =
    (Math.max(extent, size.x / Math.max(0.25, camera.aspect)) /
      Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))) *
    0.6;
  camera.position.set(center.x + extent * 0.19, center.y + extent * 0.115, center.z + distance);
  camera.lookAt(center);
  controls?.target.copy(center);
  controls?.update();
  cameraReady = true;
}
function place(a) {
  avatar?.dispose();
  mount.clear();
  avatar = a;
  mount.position.set(0, 0, 0);
  mount.scale.setScalar(1);
  mount.add(a.scene);
  a.scene.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(a.scene);
  if (!b.isEmpty()) {
    const s = b.getSize(new THREE.Vector3());
    const ext = Math.max(s.x, s.y, s.z, 0.0001);
    mount.scale.setScalar(2.15 / ext);
    const c = b.getCenter(new THREE.Vector3());
    mount.position.set(-c.x * mount.scale.x, -b.min.y * mount.scale.y, -c.z * mount.scale.z);
  }
  $('modelLabel').textContent = a.kind === 'Proxy' ? 'Neutral test avatar' : a.name;
  $('modelType').textContent = a.kind === 'Proxy' ? 'Procedural test model' : a.kind + ' · Local file';
  $('modelName').textContent = a.name;
  $('capabilities').replaceChildren(
    ...EXPRESSIONS.map((k) => {
      let s = document.createElement('span');
      s.textContent = k;
      s.className = a.capabilities.includes(k) ? '' : 'off';
      s.title = a.capabilities.includes(k) ? 'Detected' : 'Not present on this model';
      return s;
    })
  );
  const missing = EXPRESSIONS.filter((k) => !a.capabilities.includes(k));
  $('capNote').textContent = !a.capabilities.length
    ? 'No supported facial motion. Expression and mouth controls are unavailable.'
    : missing.length
      ? 'Unavailable on this model · ' + missing.join(', ')
      : 'All seven expression channels are available.';
  if (!a.hasHead) $('capNote').textContent += ' No normalized head motion.';
  for (const button of $('emotions').children) {
    button.disabled = button.dataset.emotion !== 'neutral' && missing.includes(button.dataset.emotion);
    button.title = button.disabled ? 'Unavailable on this model' : button.textContent;
  }
  $('modelLabel').title = $('capNote').textContent;
  $('clipGroup').hidden = !a.clips.length;
  $('clips').replaceChildren(new Option('Choose animation', ''), ...a.clips.map((c) => new Option(c, c)));
  fit();
}
$('clips').addEventListener('change', (e) => {
  if (e.target.value) avatar?.playClip(e.target.value);
});
$('loadModel').onclick = $('chooseModel').onclick = () => $('modelFile').click();
$('resetCamera').onclick = fit;
$('resetAvatar').onclick = () => {
  modelSequence++;
  $('modelFile').value = '';
  $('modelError').textContent = '';
  place(createProxyAvatar());
  setEmotion(taskPose?.emotion ?? 'neutral');
};
$('modelFile').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  const seq = ++modelSequence;
  $('modelError').textContent = 'Loading local model…';
  try {
    const a = await loadAvatarFile(file);
    if (seq !== modelSequence) {
      a.dispose();
      return;
    }
    place(a);
    $('modelError').textContent = '';
  } catch (err) {
    if (seq === modelSequence) {
      $('modelError').textContent = err.message || 'Model could not be loaded';
      $('modelFile').value = '';
    }
  }
};
function setState(state) {
  rt.setState(state);
  $('state').textContent = state.toUpperCase();
  $('state').dataset.state = state;
}

function setEmotion(emotion, intensity = Number($('intensity').value)) {
  selectedEmotion = emotion;
  rt.setEmotion(emotion, intensity * (profile?.emotionScale ?? 1));
  $('emotionLabel').textContent = emotion.toUpperCase();
  for (const b of $('emotions').children)
    b.setAttribute('aria-pressed', String(b.dataset.emotion === emotion));
}

const faces = {
  neutral: 'M8 10h.1M16 10h.1M9 15h6',
  happy: 'M8 10h.1M16 10h.1M8 14q4 6 8 0',
  sad: 'M8 10h.1M16 10h.1M8 17q4-6 8 0',
  angry: 'M7 9l3 2m4 0 3-2M8 17q4-5 8 0',
  surprised: 'M8 9h.1M16 9h.1M10 15a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  relaxed: 'M6 10q2 2 4 0m4 0q2 2 4 0M9 15q3 3 6 0'
};
for (const emotion of EMOTIONS) {
  const button = document.createElement('button');
  const ns = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(ns, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0' + faces[emotion]);
  icon.append(path);
  button.append(icon, emotion[0].toUpperCase() + emotion.slice(1));
  button.dataset.emotion = emotion;
  button.onclick = () => setEmotion(emotion);
  $('emotions').append(button);
}
$('intensity').oninput = () => {
  $('intensityValue').textContent = Math.round($('intensity').value * 100) + '%';
  setEmotion(selectedEmotion);
};
place(createProxyAvatar());
setEmotion('neutral');

function animate(now) {
  const dt = frameTime ? Math.min(0.08, (now - frameTime) / 1000) : 0;
  frameTime = now;
  elapsed += dt;
  avatar.apply(rt.update(dt), rt.state, elapsed, dt);
  controls?.update();
  if (renderer && cameraReady) renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

const locales = { ko: 'ko-KR', ja: 'ja-JP', en: 'en-US' };
function localVoice(language) {
  try {
    if (window.SpeechSynthesisUtterance && window.speechSynthesis) {
      return selectLocalVoice(window.speechSynthesis.getVoices(), locales[language]);
    }
  } catch {
    /* Some embedded browsers expose a disabled speech API. */
  }
  return null;
}
function describeVoice() {
  const language = $('language').value;
  $('voiceStatus').textContent = localVoice(language)
    ? 'Local browser voice · approximate mouth timing.'
    : 'No local ' + locales[language] + ' voice detected. Audio unavailable.';
}
window.speechSynthesis?.addEventListener?.('voiceschanged', describeVoice);

function restorePose() {
  setState(taskPose?.state ?? 'idle');
  if (taskPose) setEmotion(taskPose.emotion);
}
function stopMotion() {
  voiceGeneration++;
  clearInterval(motionTimer);
  clearTimeout(speechTimeout);
  motionTimer = 0;
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* Keep text controls available. */
  }
  rt.setMouth(0);
  $('stop').disabled = !requestController;
  restorePose();
}

function speak(reply) {
  stopMotion();
  const gen = voiceGeneration;
  $('stop').disabled = false;
  setEmotion(reply.emotion, reply.intensity);
  setState('speaking');
  const duration = Math.max(1.4, Math.min(18, reply.text.length * 0.1));
  let i = 0;
  const segments = Array.from(reply.text);
  if (avatar.capabilities.includes('aa')) {
    motionTimer = setInterval(() => {
      const char = segments[i++ % segments.length];
      rt.setMouth(/[\s,.!?、。]/.test(char) ? 0 : 0.18 + 0.56 * Math.abs(Math.sin(i * 2.13)));
    }, 110);
  }
  const finish = () => {
    if (gen === voiceGeneration) stopMotion();
  };
  speechTimeout = setTimeout(finish, duration * 1000 + 1500);
  if (!profile.voiceEnabled) return;
  try {
    const voice = localVoice(profile.language);
    if (!voice) {
      describeVoice();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(reply.text);
    utterance.lang = locales[profile.language];
    utterance.voice = voice;
    utterance.rate = 0.96;
    utterance.onstart = () => {
      if (gen !== voiceGeneration) return;
      clearTimeout(speechTimeout);
      speechTimeout = setTimeout(finish, 30000);
    };
    utterance.onend = finish;
    utterance.onerror = () => {
      if (gen === voiceGeneration) $('voiceStatus').textContent = 'Browser speech unavailable.';
    };
    window.speechSynthesis.speak(utterance);
  } catch {
    $('voiceStatus').textContent = 'Browser speech unavailable.';
  }
}

function addMessage(role, text, source) {
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + role;
  const label = document.createElement('span');
  label.textContent = source ?? (role === 'user' ? 'You' : 'Error');
  const p = document.createElement('p');
  p.dir = 'auto';
  p.textContent = text;
  wrap.append(label, p);
  $('conversation').append(wrap);
  $('conversation').scrollTop = $('conversation').scrollHeight;
}

function cancelReply() {
  conversationSequence++;
  requestController?.abort();
  requestController = null;
  $('send').disabled = false;
  $('replay').disabled = !lastReply;
  stopMotion();
}

const providers = listProviders();
$('provider').replaceChildren(...providers.map((p) => new Option(p.label, p.id)));
$('provider').value = 'mock';
const greeting = {
  ko: '안녕하세요! 인사를 건네거나 위에서 표정을 골라 보세요.',
  ja: 'こんにちは。話しかけたり、上から表情を選んだりしてみてください。',
  en: 'Hello! Say hi or choose an expression above.'
};

function resetConversation() {
  cancelReply();
  history = [];
  lastReply = null;
  $('replay').disabled = true;
  $('message').value = '';
  $('conversation').replaceChildren();
  setEmotion(taskPose?.emotion ?? 'neutral');
  const live = $('provider').value === 'grok';
  $('connection').classList.toggle('live', live);
  $('connection').textContent = live ? 'Grok selected' : 'Offline demo';
  $('providerNotice').hidden = !live;
  if (live) {
    $('providerNotice').textContent =
      location.protocol === 'file:'
        ? 'Grok requires the local server. Run npm run server and open its address.'
        : 'Send shares this message, up to 8 recent Grok turns, name, language and personality with Grok via the local server. Charges may apply.';
  } else {
    addMessage('bot', greeting[profile.language], profile.name + ' · Sample');
  }
}
$('provider').onchange = resetConversation;
$('message').onfocus = () => {
  if (rt.state === 'idle') setState('listening');
};
$('message').onblur = () => {
  if (rt.state === 'listening') restorePose();
};
$('stop').onclick = cancelReply;
$('replay').onclick = () => {
  if (lastReply && !requestController) speak(lastReply);
};
$('chatForm').onsubmit = async (event) => {
  event.preventDefault();
  if (requestController) return;
  const mode = $('provider').value;
  let message;
  try {
    message = validateMessage($('message').value);
  } catch (error) {
    addMessage('error', error.message);
    return;
  }
  if (mode === 'grok' && location.protocol === 'file:') {
    addMessage('error', 'Grok requires npm run server. No request was sent.');
    return;
  }
  const seq = ++conversationSequence;
  requestController = new AbortController();
  stopMotion();
  $('send').disabled = $('replay').disabled = true;
  setState('thinking');
  addMessage('user', message);
  $('message').value = '';
  try {
    const reply = await askProvider(message, { mode, history, profile, signal: requestController.signal });
    if (seq !== conversationSequence) return;
    lastReply = reply;
    history.push({ role: 'user', text: message }, { role: 'assistant', text: reply.text });
    history = history.slice(-8);
    addMessage('bot', reply.text, profile.name + (mode === 'mock' ? ' · Sample' : ' · Grok'));
    speak(reply);
  } catch (error) {
    if (seq === conversationSequence) {
      addMessage('error', error.message || 'Request failed');
      restorePose();
    }
  } finally {
    if (seq === conversationSequence) {
      requestController = null;
      $('send').disabled = false;
      $('replay').disabled = !lastReply;
      $('stop').disabled = rt.state !== 'speaking';
    }
  }
};

initPanels();
initProfile((next) => {
  const reset =
    !profile ||
    profile.name !== next.name ||
    profile.language !== next.language ||
    profile.personality !== next.personality;
  profile = next;
  if (reset) resetConversation();
  else if (!profile.voiceEnabled && rt.state === 'speaking') stopMotion();
  setEmotion(selectedEmotion);
}, describeVoice);
initTasks((signal) => {
  taskPose = signal;
  if (!requestController && rt.state !== 'speaking') {
    restorePose();
    if (!signal) setEmotion('neutral');
  }
});
window.addEventListener('pagehide', (event) => {
  cancelReply();
  if (!event.persisted) {
    avatar.dispose();
    renderer?.dispose();
  }
});
