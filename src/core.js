export const EMOTIONS=Object.freeze(['neutral','happy','sad','angry','surprised','relaxed']);
export const STATES=Object.freeze(['idle','listening','thinking','speaking']);
export const EXPRESSIONS=Object.freeze(['happy','sad','angry','surprised','relaxed','blink','aa']);
const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x));
export function validateMessage(value){
 if(typeof value!=='string')throw new TypeError('Message must be text');
 const s=value.trim();if(!s||s.length>1000)throw new RangeError('Message must contain 1–1000 characters');return s;
}
export function normalizeReply(value){
 if(!value||typeof value.text!=='string'||!value.text.trim()||value.text.length>4000)throw new Error('Invalid reply');
 return {text:value.text.trim(),emotion:EMOTIONS.includes(value.emotion)?value.emotion:'neutral',intensity:Number.isFinite(value.intensity)?clamp(value.intensity):.6};
}
export function mockReply(message){
 const s=validateMessage(message);
 if(/안녕|こんにちは|hello|hi\b/i.test(s))return normalizeReply({text:/[가-힣]/.test(s)?'안녕하세요! 저는 세이 아바타 SDK의 테스트 캐릭터예요. 오늘은 무엇을 해볼까요?':/[぀-ヿ]/.test(s)?'こんにちは。アバター SDK のテストキャラクターです。':'Hello! This is the SDK’s local demo. What shall we explore?',emotion:'happy',intensity:.8});
 if(/슬퍼|sad|悲しい/i.test(s))return normalizeReply({text:'천천히 이야기해도 괜찮아요. 무엇이 있었나요?',emotion:'sad',intensity:.6});
 return normalizeReply({text:'메시지를 받았어요. 지금은 로컬 데모 모드라 실제 AI 응답 대신 표정과 동작을 시연하고 있어요.',emotion:'relaxed',intensity:.6});
}
export class AvatarRuntime{
 constructor(){this.state='idle';this.emotion='neutral';this.intensity=0;this.mouth=0;this.t=0;this.values=Object.fromEntries(EXPRESSIONS.map(k=>[k,0]));}
 setState(state){if(!STATES.includes(state))throw new Error('Unknown state');this.state=state;if(state!=='speaking'){this.mouth=0;this.values.aa=0;}}
 setEmotion(emotion,intensity=.6){this.emotion=EMOTIONS.includes(emotion)?emotion:'neutral';this.intensity=Number.isFinite(intensity)?clamp(intensity):.6;}
 setMouth(value){this.mouth=this.state==='speaking'&&Number.isFinite(value)?clamp(value):0;}
 update(dt){dt=Number.isFinite(dt)?clamp(dt,0,1):0;this.t+=dt;const smoothing=1-Math.exp(-dt*12);
  for(const k of EXPRESSIONS.slice(0,5))this.values[k]+=( (this.emotion===k?this.intensity:0)-this.values[k])*smoothing;
  const phase=this.t%4.3;this.values.blink=phase>4.08?Math.sin(Math.PI*clamp((phase-4.08)/.22)):0;
  this.values.aa=this.state==='speaking'?this.values.aa+(this.mouth-this.values.aa)*smoothing:0;
  return {...this.values};
 }
}
/** Checks binary container only. GLTFLoader validates content separately. */
export function validateGLB(input){
 const bytes=input instanceof ArrayBuffer?new Uint8Array(input):input;
 if(!(bytes instanceof Uint8Array)||bytes.byteLength<20||bytes.byteLength>100*1024*1024)throw new Error('Expected a GLB/VRM under 100 MB');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes.byteLength||v.getUint32(16,true)!==0x4e4f534a)throw new Error('Invalid GLB v2 header');
 if(v.getUint32(12,true)>bytes.byteLength-20)throw new Error('Invalid GLB JSON chunk');
 return true;
}
const aliases={
 aa:['aa','a','mouthopen','jawopen','visemeaa','visemea'],blink:['blink','blinkleft','blinkright','eyeblinkleft','eyeblinkright','eyeblink'],
 happy:['happy','joy','smile','mouthsmileleft','mouthsmileright'],
 sad:['sad','sorrow'],angry:['angry','anger'],surprised:['surprised','surprise'],relaxed:['relaxed','fun']
};
export function resolveMorphs(dict={}){
 const result={};
 for(const [raw,index] of Object.entries(dict)){if(!Number.isInteger(index)||index<0)continue;const name=raw.toLowerCase().replace(/[^a-z0-9]/g,'');for(const [semantic,names] of Object.entries(aliases)){if(names.includes(name)){(result[semantic]??=[]).push(index);break;}}}
 return result;
}
