import { BAGS, BOSSES, CELLS, COLOR_NAMES, COMBOS, FACES, LEVELS, RARITY, RECIPES, SPECIALS, SPECIAL_PRICE, TILES, bossText, comboRound, comboText } from '../core/catalog.js';
import { artUrl } from '../scene/assets.js';
import { portrait } from '../scene/portrait.js';
import { h, icon, num } from './dom.js';
import { faceCanvas, recipeSample } from './kilnPanel.js';
import { comboPicture } from './pictures.js';

const price = (n) => h('span.price', {}, num(n));
const card = (picture, name, text, side = null) => h('li', {}, h('div.picture', {}, picture), h('div', {}, h('b', {}, name, side && h('span.side', {}, side)), h('p', {}, text)));

const SECTIONS = {
  Azulejos: () => Object.entries(TILES)
    .sort(([, a], [, b]) => Object.keys(RARITY).indexOf(a.rarity) - Object.keys(RARITY).indexOf(b.rarity))
    .map(([id, t]) => card(h('img', { src: artUrl(id) ?? '', alt: '', loading: 'lazy' }), t.name, t.text, [h(`i.${t.rarity}`, {}, RARITY[t.rarity].name), price(t.price)])),
  Únicos: () => [
    h('li.note', {}, 'Un uso por ronda. Son de todos los colores. Cuestan ', price(SPECIAL_PRICE)),
    ...Object.entries(SPECIALS).map(([id, s]) => card(portrait({ die: { special: id, face: 3, colors: [] } }), s.name, s.text)),
  ],
  Horno: () => Object.entries(RECIPES).map(([id, r]) => card(recipeSample(id, 52), r.name, r.text)),
  Combos: () => [
    h('li.note', {}, 'Dados pegados en una fila o columna, y las escaleras en orden. Los porcentajes aumentan los puntos de la jugada.'),
    ...Object.entries(COMBOS).map(([id, c]) => card(comboPicture(id), c.name, `Cada mejora suma ${comboText(id, c.step)}${comboRound(id) > 1 ? `. Desde la ronda ${comboRound(id)}` : ''}`, comboText(id, c.base))),
  ],
  Dados: () => Object.entries(FACES).map(([color, faces]) => card(portrait({ die: { faces, colors: [color], baked: {}, wild: [], face: 5 } }), `Dado ${COLOR_NAMES[color]}`,
    h('span.dice', {}, faces.map((v) => faceCanvas(v, { colors: [color] }, 26))))),
  Rondas: () => [
    h('li.note', {}, 'Una de cada cuatro rondas es especial.'),
    ...Object.entries(BOSSES).map(([id, b]) => card(null, b.name, bossText(id))),
    h('li.note', {}, 'Casillas especiales, desde el nivel 2.'),
    ...Object.entries(CELLS).map(([id, c]) => card(portrait({ cell: { id, color: 'cobalt' } }), c.name, c.text)),
  ],
  Bolsas: () => [
    ...Object.entries(BAGS).map(([id, b], i, all) => card(portrait({ model: `bag_${id}` }), b.name, i ? `${b.text}. Se abre al ganar con la ${all[i - 1][1].name}` : b.text)),
    h('li.note', {}, 'Cada bolsa tiene seis niveles. Ganar uno abre el siguiente, y sus cambios se suman.'),
    ...LEVELS.map((l, i) => card(portrait({ model: `level_${i}` }), `${i + 1}. ${l.name}`, i === LEVELS.length - 1 ? `${l.text}. Con la ${BAGS.classic.name}, objetivos +${Math.round((BAGS.classic.last - 1) * 100)}%` : l.text)),
  ],
};

// Everything in the game at a glance, one section per tab
export function openCatalogue(root, onClose) {
  const list = h('ul');
  const tabs = h('nav', {}, Object.keys(SECTIONS).map((name) => h('button', { onclick: () => show(name) }, name)));
  const show = (name) => {
    [...tabs.children].forEach((b) => b.classList.toggle('on', b.textContent === name));
    list.className = ['Azulejos', 'Únicos', 'Bolsas'].includes(name) ? 'big' : '';
    list.replaceChildren(...SECTIONS[name]());
    list.scrollTop = 0;
  };
  const panel = h('section.catalogue', { role: 'dialog', 'aria-label': 'Catálogo' },
    h('header', {}, h('h1', {}, 'Catálogo'), h('button.round-button', { 'aria-label': 'Cerrar', onclick: () => { panel.remove(); onClose?.(); } }, icon('close'))),
    tabs, h('i.strip'), list);
  root.append(panel);
  show('Azulejos');
}
