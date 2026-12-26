import { locale, t } from '../i18n.js';

// Every text of the interface goes through here, so this is where it changes language
export function h(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const node = document.createElement(name || 'div');
  if (classes.length) node.className = classes.join(' ');
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'style') node[key] = value;
    else if (value !== undefined && value !== false) node.setAttribute(key, key === 'aria-label' ? t(value) : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false).map(t));
  return node;
}

const PATHS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  list: 'M4 6h10M4 12h10M4 18h10M18 6h2M18 12h2M18 18h2',
  left: 'M14 6l-6 6 6 6',
  right: 'M10 6l6 6-6 6',
  close: 'M6 6l12 12M18 6L6 18',
  fire: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2.5 1.5-4 2.5-5.5C9 10 10 11 10.5 12 12 9.5 12.5 6 12 3z',
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}

const formats = {};
export const num = (n) => (formats[locale()] ??= new Intl.NumberFormat(locale(), { maximumFractionDigits: 2, useGrouping: true })).format(n);
