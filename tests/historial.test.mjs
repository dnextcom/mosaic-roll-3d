// Checks how the workshop history renders the faces of bought dice.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// coleccion.js loads idioma.js, which reads the language from the URL and from localStorage.
globalThis.localStorage = { getItem: () => null, setItem: () => {} };
globalThis.location = { search: '?lang=es' };
const { historyMarkup } = await import('../coleccion.js');
const { uniqueDice } = await import('../unicos.js');

const bought = key => ({ stage: 2, action: 'Dado único comprado', item: uniqueDice[key].name, faces: [...uniqueDice[key].faces], gold: -12 });
const facesOf = markup => markup.match(/aria-label="Caras del dado">([^<]*)</)[1];

test('el historial muestra las caras del Pico como flechas', () => {
  assert.equal(facesOf(historyMarkup([bought('pick')])), '← · → · ↑ · ↓ · ┼ · ═');
});

test('el historial no confunde a la Matriz con el Mercader aunque tengan las mismas caras', () => {
  assert.equal(facesOf(historyMarkup([bought('matrix')])), '1 · 2 · 2 · 3 · 3 · 4');
  assert.equal(facesOf(historyMarkup([bought('merchant')])), '+1 oro · +2 oro · +2 oro · +3 oro · +3 oro · +4 oro');
});

test('el historial escapa el HTML de las caras', () => {
  const entry = { ...bought('bud'), faces: ['<b>', 1, 1, 2, 2, 3] };
  assert.ok(!historyMarkup([entry]).includes('<b>'));
});
