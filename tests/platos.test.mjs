// Checks the strip of plates that shows the combinations of the current play.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// coleccion.js loads idioma.js, which reads the language from the URL and from localStorage.
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.location = { search: '?lang=es' };
const { comboTotals } = await import('../coleccion.js');

test('la tira de platos suma cada combinación una sola vez y respeta el orden de la jugada', () => {
  const score = { numberSteps: [{ combo: 'pair', points: 6 }, { name: 'Midas', points: 4 }, { combo: 'pair', points: 6 }], colorSteps: [{ combo: 'mono', add: 40 }] };
  assert.deepEqual(comboTotals(score), [{ key: 'pair', points: 12, add: 0, count: 2 }, { key: 'mono', points: 0, add: 40, count: 1 }]);
});
