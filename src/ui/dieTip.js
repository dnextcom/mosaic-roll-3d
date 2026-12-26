import { ALL_COLORS, COLOR_NAMES, RECIPES, SPECIALS } from '../core/catalog.js';
import { capital, msg, t } from '../i18n.js';
import { h } from './dom.js';
import { facesOf } from './kilnPanel.js';
import { effectPicture } from './pictures.js';

function nameOf({ colors }) {
  if (colors.length === ALL_COLORS.length) return 'Dado de todos los colores';
  const names = colors.map((c) => t(COLOR_NAMES[c]));
  return capital(names.length > 1 ? msg`Dado ${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}` : msg`Dado ${names[0]}`);
}

// The card of a die, whether it comes from the bag, the hand or the board
export function dieTip(die, grey = false) {
  const spent = 'Está gris: ya no suma, pero su número sirve para combos';
  if (die.special) {
    const { name, text } = SPECIALS[die.special];
    return { title: name, text, body: effectPicture(die.special), note: grey ? spent : 'Se usa una vez por ronda' };
  }
  const work = Object.keys(die.baked).filter((id) => RECIPES[id]);
  return {
    title: nameOf(die),
    body: h('div.carries', {}, facesOf(die, 30), work.map((id) => h('p', {}, h('b', {}, RECIPES[id].name), RECIPES[id].text))),
    note: grey ? spent : work.length ? null : 'Sin mejoras del horno',
  };
}
