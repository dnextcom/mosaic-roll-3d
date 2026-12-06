// Short page-by-page guides: one big picture, a title and one sentence per page.
import { t, message } from './idioma.js?v=esmaltes-34';
import { diePicture, plateArt } from './arte.js?v=esmaltes-34';
import { colorDie } from './catalogo.js?v=esmaltes-34';
import { difficulties, rerollPrice } from './reglas.js?v=esmaltes-34';

const seenKey = name => `mosaic-roll/3d-web-v2/guide-${name}`;
const arrow = { arrow: true };

// Faces are indices into the die's faces: colorDie(0) shows 4 on face 3, colorDie(3) shows 5 on face 4.
const guides = {
  intro: {
    last: 'A jugar',
    pages: () => [
      { pics: [diePicture(colorDie(0), 3), diePicture(colorDie(1), 2), diePicture(colorDie(2), 4)],
        title: 'Coloca tus dados', text: 'Arrastra un dado de la mano a una casilla, o tócalo y toca la casilla. Puedes moverlo hasta que puntúes.' },
      { pics: [plateArt('pair').url, plateArt('straight').url],
        title: 'Los números suman', text: 'Parejas, tríos, escaleras y líneas llenas dan puntos base.' },
      { pics: [plateArt('mono').url, plateArt('chromatic').url],
        title: 'Los colores multiplican', text: 'Una línea de un solo color, o de colores todos distintos, multiplica la jugada.' },
      { pics: [diePicture(colorDie(3), 4), arrow, diePicture(colorDie(3), 4, true)],
        title: 'Lo puntuado se vuelve piedra', text: 'La piedra ocupa su casilla. Tócala para romperla con el cincel.' },
      { pics: [diePicture(colorDie(0), 0), arrow, diePicture(colorDie(0), 5), { coin: rerollPrice(0) }],
        title: '¿Mala mano?', text: message`Relanza toda la mano por oro. Cada vez cuesta más en el mismo mosaico: ${[0, 1, 2, 3].map(rerollPrice).join(', ')}…` },
      { pics: [{ word: '55' }],
        title: 'Llega a la meta', text: 'Antes de quedarte sin turnos. Entre mosaico y mosaico, el zoco.' },
    ],
  },
  oven: {
    last: 'Entendido',
    pages: () => [
      { pics: [diePicture(colorDie(0), 3), arrow, diePicture({ ...colorDie(0), boost: 63, boostMult: 2 }, 3)],
        title: 'El horno mejora un dado', text: 'Para siempre: el dado vuelve a tu bolsa ya mejorado.' },
      { pics: [diePicture({ ...colorDie(1), wild: 1 }, 0), diePicture({ ...colorDie(3), gild: 63 }, 4), diePicture({ ...colorDie(0), second: 3 }, 3)],
        title: 'Elige receta y dado', text: 'Cada visita trae sus recetas. Elige una y el dado de tu bolsa que la recibe.' },
      { pics: [{ word: '1×' }],
        title: 'Una vez por visita', text: message`Si ninguna receta te convence, no lo uses: no pierdes nada. Es gratis; desde ${t(difficulties[3].name)} cuesta 3 de oro.` },
    ],
  },
};

export const seenGuide = name => { try { return localStorage.getItem(seenKey(name)) === '1'; } catch { return false; } };
const markSeen = name => { try { localStorage.setItem(seenKey(name), '1'); } catch { /* The guide simply shows again next time. */ } };

let element = null;
let state = null;

function ensureElement() {
  if (element) return element;
  // Its own modal dialog, so it can open on top of the market or the game dialogs.
  element = document.createElement('dialog');
  element.className = 'guide';
  element.setAttribute('aria-labelledby', 'guide-title');
  element.addEventListener('click', event => {
    const button = event.target.closest('[data-guide]');
    if (button?.dataset.guide === 'next') turn(1);
    else if (button?.dataset.guide === 'back') turn(-1);
    else if (button?.dataset.guide === 'skip') close();
    else if (button?.dataset.guide === 'more') { const more = state?.more; close(); more?.open(); }
  });
  element.addEventListener('cancel', event => { event.preventDefault(); close(); });
  element.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') turn(1);
    else if (event.key === 'ArrowLeft') turn(-1);
  });
  document.body.append(element);
  return element;
}

function picture(item) {
  if (item.arrow) return '<span class="guide-arrow" aria-hidden="true">→</span>';
  if (item.word) return `<b class="guide-word">${item.word}</b>`;
  if (item.coin) return `<b class="guide-coin" aria-label="${message`${item.coin} de oro`}">${item.coin}</b>`;
  return `<img src="${item}" alt="">`;
}

function draw() {
  const guide = guides[state.name];
  const pages = state.pages;
  const page = pages[state.page];
  const last = state.page === pages.length - 1;
  element.innerHTML = `<div class="guide-card">
      <div class="guide-pics">${page.pics.map(picture).join('')}</div>
      <h2 id="guide-title">${t(page.title)}</h2>
      <p>${t(page.text)}</p>
      <div class="guide-dots" aria-hidden="true">${pages.map((_, index) => `<i${index === state.page ? ' class="on"' : ''}></i>`).join('')}</div>
      <p class="sr-only">${message`Página ${state.page + 1} de ${pages.length}`}</p>
      ${last && state.more ? `<button type="button" class="guide-more" data-guide="more">${state.more.label}</button>` : ''}
      <div class="guide-bar">
        ${state.page ? `<button type="button" class="btn btn-quiet" data-guide="back">${t('Atrás')}</button>` : `<button type="button" class="btn btn-quiet" data-guide="skip">${t('Saltar')}</button>`}
        <button type="button" class="btn btn-gold" data-guide="next">${t(last ? guide.last : 'Siguiente')}</button>
      </div>
    </div>`;
  element.querySelector('[data-guide="next"]').focus({ preventScroll: true });
}

function turn(step) {
  if (!state) return;
  const next = state.page + step;
  if (next >= state.pages.length) close();
  else if (next >= 0) { state.page = next; draw(); }
}

function close() {
  if (!state) return;
  const { name, onClose } = state;
  state = null;
  markSeen(name);
  element.close();
  onClose?.();
}

// `more` adds a link on the last page, e.g. { label: 'Reglas completas', open: () => … }.
export function showGuide(name, onClose = null, more = null) {
  if (!guides[name] || typeof document === 'undefined') return false;
  ensureElement();
  state = { name, page: 0, pages: guides[name].pages(), onClose, more };
  draw();
  if (!element.open) element.showModal();
  return true;
}

// Opens the guide only the first time; returns whether it opened.
export const showGuideOnce = (name, onClose = null) => !seenGuide(name) && showGuide(name, onClose);

export const guideOpen = () => Boolean(element?.open);
