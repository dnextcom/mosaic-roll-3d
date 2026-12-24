// Contract of the azulejo artwork. Run with: node --test assets/tiles/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { TILES } from '../../src/core/catalog.js';

const file = (id) => new URL(`./${id}.svg`, import.meta.url);

for (const id of [...Object.keys(TILES), 'cell']) {
  test(`${id}.svg cumple el contrato de arte`, () => {
    assert.ok(existsSync(file(id)), 'missing file');
    const svg = readFileSync(file(id), 'utf8');
    assert.match(svg, /^<svg [^>]*width="512" height="512" viewBox="0 0 512 512"/);
    assert.ok(Buffer.byteLength(svg) < 15 * 1024, `too big: ${Buffer.byteLength(svg)}`);
    assert.doesNotMatch(svg, /<(text|image|filter|style|script|foreignObject)\b|font|@import|url\((?!#)/i);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
    for (const [, ref] of svg.matchAll(/href="([^"]*)"/g)) {
      assert.ok(ref.startsWith('#') && svg.includes(`id="${ref.slice(1)}"`), `bad reference ${ref}`);
    }
  });
}
