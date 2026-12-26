// The game is written in Spanish, and each text is the key of its translations. Names are in their own language
export const LANGUAGES = { es: 'Español', ca: 'Valencià', en: 'English', fr: 'Français' };
const LOCALES = { es: 'es-ES', ca: 'ca-ES', en: 'en-GB', fr: 'fr-FR' };
const LOADERS = { ca: () => import('./lang/ca.js'), en: () => import('./lang/en.js'), fr: () => import('./lang/fr.js') };

let current = 'es';
let words = {};
const translations = new Set();
// Texts without a translation, to find them while testing
export const missing = new Set();

export const language = () => current;
export const locale = () => LOCALES[current];

// The first language of the device that the game speaks. Close relatives of Spanish get Spanish, and the rest English
export function detect(preferred = []) {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    if (LANGUAGES[base]) return base;
    if (['gl', 'eu', 'ast', 'an'].includes(base)) return 'es';
  }
  return preferred.length ? 'en' : 'es';
}

export async function speak(id) {
  words = LOADERS[id] ? (await LOADERS[id]()).default : {};
  current = LANGUAGES[id] ? id : 'es';
  translations.clear();
  missing.clear();
}

export function t(text) {
  if (current === 'es' || typeof text !== 'string') return text;
  const [, before, core, after] = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
  const found = words[core];
  if (found === undefined) {
    if (/\p{L}{2}/u.test(core) && !translations.has(core)) missing.add(core);
    return text;
  }
  translations.add(found);
  return before + found + after;
}

// For names made of others, that in some languages do not start with the noun
export function capital(text) {
  const result = text[0].toUpperCase() + text.slice(1);
  translations.add(result);
  return result;
}

// msg`Ronda ${1} de ${16}` looks for 'Ronda {0} de {1}'
export function msg(parts, ...values) {
  const text = t(parts.reduce((all, part, i) => `${all}{${i - 1}}${part}`)).replace(/\{(\d)\}/g, (_, i) => values[i]);
  translations.add(text);
  return text;
}
