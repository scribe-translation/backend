const crypto = require('crypto');

/**
 * The same spoken utterance can reach the server from more than one path
 * (Deepgram/Google final, the speaker's silence-triggered "manualFinal", the
 * force-finalize safety net). Those must not be translated twice.
 *
 * A speaker legitimately repeating a phrase ("Amen." ... "Amen.") must not be
 * swallowed, though. So:
 *  - the same utterance from a DIFFERENT path within CROSS_ORIGIN_WINDOW_MS is a duplicate
 *  - an identical result from the SAME path is only an artifact if it lands
 *    within SAME_ORIGIN_WINDOW_MS; real speech can't repeat that quickly.
 */
const CROSS_ORIGIN_WINDOW_MS = 10_000;
const SAME_ORIGIN_WINDOW_MS = 1_500;

function normalize(text) {
  const trimmed = (text || '').trim().toLowerCase();
  const stripped = trimmed
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped || trimmed;
}

function hash(text) {
  return crypto.createHash('md5').update(normalize(text)).digest('hex');
}

function createFinalDedupe({ now = Date.now } = {}) {
  // socketId -> Map<key, { at, origin }>
  const bySocket = new Map();

  const keyFor = ({ bubbleId, transcript }) => `${bubbleId || ''}:${hash(transcript)}`;

  function prune(entries, at) {
    for (const [key, entry] of entries) {
      if (at - entry.at >= CROSS_ORIGIN_WINDOW_MS) {
        entries.delete(key);
      }
    }
  }

  return {
    isDuplicate({ socketId, bubbleId, transcript, origin }) {
      if (!(transcript || '').trim()) {
        return true;
      }

      const previous = bySocket.get(socketId)?.get(keyFor({ bubbleId, transcript }));
      if (!previous) {
        return false;
      }

      const age = now() - previous.at;
      if (previous.origin !== origin) {
        return age < CROSS_ORIGIN_WINDOW_MS;
      }
      return age < SAME_ORIGIN_WINDOW_MS;
    },

    record({ socketId, bubbleId, transcript, origin }) {
      if (!(transcript || '').trim()) {
        return;
      }

      const at = now();
      let entries = bySocket.get(socketId);
      if (!entries) {
        entries = new Map();
        bySocket.set(socketId, entries);
      }
      prune(entries, at);
      entries.set(keyFor({ bubbleId, transcript }), { at, origin });
    },

    clearSocket(socketId) {
      bySocket.delete(socketId);
    },

    size() {
      let total = 0;
      for (const entries of bySocket.values()) {
        total += entries.size;
      }
      return total;
    },
  };
}

module.exports = {
  createFinalDedupe,
  CROSS_ORIGIN_WINDOW_MS,
  SAME_ORIGIN_WINDOW_MS,
};
