import {EMOTIONS,validateMessage,normalizeReply,mockReply} from './core.js';
export function makeGrokRequest(message,history=[]){
 const input=[{role:'system',content:'You are the dialogue layer of an original adult fictional avatar assistant. Be kind, concise, and helpful. Do not claim to take real-world actions. Respond in the user language. Select an appropriate avatar emotion and intensity. Do not request secrets. Output schema only.'}];
 for(const h of history.slice(-8))if((h.role==='user'||h.role==='assistant')&&typeof h.text==='string'&&h.text.trim())input.push({role:h.role,content:h.text.slice(0,1000)});
 input.push({role:'user',content:validateMessage(message)});
 return {model:'grok-4.7',store:false,input,max_output_tokens:350,text:{format:{type:'json_schema',name:'avatar_reply',schema:{type:'object',properties:{text:{type:'string',minLength:1,maxLength:1000},emotion:{type:'string',enum:EMOTIONS},intensity:{type:'number',minimum:0,maximum:1}},required:['text','emotion','intensity'],additionalProperties:false}}}};
}
export function parseGrokResult(result){
 const text=result.output?.flatMap(x=>x.type==='message'?x.content??[]:[]).filter(x=>x.type==='output_text').map(x=>x.text).join('');
 if(!text)throw new Error('Grok returned no usable reply');
 return normalizeReply(JSON.parse(text));
}
export async function askProvider(message,{mode='mock',history=[],signal,fetchImpl=globalThis.fetch}={}){
 const valid=validateMessage(message);if(mode==='mock')return mockReply(valid);
 if(mode!=='grok')throw new Error('Unknown provider');
 const r=await fetchImpl('/api/reply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:valid,history:history.slice(-8)}),signal});
 let payload;try{payload=await r.json()}catch{throw new Error('Local Grok server unavailable; start npm run server.')}
 if(!r.ok)throw new Error(payload.error||'Grok request failed');
 return normalizeReply(payload.reply);
}
/** Restrict the demonstration to voices declared local by the browser. */
export function selectLocalVoice(voices,lang){
 const v=Array.from(voices??[]).filter(x=>x.localService===true&&typeof x.lang==='string');
 return v.find(x=>x.lang.toLowerCase()===lang.toLowerCase())??v.find(x=>x.lang.split('-')[0].toLowerCase()===lang.split('-')[0].toLowerCase())??null;
}
