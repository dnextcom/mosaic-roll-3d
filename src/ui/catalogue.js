import { BAGS, BOSSES, CELLS, COLOR_NAMES, COMBOS, FACES, LEVELS, RARITY, RECIPES, SPECIALS, SPECIAL_PRICE, TILES, bossText, comboGain, comboRound, comboText } from '../core/catalog.js';
import { artUrl, bossUrl } from '../scene/assets.js';
import { portrait } from '../scene/portrait.js';
import { capital, msg, t } from '../i18n.js';
import { h, icon, num } from './dom.js';
import { comboPicture, effectPicture, faceCanvas, rarity } from './pictures.js';

const price = (n) => h('span.price', {}, num(n));
const card = (picture, name, text, side = null) => h('li', {}, h('div.picture', {}, picture), h('div', {}, h('b', {}, name, side && h('span.side', {}, side)), [text].flat().map((t) => (typeof t === 'string' ? h('p', {}, t) : t))));

const SECTIONS = {
  Azulejos: () => Object.entries(TILES)
    .sort(([, a], [, b]) => Object.keys(RARITY).indexOf(a.rarity) - Object.keys(RARITY).indexOf(b.rarity))
    .map(([id, t]) => card(h('img', { src: artUrl(id) ?? '', alt: '', loading: 'lazy', style: `--rarity:${RARITY[t.rarity].tone}` }), t.name, t.text, [rarity(t.rarity), price(t.price)])),
  Únicos: () => [
    h('li.note', {}, 'Se usan una vez por ronda y cuentan como todos los colores. Llega uno a la tienda después de cada jefe. Cuestan ', price(SPECIAL_PRICE)),
    ...Object.entries(SPECIALS).map(([id, s]) => card(portrait({ die: { special: id, face: 3, colors: [] } }), s.name, [s.text, effectPicture(id, 26)])),
  ],
  Horno: () => Object.entries(RECIPES).map(([id, r]) => card(null, r.name, [r.text, effectPicture(id, 28)])),
  Combos: () => [
    h('li.note', {}, 'Dados pegados en una fila o columna, y las escaleras en orden. Los porcentajes aumentan los puntos de la jugada.'),
    ...Object.entries(COMBOS).map(([id, c]) => card(comboPicture(id), c.name, `${t(c.text)}. ${msg`Cada mejora: ${comboGain(id, c.step)}`}${comboRound(id) > 1 ? `. ${msg`Desde la ronda ${comboRound(id)}`}` : ''}`, comboText(id, c.base))),
  ],
  Dados: () => Object.entries(FACES).map(([color, faces]) => card(portrait({ die: { faces, colors: [color], baked: {}, wild: [], face: 5 } }), capital(msg`Dado ${t(COLOR_NAMES[color])}`),
    h('span.dice', {}, faces.map((v) => faceCanvas(v, { colors: [color] }, 26))))),
  Rondas: () => [
    h('li.note', {}, 'Cada cuatro rondas te espera un jefe, con una regla que cambia esa ronda. Al superarlo, la tienda trae un dado único.'),
    ...Object.entries(BOSSES).map(([id, b]) => card(h('img', { src: bossUrl(id), alt: '', loading: 'lazy' }), b.name, bossText(id))),
    h('li.note', {}, 'Casillas especiales, desde el nivel 2.'),
    ...Object.entries(CELLS).map(([id, c]) => card(portrait({ cell: { id, color: 'cobalt' } }), c.name, c.text)),
  ],
  Bolsas: () => [
    ...Object.entries(BAGS).map(([id, b], i, all) => card(portrait({ model: `bag_${id}` }), b.name, i ? `${t(b.text)}. ${msg`Se abre al ganar con: ${t(all[i - 1][1].name)}`}` : b.text)),
    h('li.note', {}, 'Cada bolsa tiene seis niveles. Ganar uno abre el siguiente, y sus cambios se suman.'),
    ...LEVELS.map((l, i) => card(portrait({ model: `level_${i}` }), `${i + 1}. ${t(l.name)}`, i === LEVELS.length - 1 ? `${t(l.text)}. ${msg`${t(BAGS.classic.name)}: los objetivos solo piden un ${Math.round((BAGS.classic.last - 1) * 100)}% más`}` : l.text)),
  ],
};

// Everything in the game at a glance, one section per tab
export function openCatalogue(root, onClose) {
  const list = h('ul');
  const tabs = h('nav', {}, Object.keys(SECTIONS).map((name) => h('button', { 'data-name': name, onclick: () => show(name) }, name)));
  const show = (name) => {
    [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.name === name));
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
