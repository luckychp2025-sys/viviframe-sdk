export const DEFAULT_PROFILE = Object.freeze({
  version: 1, name: 'NERI', language: 'ko', personality: 'friendly', voiceEnabled: false, emotionScale: 1
});
export const MAX_PROFILE_BYTES = 16 * 1024;

// Programmatic input can be partial. Never merge arbitrary properties into persistent state.
export function normalizeProfile(input = {}) {
  if (!input || typeof input !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(input))) {
    throw new TypeError('Expected profile settings');
  }
  const read = key => Object.hasOwn(input, key) ? input[key] : DEFAULT_PROFILE[key];
  const version = read('version'), name = read('name'), language = read('language');
  const personality = read('personality'), voiceEnabled = read('voiceEnabled'), emotionScale = read('emotionScale');
  if (version !== 1) throw new Error('Unsupported profile version');
  if (typeof name !== 'string' || !name.trim() || name.length > 40 || /[\x00-\x1f\x7f]/.test(name)) {
    throw new Error('Use a single-line name of 1–40 characters');
  }
  if (!['ko', 'ja', 'en'].includes(language)) throw new Error('Choose Korean, Japanese or English');
  if (typeof personality !== 'string' || personality.length > 500) throw new Error('Use up to 500 characters for personality');
  if (typeof voiceEnabled !== 'boolean') throw new Error('Voice must be enabled or disabled');
  if (!Number.isFinite(emotionScale) || emotionScale < 0 || emotionScale > 1) {
    throw new Error('Emotion strength must be between 0 and 1');
  }
  return {version, name: name.trim(), language, personality, voiceEnabled, emotionScale};
}

export function serializeProfile(profile) {
  return JSON.stringify(normalizeProfile(profile), null, 2);
}

// A file must match the full schema. Reject unexpected fields before saving anything.
export function parseProfile(json) {
  if (typeof json !== 'string' || json.length > MAX_PROFILE_BYTES ||
      new TextEncoder().encode(json).length > MAX_PROFILE_BYTES) {
    throw new Error('Choose a JSON profile up to 16 KB');
  }
  let input;
  try { input = JSON.parse(json); }
  catch { throw new Error('Invalid profile JSON'); }
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).length !== Object.keys(DEFAULT_PROFILE).length ||
      !Object.keys(DEFAULT_PROFILE).every(key => Object.hasOwn(input, key))) {
    throw new Error('Expected only the six v1 settings. Remove credentials and extra fields.');
  }
  return normalizeProfile(input);
}
