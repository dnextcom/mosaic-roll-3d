import { BOSSES, COMBOS, FINAL_ROUND, bossText, comboRound, comboText, comboValue, percent } from '../core/catalog.js';
import { bossUrl } from '../scene/assets.js';
import { msg, t } from '../i18n.js';
import { h, icon, num } from './dom.js';
import { comboPicture } from './pictures.js';

export class Hud {
  constructor(root) {
    this.root = root;
    this.top = h('header.top');
    this.bottom = h('footer.bottom');
    this.over = h('div.over');
    root.append(this.top, this.bottom, this.over);
    this.shown = { score: 0, gold: 0 };
  }

  count(node, key, to) {
    const from = this.shown[key];
    this.shown[key] = to;
    if (from === to) { node.textContent = num(to); return; }
    const start = performance.now();
    const step = (now) => {
      if (this.shown[key] !== to) return;
      const k = Math.min(1, (now - start) / 450);
      node.textContent = num(Math.round(from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  gold(run) {
    const amount = h('b');
    this.count(amount, 'gold', run.gold);
    return h('div.gold', { 'aria-label': 'Oro' }, h('i.coin'), amount);
  }

  play(run, { onEnd, onCombos, onMenu }) {
    const score = h('b.score');
    this.count(score, 'score', run.score);
    this.top.replaceChildren(
      h('button.round-button', { onclick: onMenu, 'aria-label': 'Menú' }, icon('menu')),
      h(`div.goal${run.boss ? '.boss' : ''}`, {}, run.boss && h('img', { src: bossUrl(run.boss), alt: '' }),
        h('div.goal-line', {}, score, h('span', {}, ` / ${num(run.target)}`)),
        h('div.bar', {}, h('i', { style: `width:${Math.min(100, (run.score / run.target) * 100)}%` })),
        h('small', {}, run.round <= FINAL_ROUND ? msg`Ronda ${run.round} de ${FINAL_ROUND}` : msg`Ronda ${run.round}`),
        run.boss && h('small.rule', {}, bossText(run.boss, run.bossColor))),
      this.gold(run),
    );
    this.bottom.classList.remove('panel');
    this.sum = h('div.sum');
    this.button = h('button.main', { onclick: onEnd }, 'Puntuar');
    this.bottom.replaceChildren(
      this.sum,
      h('div.row', {},
        h('button.round-button', { onclick: onCombos, 'aria-label': 'Combos' }, icon('list')),
        this.button,
        this.turns(run)),
    );
  }

  // One mark per turn. The ones a round gives or takes, compared with the one before, are seen coming and going
  turns(run) {
    const { turns = run.maxTurns, turn = run.turn } = this.shown;
    const change = run.maxTurns - turns;
    Object.assign(this.shown, { turns: run.maxTurns, turn: run.turn });
    const marks = Array.from({ length: Math.max(turns, run.maxTurns) }, (_, i) => {
      if (i >= run.maxTurns) return h('i.lost');
      const state = i < run.turn - 1 ? '.gone' : i === run.turn - 1 ? '.now' : '';
      return h(`i${state}${i >= turns ? '.won' : state === '.now' && run.turn > turn ? '.next' : ''}`);
    });
    return h('div.turns', { 'aria-label': msg`Turno ${run.turn} de ${run.maxTurns}` }, marks,
      change !== 0 && h(`b${change > 0 ? '.more' : '.less'}`, {}, change > 0 ? msg`+${change} turno` : msg`−${-change} turno`));
  }

  setSum(points, mult) {
    if (!this.sum) return;
    const extra = Math.round((mult - 1) * 100);
    this.sum.replaceChildren(...(points ? [
      h('b.points', {}, num(Math.round(points))), extra > 0 && h('b.mult', {}, `+${percent(mult - 1)}`), extra > 0 && h('b.all', {}, num(Math.round(points * mult + 1e-9))),
    ].filter(Boolean) : []));
  }

  setScore(run) {
    const node = this.top.querySelector('.score');
    if (!node) return;
    this.count(node, 'score', run.score);
    this.top.querySelector('.bar i').style.width = `${Math.min(100, (run.score / run.target) * 100)}%`;
  }

  setGold(run) {
    const node = this.top.querySelector('.gold b');
    if (node) this.count(node, 'gold', run.gold);
  }

  lock(locked) {
    if (this.button) this.button.disabled = locked;
  }

  // Any place that is not the board. Without a run there is no gold nor pause
  station(run, title, buttons, onMenu, extra = null) {
    this.closeTip();
    this.bottom.classList.toggle('panel', Boolean(extra));
    this.sum = this.button = null;
    const tools = run && h('div.tools', {}, h('button.round-button', { onclick: onMenu, 'aria-label': 'Menú' }, icon('menu')), h('button.round-button', { onclick: () => this.combos(run), 'aria-label': 'Combos' }, icon('list')));
    this.top.replaceChildren(tools ?? h('span'), h('h1', {}, title), run ? this.gold(run) : h('span'));
    this.bottom.replaceChildren(...[extra, h('div.row', {}, buttons)].filter(Boolean));
  }

  clear() {
    this.closeTip();
    this.top.replaceChildren();
    this.bottom.replaceChildren();
  }

  close() { this.over.replaceChildren(); }

  sheet({ title, art = null, text, note, actions = [], body = null, column = false, onClose }) {
    const close = () => { this.close(); onClose?.(); };
    this.over.replaceChildren(
      h('div.veil', { onclick: close }),
      h('section.sheet', { role: 'dialog', 'aria-label': title },
        h('h2', {}, title), h('i.strip'),
        art,
        text && h('p', {}, text),
        note && h('p.note', {}, note),
        body,
        actions.length > 0 && h(column ? 'div.stack' : 'div.row', {}, actions.map((a) => h(`button${a.quiet ? '.quiet' : '.main'}`, { disabled: Boolean(a.disabled), onclick: () => { if (!a.stay) this.close(); a.run(); } }, a.label)))),
    );
  }

  combos(run) {
    const rows = Object.keys(COMBOS)
      .filter((id) => comboRound(id) <= Math.max(run.round, FINAL_ROUND))
      .map((id) => h(`tr${comboRound(id) > run.round ? '.later' : ''}`, {},
        h('td.pic', {}, comboPicture(id, 17)),
        h('td', {}, COMBOS[id].name, h('small', {}, COMBOS[id].text), comboRound(id) > run.round ? h('small.when', {}, msg`Desde la ronda ${comboRound(id)}`) : run.levels[id] > 1 && h('small.when', {}, msg`Nivel ${run.levels[id]}`)),
        h('td.value', {}, comboText(id, comboValue(id, run.levels[id])))));
    this.sheet({ title: 'Combos', note: 'Cuentan los dados pegados, en fila o en columna', body: h('div.scroll', {}, h('table', {}, h('tbody', {}, rows))) });
  }

  // A small card next to the thing that was touched. Any other touch closes it
  tip({ x, y, gap = 40 }, { title, label, text, body, note, action }) {
    const card = h('section.tip', { role: 'dialog', 'aria-label': title },
      h('h2', {}, title), label, text && h('p', {}, text), body, note && h('p.note', {}, note),
      action && h('button.main', { disabled: Boolean(action.disabled), onclick: () => { this.close(); action.run(); } }, action.label));
    this.over.replaceChildren(card);
    const { offsetWidth: w, offsetHeight: height } = card;
    const above = y - gap - height;
    const left = Math.min(innerWidth - w - 10, Math.max(10, x - w / 2));
    const over = above > 62;
    const under = y + gap + height < innerHeight - 8;
    // On a phone lying down there is only room at one side
    if (!over && !under) {
      card.style.left = `${x + gap + w < innerWidth - 8 ? x + gap : Math.max(8, x - gap - w)}px`;
      card.style.top = `${Math.max(8, Math.min(innerHeight - height - 8, y - height / 2))}px`;
      return;
    }
    card.style.left = `${left}px`;
    card.style.top = `${over ? above : y + gap}px`;
    // Its point looks at what was touched
    card.classList.add(over ? 'above' : 'below');
    card.style.setProperty('--point', `${Math.min(w - 26, Math.max(26, x - left))}px`);
  }

  // Nobody should start a round without knowing what its boss does
  boss(run) {
    return new Promise((resolve) => {
      const { name } = BOSSES[run.boss];
      const go = () => { veil.remove(); resolve(); };
      const veil = h('div.duel', { onclick: go, role: 'dialog', 'aria-label': name },
        h('small', {}, 'Llega un jefe'), h('img', { src: bossUrl(run.boss), alt: '' }), h('h2', {}, name), h('p', {}, bossText(run.boss, run.bossColor)), h('button.main.fire', { onclick: (e) => { e.stopPropagation(); go(); } }, 'A por él'));
      this.over.replaceChildren(veil);
    });
  }

  // The end of a run. won: with petals and everything
  ending({ won, title, text, figures, news = [], actions }) {
    this.clear();
    const petals = won ? Array.from({ length: 26 }, (_, i) => h('i', { style: `left:${(i * 37) % 100}%;--turn:${(i % 5) * 70 - 140}deg;--sway:${(i % 7) * 12 - 36}px;animation-delay:${((i * 53) % 40) / 10}s;animation-duration:${4 + (i % 4)}s;background:${['#c2357a', '#e2a22f', '#d4588f', '#f4ead6', '#a8432a'][i % 5]}` })) : [];
    this.over.replaceChildren(h(`section.ending${won ? '.won' : ''}`, { role: 'dialog', 'aria-label': title },
      won && h('div.petals', { 'aria-hidden': 'true' }, petals),
      h('header', {}, h('h1', {}, title), text && h('p', {}, text)),
      h('div.close', {},
        news.map(({ picture, name, text: what }) => h('div.news', {}, picture, h('p', {}, h('small', {}, what), name))),
        h('div.figures', {}, figures.map(([value, name]) => h('div', {}, h('b', {}, value), h('small', {}, name)))),
        h('div.stack', {}, actions.map((a) => this.choice(a))))));
  }

  closeTip() { this.over.querySelector('.tip')?.remove(); }

  screen({ title, lines = [], actions, big = false }) {
    this.clear();
    this.over.replaceChildren(
      h(`section.screen${big ? '.big' : ''}`, {},
        h('h1', {}, title),
        lines.map((l) => h('p', {}, l)),
        // Two in the same row go in a list of their own
        h('div.stack', {}, actions.map((a) => (Array.isArray(a) ? h('div.row', {}, a.map((b) => this.choice(b))) : this.choice(a))))),
    );
  }

  choice(a) { return h(`button${a.quiet ? '.quiet' : '.main'}`, { onclick: () => { if (!a.stay) this.close(); a.run(); } }, a.label); }

  middleOf(selector) {
    const { left, top, width, height } = this.root.querySelector(selector).getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  }

  lookAtGoal(on) { this.top.querySelector('.goal')?.classList.toggle('look', on); }

  buttonPoint() { return this.middleOf('.bottom .main'); }

  hint(text) {
    this.over.querySelector('.hint')?.remove();
    if (text) this.over.append(h('div.hint', {}, text));
  }
}
