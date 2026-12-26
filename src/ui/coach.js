import { t } from '../i18n.js';
import { h } from './dom.js';

// Tells a new player what to do next, on top of the game
export class Coach {
  constructor(root) {
    this.root = root;
    this.text = h('p');
    this.skip = h('button', { onclick: () => this.onSkip?.() }, 'Saltar');
    this.card = h('section.coach', { role: 'status' }, this.text, this.skip);
    this.finger = h('i.finger', { 'aria-hidden': 'true' });
    // The finger steps aside while the real one is at work
    addEventListener('pointerdown', () => this.finger.classList.add('away'));
    addEventListener('pointerup', () => this.finger.classList.remove('away'));
  }

  // from, to: points of the screen. Without `to` the finger taps
  show({ text, from, to = from, taps = 1, onSkip }) {
    this.onSkip = onSkip;
    if (this.text.textContent !== t(text) || !this.card.isConnected) {
      this.text.textContent = t(text);
      this.skip.textContent = t('Saltar');
      // A new card, so that the change is noticed
      this.card.remove();
      this.root.append(this.card);
    }
    this.finger.remove();
    this.finger.className = `finger${from === to ? ` tap${taps}` : ' drag'}`;
    for (const [name, value] of Object.entries({ ax: from.x, ay: from.y, bx: to.x, by: to.y })) this.finger.style.setProperty(`--${name}`, `${value}px`);
    this.root.append(this.finger);
  }

  hide() {
    this.card.remove();
    this.finger.remove();
  }

  // Names the things of a new place, each one where it is. A touch anywhere closes them
  marks(list) {
    return new Promise((resolve) => {
      const veil = h('div.marks', { onclick: () => { veil.remove(); resolve(); } },
        list.map(({ x, y, text }) => h('p', { style: `left:${x}px;top:${y}px` }, text)),
        h('small', {}, 'Toca para seguir'));
      this.root.append(veil);
      for (const mark of veil.querySelectorAll('p')) {
        const half = mark.offsetWidth / 2 + 8;
        mark.style.left = `${Math.min(innerWidth - half, Math.max(half, mark.offsetLeft))}px`;
      }
    });
  }
}
