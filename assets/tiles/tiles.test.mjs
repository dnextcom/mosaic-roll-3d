// Contract of the azulejo artwork. Run with: node --test assets/tiles/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { TILES as RULES } from '../../src/core/catalog.js';

const TILES = [
  // common
  'chisel', 'midas', 'aces', 'sixes', 'fourfold',
  // uncommon
  'lowRelief', 'colonnade', 'acanthus', 'doublePair', 'corners', 'glazedSteps',
  // rare
  'saffron', 'emerald', 'terracotta', 'frieze', 'prism', 'patience', 'lattice',
  // epic
  'mortar', 'basalt', 'livingGlaze', 'symmetry', 'chiselDust', 'aceSquare',
  // legendary
  'alhambra', 'filigree', 'stainedGlass', 'nasridStar',
];
const file = (id) => new URL(`./${id}.svg`, import.meta.url);

for (const id of [...TILES, 'cell']) {
  test(`${id}.svg cumple el contrato de arte`, () => {
    assert.ok(existsSync(file(id)), 'missing file');
    const svg = readFileSync(file(id), 'utf8');
    assert.match(svg, /^<svg [^>]*width="512" height="512" viewBox="0 0 512 512"/);
    assert.ok(Buffer.byteLength(svg) < 15 * 1024, `too big: ${Buffer.byteLength(svg)}`);
    assert.doesNotMatch(svg, /<(text|image|filter|style|script|foreignObject)\b|font|@import|url\((?!#)/i);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
    for (const [, ref] of svg.matchAll(/(?:href="|url\()([^")]*)/g)) {
      assert.ok(ref.startsWith('#') && svg.includes(`id="${ref.slice(1)}"`), `bad reference ${ref}`);
    }
  });
}

// What each picture has to show to be understood without reading: numerals (n1), dice (d + colour + value), grey ones (dgrey)
const SHOWS = {
  aces: ['n1'], sixes: ['n6'], fourfold: ['n4', 'd'], lowRelief: ['n1', 'n2', 'n3'], filigree: ['n1', 'n2', 'n3'], aceSquare: ['n1'],
  acanthus: ['n1', 'n2', 'n3'], glazedSteps: ['dmarble1', 'dmarble2', 'dmarble3'], colonnade: ['d'], corners: ['d'],
  doublePair: ['d'], symmetry: ['d'], saffron: ['dsaffron'], emerald: ['demerald'], terracotta: ['dclay', 'dgrey'],
  frieze: ['d'], prism: ['dcobalt', 'dsaffron', 'demerald', 'dclay'], lattice: ['d'], mortar: ['dgrey'], basalt: ['dgrey'], chiselDust: ['dgrey'],
  livingGlaze: ['dgrey', 'dclay'], alhambra: ['d'], stainedGlass: ['dall'], nasridStar: ['d'],
};
for (const [id, marks] of Object.entries(SHOWS)) {
  test(`${id}: el dibujo enseña lo que hace`, () => {
    const svg = readFileSync(file(id), 'utf8');
    for (const mark of marks) assert.match(svg, new RegExp(`href="#${id}-${mark}`), `lacks ${mark}`);
  });
}
test('si el texto nombra un número suelto, el azulejo lo lleva pintado', () => {
  for (const [id, { text }] of Object.entries(RULES)) {
    // "por cada 1, 2 o 3", "solo hay 1, 2 y 3"
    const list = text.match(/(?:cada|hay) (\d(?:, \d)*(?: [oy] \d)?)/)?.[1].match(/\d/g) ?? [];
    for (const n of list) assert.ok(SHOWS[id]?.includes(`n${n}`), `${id}: ${n}`);
  }
});

test('no quedan azulejos fuera del juego', () => {
  const found = readdirSync(new URL('.', import.meta.url)).filter((name) => name.endsWith('.svg'));
  assert.deepEqual(found.sort(), [...TILES, 'cell'].map((id) => `${id}.svg`).sort());
});
