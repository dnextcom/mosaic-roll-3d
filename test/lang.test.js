import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as catalog from '../src/core/catalog.js';
import { LESSON_TEXTS } from '../src/core/lesson.js';
import { LEVELS as QUALITIES } from '../src/scene/quality.js';
import { LANGUAGES, detect, msg, speak, t } from '../src/i18n.js';

const files = ['../src/', '../src/ui/', '../src/scene/', '../src/core/'].flatMap((dir) => readdirSync(new URL(dir, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL(dir + f, import.meta.url), 'utf8')));
// msg`...` in the code, as the keys they look for
const templates = files.flatMap((code) => [...code.matchAll(/(?<![\w/] )msg`((?:[^`$]|\$\{(?:[^{}]|\{[^{}]*\})*\})*)`/g)].map(([, text]) => {
  let n = 0;
  return text.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, () => `{${n++}}`);
}));
const { BAGS, BOSSES, CELLS, COLOR_NAMES, COMBOS, LEVELS, RARITY, RECIPES, SPECIALS, TILES } = catalog;
const pieces = [BAGS, BOSSES, CELLS, COMBOS, LEVELS, RARITY, RECIPES, SPECIALS, TILES].flatMap((list) => Object.values(list)).flatMap(({ name, text, general }) => [name, text, general].filter(Boolean));
const needed = [...new Set([...templates, ...pieces, ...Object.values(COLOR_NAMES), ...LESSON_TEXTS, ...QUALITIES.map((q) => q.name)])];
const marks = (text) => (text.match(/\{\w+\}|\d+%?/g) ?? []).sort().join();

describe('idiomas', () => {
  test('se elige el primero del aparato que el juego sepa hablar', () => {
    assert.equal(detect(['fr-CA', 'en']), 'fr');
    assert.equal(detect(['ca-ES', 'es']), 'ca');
    assert.equal(detect(['es-MX']), 'es');
    assert.equal(detect(['gl-ES', 'en']), 'es');
    assert.equal(detect(['de-DE', 'en-US']), 'en');
    assert.equal(detect(['ja']), 'en');
    assert.equal(detect([]), 'es');
  });
  for (const id of Object.keys(LANGUAGES).filter((l) => l !== 'es')) {
    test(`${LANGUAGES[id]}: están todos los textos, con sus números y sus huecos`, async () => {
      const { default: words } = await import(`../src/lang/${id}.js`);
      assert.deepEqual(needed.filter((text) => !words[text]), []);
      for (const [from, to] of Object.entries(words)) assert.equal(marks(to), marks(from), `${from} → ${to}`);
      for (const text of Object.values(words)) assert.doesNotMatch(text, /×/);
    });
  }
  test('las frases con huecos se traducen enteras', async () => {
    await speak('en');
    assert.equal(msg`Ronda ${3} de ${16}`, 'Round 3 of 16');
    assert.equal(t('Comprar '), 'Buy ');
    assert.equal(catalog.bossText('eclipse', 'clay').includes('red'), true);
    assert.equal(catalog.comboGain('pair', 6), '+6 points');
    assert.ok(catalog.levelChanges('classic', 5).some((text) => text.includes('15%')));
    await speak('es');
    assert.equal(msg`Ronda ${3} de ${16}`, 'Ronda 3 de 16');
    assert.equal(t('Comprar '), 'Comprar ');
  });
});
