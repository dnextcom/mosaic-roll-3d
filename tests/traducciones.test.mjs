// Checks that texts built from templates are translated in every language.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comboCatalog } from '../catalogo.js';

// idioma.js reads the language from the URL and from localStorage when it loads.
globalThis.localStorage = { getItem: () => null, setItem: () => {} };

async function loadLanguage(lang) {
  globalThis.location = { search: `?lang=${lang}` };
  // A distinct query string gives a fresh module instance for each language.
  return import(`../idioma.js?test-lang=${lang}`);
}

const spanish = await loadLanguage('es');

for (const lang of ['ca', 'en', 'fr']) {
  const translated = await loadLanguage(lang);
  test(`los textos de mejora de combo están traducidos (${lang})`, () => {
    for (const key of Object.keys(comboCatalog)) {
      const original = spanish.displayComboGain(key, 2);
      assert.notEqual(translated.displayComboGain(key, 2), original, `"${key}" upgrade text is still in Spanish`);
    }
  });
}
