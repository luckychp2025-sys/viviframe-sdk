import {test} from 'node:test';import assert from 'node:assert/strict';
import {makeGrokRequest,parseGrokResult,askProvider} from '../src/conversation.js';
test('Grok request uses stateless structured response and bounded input',()=>{
 const r=makeGrokRequest(' hello ');assert.equal(r.store,false);assert.equal(r.input[1].content,'hello');assert.equal(r.text.format.type,'json_schema');assert.ok(!('apiKey' in r));assert.throws(()=>makeGrokRequest(''));
});
test('Grok result extracts typed reply and rejects missing content',()=>{
 const result={output:[{type:'reasoning'},{type:'message',content:[{type:'output_text',text:'{"text":"Hello","emotion":"happy","intensity":0.8}'}]}]};assert.deepEqual(parseGrokResult(result),{text:'Hello',emotion:'happy',intensity:.8});assert.throws(()=>parseGrokResult({output:[]}));
});
test('offline provider never invokes fetch',async()=>{const res=await askProvider('hello',{mode:'mock',fetchImpl:()=>{throw Error('unexpected network')}});assert.equal(res.emotion,'happy')});
test('live provider error is explicit and not silently replaced with mock',async()=>{await assert.rejects(askProvider('hello',{mode:'grok',fetchImpl:async()=>({ok:false,json:async()=>({error:'Grok is disabled'})})}),/Grok is disabled/)});
test('browser voice selection never chooses a remote voice',async()=>{
 const {selectLocalVoice}=await import('../src/conversation.js');
 const voices=[{lang:'ko-KR',localService:false},{lang:'ko-KR',localService:true}];
 assert.equal(selectLocalVoice(voices,'ko-KR'),voices[1]);
 assert.equal(selectLocalVoice([{lang:'ko-KR',localService:false}],'ko-KR'),null);
});
