const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const tts = require('./textToSpeechService');

describe('TTS voice params', () => {
  it('never sends ssmlGender together with a named voice', () => {
    // Google rejects the whole request (INVALID_ARGUMENT) when the requested
    // gender disagrees with the named voice. The name already decides the voice.
    const named = Object.entries(tts.voices).filter(([, v]) => v.name);
    assert.ok(named.length > 0);

    for (const [languageCode, voice] of named) {
      const params = tts.buildVoiceParams(languageCode);
      assert.equal(params.name, voice.name, languageCode);
      assert.equal('ssmlGender' in params, false, `${languageCode} sends ssmlGender with ${voice.name}`);
    }
  });

  it('asks for a male voice when no voice name is configured', () => {
    const params = tts.buildVoiceParams('xx-XX');
    assert.equal(params.languageCode, 'xx-XX');
    assert.equal(params.ssmlGender, 'MALE');
    assert.equal('name' in params, false);
  });

  it('does not use voices that Google reports as female for the male voice table', () => {
    // Verified against the Cloud Text-to-Speech voices.list catalog.
    const knownFemale = ['hi-IN-Neural2-D', 'hi-IN-Neural2-A', 'mr-IN-Wavenet-C'];
    const used = Object.values(tts.voices).map((v) => v.name);
    for (const name of knownFemale) {
      assert.equal(used.includes(name), false, `${name} is a female voice`);
    }
  });
});
