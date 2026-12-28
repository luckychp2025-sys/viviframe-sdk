import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_PROFILE, normalizeProfile, parseProfile, serializeProfile} from 'sei-avatar-sdk';

test('defaults and normalized profiles expose only settings', () => {
  assert.deepEqual(DEFAULT_PROFILE, {
    version: 1, name: 'NERI', language: 'ko', personality: 'friendly', voiceEnabled: false, emotionScale: 1
  });
  assert.ok(Object.isFrozen(DEFAULT_PROFILE));
  const input = {name: ' Neri ', language: 'ja', apiKey: 'discard', model: [42], workspace: {title: 'private'}};
  assert.deepEqual(normalizeProfile(input), {...DEFAULT_PROFILE, name: 'Neri', language: 'ja'});
  assert.equal(serializeProfile(input), serializeProfile(normalizeProfile(input)));
});

test('versioned profile round trip preserves text, explicit false and zero', () => {
  const profile = {...DEFAULT_PROFILE, name: '<b>나</b>', language: 'en', personality: '一\n二', emotionScale: 0};
  assert.deepEqual(parseProfile(serializeProfile(profile)), profile);
  assert.equal(normalizeProfile({personality: '', voiceEnabled: true}).personality, '');
});

test('invalid fields fail without coercion or echoing private values', () => {
  for (const input of [
    null, [], true, new Date(), {version: 2}, {language: 'fr'}, {name: null}, {name: '\t '},
    {name: 'a'.repeat(41)}, {name: 'A\nB'}, {personality: {}}, {personality: '가'.repeat(501)},
    {voiceEnabled: 'false'}, ...[-1, 1.1, Infinity, NaN, '1', null].map(emotionScale => ({emotionScale}))
  ]) assert.throws(() => normalizeProfile(input));
});

test('imports require a complete, bounded versioned document with no extra fields', () => {
  for (const input of [null, 'null', '[]', 'x', '{}', '{"version":1}', ' '.repeat(16385) + serializeProfile({}),
    JSON.stringify({...DEFAULT_PROFILE, apiKey: 'sensitive'}), JSON.stringify({...DEFAULT_PROFILE, mode: 'grok'}),
    'sensitive{', '{"__proto__":{"language":"en"}}']) {
    assert.throws(() => parseProfile(input), error => !error.message.includes('sensitive'));
  }
});
