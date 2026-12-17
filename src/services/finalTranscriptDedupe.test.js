const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const {
  createFinalDedupe,
  CROSS_ORIGIN_WINDOW_MS,
  SAME_ORIGIN_WINDOW_MS,
} = require('./finalTranscriptDedupe');

function setup() {
  let now = 1_000_000;
  const dedupe = createFinalDedupe({ now: () => now });
  const advance = (ms) => {
    now += ms;
  };
  const final = (overrides = {}) => ({
    socketId: 's1',
    bubbleId: 'b1',
    transcript: 'Amen.',
    origin: 'sttFinal',
    ...overrides,
  });
  return { dedupe, advance, final };
}

describe('finalTranscriptDedupe', () => {
  it('lets a real repeated phrase through after the artifact window', () => {
    const { dedupe, advance, final } = setup();
    dedupe.record(final());
    advance(SAME_ORIGIN_WINDOW_MS + 500);
    assert.equal(dedupe.isDuplicate(final()), false);
  });

  it('suppresses an identical result from the same path within the artifact window', () => {
    const { dedupe, advance, final } = setup();
    dedupe.record(final());
    advance(SAME_ORIGIN_WINDOW_MS - 100);
    assert.equal(dedupe.isDuplicate(final()), true);
  });

  it('suppresses the same utterance arriving from a different path within 10s', () => {
    const { dedupe, advance, final } = setup();
    dedupe.record(final({ origin: 'manualFinal' }));
    advance(CROSS_ORIGIN_WINDOW_MS - 1000);
    assert.equal(dedupe.isDuplicate(final({ origin: 'sttFinal' })), true);
  });

  it('treats punctuation and case differences between paths as the same utterance', () => {
    const { dedupe, final } = setup();
    dedupe.record(final({ origin: 'manualFinal', transcript: 'hello world' }));
    assert.equal(
      dedupe.isDuplicate(final({ origin: 'sttFinal', transcript: 'Hello, world.' })),
      true
    );
  });

  it('allows the same text from a different path once the 10s window has passed', () => {
    const { dedupe, advance, final } = setup();
    dedupe.record(final({ origin: 'manualFinal' }));
    advance(CROSS_ORIGIN_WINDOW_MS + 1);
    assert.equal(dedupe.isDuplicate(final({ origin: 'sttFinal' })), false);
  });

  it('keeps sockets and different text independent', () => {
    const { dedupe, final } = setup();
    dedupe.record(final());
    assert.equal(dedupe.isDuplicate(final({ socketId: 's2' })), false);
    assert.equal(dedupe.isDuplicate(final({ transcript: 'Thank you.' })), false);
  });

  it('forgets a socket on clearSocket', () => {
    const { dedupe, final } = setup();
    dedupe.record(final());
    dedupe.clearSocket('s1');
    assert.equal(dedupe.isDuplicate(final()), false);
  });

  it('reports how many utterances it is tracking and drops expired ones', () => {
    const { dedupe, advance, final } = setup();
    dedupe.record(final());
    dedupe.record(final({ transcript: 'Thank you.' }));
    assert.equal(dedupe.size(), 2);

    advance(CROSS_ORIGIN_WINDOW_MS + 1);
    dedupe.record(final({ transcript: 'Next.' }));
    assert.equal(dedupe.size(), 1);
  });

  it('treats empty text as a duplicate so it is never processed', () => {
    const { dedupe, final } = setup();
    assert.equal(dedupe.isDuplicate(final({ transcript: '   ' })), true);
  });
});
