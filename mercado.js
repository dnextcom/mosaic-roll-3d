// The «zoco»: one place with two stalls you move between freely (Puestos and Horno), each one phone screen tall.
// Every item opens a sheet with a single action; the kiln shows the chosen die before and after on top.
import { t, message, displayDie, displayBossRule, displayComboGain } from './idioma.js?v=esmaltes-34';
import { glazes, basicColors, rarities, powers, upgrades, comboCatalog, enchant, colorDie, hasFace } from './catalogo.js?v=esmaltes-34';
import { buy, canBuy, sellTile, forge, canForge, ovenCost, tileLimit, stageAt, bossAt, bossText, bosses, BOSS_GOLD, shopGold } from './reglas.js?v=esmaltes-34';
import { diePortrait, diePicture, tileArt, platePortrait } from './arte.js?v=esmaltes-34';
import { uniqueDice } from './unicos.js?v=esmaltes-34';
import { dieFaces, dieTraits, openPlateShelf, comboUsesSentence } from './coleccion.js?v=esmaltes-34';
import { icon } from './iconos.js?v=esmaltes-34';
import { ACHIEVEMENTS, incrementAchievement } from './nube.js?v=esmaltes-34';
import { showGuide, showGuideOnce } from './guia.js?v=esmaltes-34';

const coin = '<i class="coin" aria-hidden="true"></i>';
const price = value => `<span class="price">${coin}${value}</span>`;
const glazeName = id => t(glazes[id]?.name ?? '');
// A fixed draw for recipes with chance, so the preview stays the same while you look at it.
const steady = () => .37;

// Why a die cannot take a recipe, in the potter's words.
const refusals = {
  raise: 'Todas sus caras ya valen 6. Elige otro dado.',
  dye: 'Ya tiene ese esmalte. Elige otro color.',
  gild: 'Todas sus caras ya están doradas.',
  double: 'Todas sus caras ya duplican sus puntos.',
  wild: 'Todas sus caras ya son comodín.',
  eternal: 'Este dado ya es eterno. Elige otro.',
  obsidian: 'Este dado ya es de obsidiana. Elige otro.',
  uniform: 'Todas sus caras ya son iguales. Elige otro.',
};

// What the recipe will change on this particular die, in one short sentence.
function effectSentence(recipe, after) {
  if (recipe === 'double') return after.boostMult === 4 ? t('Sus caras cuadruplicarán los puntos.') : t('Sus caras duplicarán los puntos.');
  if (recipe === 'gild') return after.goldYield === 6 ? t('Sus caras doradas darán el doble de oro.') : t('Todas sus caras darán oro al jugarse.');
  if (recipe === 'wild') return after.wild === 63 ? t('Todas sus caras serán comodín.') : t('Tres caras al azar serán comodín.');
  if (recipe === 'dye') return after.rainbow ? t('Contará como todos los colores.') : message`También contará como ${glazeName(after.second)}.`;
  if (recipe === 'raise') return t('Las caras por debajo de 6 subirán un punto.');
  if (recipe === 'uniform') return t('Todas sus caras copiarán uno de sus valores, al azar.');
  if (recipe === 'eternal') return t('Conservará el color y puntuará en cada jugada.');
  if (recipe === 'obsidian') return message`Como piedra, dará +${after.obsidianBonus} base a sus vecinos.`;
  return t(upgrades[recipe]?.text ?? '');
}

// The most telling face of a die: the first one carrying a mark.
const markedFace = spec => Math.max(0, spec.faces.findIndex((_, face) => hasFace(spec.gild | spec.boost | spec.wild, face)));
const abilities = ['gild', 'boost', 'wild'];
const faceChanged = (before, after, face) => before.faces[face] !== after.faces[face] || abilities.some(key => hasFace(before[key], face) !== hasFace(after[key], face));
// The face that best shows what the kiln changes: the first changed face, else the first marked one.
const telling = (before, after) => {
  const changed = after.faces.findIndex((_, face) => faceChanged(before, after, face));
  return changed >= 0 ? changed : markedFace(after);
};

// The six faces as small numbers, so dice of the same glaze can be told apart.
// Gold, ×2 and ★ show the faces with an ability; `from` highlights the faces that differ from another die.
function faceChips(spec, from = null) {
  const chips = spec.faces.map((value, face) => {
    const wild = hasFace(spec.wild, face), boost = hasFace(spec.boost, face);
    const classes = [hasFace(spec.gild, face) && 'gild', wild && 'wild', from && faceChanged(from, spec, face) && 'changed'].filter(Boolean).join(' ');
    return `<i${classes ? ` class="${classes}"` : ''}>${wild ? '★' : value}${boost ? `<sup>×${spec.boostMult || 2}</sup>` : ''}</i>`;
  }).join('');
  return `<span class="faces" aria-hidden="true">${chips}</span>`;
}

export class MarketUI {
  constructor(art, element, callbacks) {
    this.element = element;
    this.callbacks = callbacks;
    this.mode = null;
    this.sheet = null;
    this.toastElement = Object.assign(document.createElement('p'), { className: 'ztoast' });
    this.toastElement.setAttribute('role', 'status');
    document.body.append(this.toastElement);
    element.addEventListener('click', event => this.click(event));
  }

  // ---------- Screens ----------

  open(run) {
    this.run = run;
    this.recipe = null;
    this.picked = null;
    this.color = null;
    this.fired = null;
    this.mode = 'shop';
    this.callbacks.open('workshop', this.markup());
    this.refresh();
    const gold = shopGold(run);
    this.toast(message`+${gold.total} de oro`);
  }

  // Switches stall without leaving the zoco.
  show(mode) {
    if (!this.run || (mode !== 'shop' && mode !== 'oven')) return;
    this.closeSheets();
    this.mode = mode;
    this.refresh();
    this.element.querySelector(`#ztab-${mode}`)?.focus({ preventScroll: true });
    if (mode === 'oven') showGuideOnce('oven');
  }

  markup() {
    const run = this.run;
    const gold = shopGold(run);
    const parts = [message`mosaico +${gold.stage}`, gold.turns ? message`turnos +${gold.turns}` : '', gold.boss ? message`jefe +${gold.boss}` : ''].filter(Boolean).join(' · ');
    return `<div class="zwrap">
      <header class="zhead">
        <div class="zhead-title"><h2 id="workshop-title" tabindex="-1">${t('El zoco')}</h2>
          <small>${message`Al entrar: +${gold.total}`} · ${parts}</small></div>
        <div class="zhead-end">
          <button type="button" class="qbtn" data-market="plates" aria-label="${t('Ver platos')}" title="${t('Ver platos')}">${icon('plate')}</button>
          <button type="button" class="qbtn" data-market="collection" aria-label="${t('Bolsa y azulejos')}" title="${t('Bolsa y azulejos')}">${icon('bag')}</button>
          <p class="purse" id="workshop-gold"></p>
        </div>
      </header>
      <div class="ztabs" role="tablist" aria-label="${t('Puestos del zoco')}">
        <button type="button" role="tab" id="ztab-shop" aria-controls="zpanel-shop" data-market="view" data-key="shop">${t('Puestos')}</button>
        <button type="button" role="tab" id="ztab-oven" aria-controls="zpanel-oven" data-market="view" data-key="oven">${t('Horno')}<span class="ztab-mark" id="oven-mark"></span></button>
      </div>
      <section class="zpanel" id="zpanel-shop" role="tabpanel" aria-labelledby="ztab-shop"></section>
      <section class="zpanel" id="zpanel-oven" role="tabpanel" aria-labelledby="ztab-oven"></section>
    </div>
    <div class="zbar">
      <span class="zbar-note" id="zbar-note"></span>
      <button type="button" class="zbtn" data-market="next">${t('Seguir')}</button>
      <button type="button" class="zbtn primary" data-market="forge" id="zfire" hidden></button>
    </div>
    <div class="zscrim" id="zscrim" hidden data-market="close-sheet"></div>
    <section class="zsheet" id="zdetail" role="dialog" aria-modal="true" aria-labelledby="zd-name" hidden></section>
    <section class="zsheet" id="znext" role="dialog" aria-modal="true" aria-labelledby="zn-title" hidden></section>`;
  }

  refresh() {
    const run = this.run;
    const root = this.element;
    root.querySelector('#workshop-gold').innerHTML = `${coin}<b>${run.gold}</b><span class="sr-only"> ${t('de oro')}</span>`;
    for (const mode of ['shop', 'oven']) {
      const tab = root.querySelector(`#ztab-${mode}`);
      tab.setAttribute('aria-selected', String(this.mode === mode));
      tab.tabIndex = this.mode === mode ? 0 : -1;
      root.querySelector(`#zpanel-${mode}`).hidden = this.mode !== mode;
    }
    root.querySelector('#workshop-title').textContent = this.mode === 'oven' ? t('El horno') : t('El zoco');
    const mark = root.querySelector('#oven-mark');
    mark.className = run.market.forged ? 'ztab-mark used' : 'ztab-mark ember';
    mark.textContent = run.market.forged ? t('usado') : '';
    if (this.mode === 'shop') root.querySelector('#zpanel-shop').innerHTML = this.shopMarkup();
    else root.querySelector('#zpanel-oven').innerHTML = this.ovenMarkup();
    this.refreshBar();
  }

  refreshBar() {
    const run = this.run;
    const next = run.stage + 1;
    const boss = bossAt(run, next);
    this.element.querySelector('#zbar-note').textContent = boss
      ? message`Siguiente: mosaico ${next + 1} · jefe` : message`Siguiente: mosaico ${next + 1}`;
    const fire = this.element.querySelector('#zfire');
    const oven = this.mode === 'oven' && !run.market.forged;
    fire.hidden = !oven;
    if (oven) {
      const cost = ovenCost(run);
      fire.innerHTML = cost > 0 ? `${t('Cocer')} · ${coin}${cost}` : t('Cocer');
      fire.disabled = !this.forgeState().ready;
    }
  }

  // ---------- Stalls ----------

  shopMarkup() {
    const { market, gold, powers: owned } = this.run;
    const exhibits = market.dice.map((spec, index) => {
      const sold = market.purchased.includes(index);
      const cost = spec.price ?? rarities[spec.rarity].price;
      const name = spec.combo ? t(spec.name) : displayDie(spec);
      const image = spec.combo ? platePortrait(spec) : diePortrait(spec);
      const tag = sold ? `<span class="price flat">${spec.combo ? t('Mejorado') : t('Comprado')}</span>`
        : spec.combo ? `<span class="mini-sub">${message`Niv. ${spec.level} → ${spec.nextLevel}`}</span>${price(cost)}` : price(cost);
      return `<li><button type="button" class="mini${spec.unique ? ' is-unique' : ''}${!sold && gold < cost ? ' dear' : ''}" data-market="detail" data-kind="${spec.combo ? 'combo' : 'die'}" data-key="${index}"${sold ? ' aria-disabled="true"' : ''}>
        <img src="${image}" alt=""><b>${name}</b>${tag}</button></li>`;
    }).join('');
    const tiles = market.tiles.map(key => {
      const tile = powers[key];
      const mine = owned.includes(key);
      return `<li><button type="button" class="mini tile${!mine && gold < tile.price ? ' dear' : ''}" data-market="detail" data-kind="tile" data-key="${key}">
        <img src="${tileArt(key).url}" alt=""><b>${t(tile.name)}</b>${mine ? `<span class="price flat">${t('Tuyo')}</span>` : price(tile.price)}</button></li>`;
    }).join('') || `<li class="zempty">${t('Agotado')}</li>`;
    const slots = Array.from({ length: tileLimit }, (_, index) => {
      const key = owned[index];
      return key ? `<li><button type="button" data-market="detail" data-kind="owned" data-key="${key}" aria-label="${t(powers[key].name)}"><img src="${tileArt(key).url}" alt=""></button></li>`
        : '<li><span class="empty" aria-hidden="true"></span></li>';
    }).join('');
    return `<h3>${t('Dados y platos')}</h3><ul class="minis">${exhibits}</ul>
      <h3>${t('Azulejos')}</h3><ul class="minis minis-tiles">${tiles}</ul>
      <h3>${t('Tus azulejos')} <span class="count">${owned.length}/${tileLimit}</span></h3><ul class="slots">${slots}</ul>`;
  }

  // ---------- Item sheet ----------

  detail(kind, key) {
    const run = this.run;
    let image, kicker, name, body, action;
    if (kind === 'tile' || kind === 'owned') {
      const tile = powers[key];
      image = `<img class="zd-tile" src="${tileArt(key).url}" alt="">`;
      kicker = `${t(rarities[tile.rarity].name)} · ${t('Azulejo')}`;
      name = t(tile.name);
      body = `<p>${t(tile.text)}</p>`;
      if (kind === 'owned') action = { market: 'sell', label: `${t('Vender')} · +${coin}${Math.floor(tile.price / 2)}`, quiet: true };
      else if (run.powers.includes(key)) action = { label: t('Ya es tuyo'), disabled: true };
      else if (run.powers.length >= tileLimit) action = { label: message`Repisa llena (${tileLimit}/${tileLimit})`, disabled: true };
      else if (run.gold < tile.price) action = { label: message`Te faltan ${tile.price - run.gold}`, disabled: true };
      else action = { market: 'buy-tile', label: `${t('Comprar')} · ${coin}${tile.price}` };
    } else {
      const spec = run.market.dice[key];
      const sold = run.market.purchased.includes(key);
      if (spec.combo) {
        const cost = spec.price;
        image = `<img class="zd-plate" src="${platePortrait(spec)}" alt="">`;
        kicker = `${t('Plato')} · ${message`Nivel ${spec.level} → ${spec.nextLevel}`}`;
        name = t(spec.name);
        body = `<p>${displayComboGain(spec.combo, spec.nextLevel) || comboCatalog[spec.combo].text(spec.nextLevel)}</p><p class="zd-note">${comboUsesSentence(run.comboCounts?.[spec.combo] || 0)}</p>`;
        action = sold ? { label: t('Mejorado'), disabled: true } : run.gold < cost ? { label: message`Te faltan ${cost - run.gold}`, disabled: true }
          : { market: 'buy-combo', label: `${t('Mejorar')} · ${coin}${cost}` };
      } else {
        const cost = rarities[spec.rarity].price;
        const unique = spec.unique && uniqueDice[spec.unique];
        const traits = dieTraits(spec);
        const owned = spec.unique && run.uniques?.some(other => other?.unique === spec.unique);
        const full = spec.unique && (run.uniques?.length || 0) >= 3;
        image = `<img class="zd-die" src="${diePortrait(spec)}" alt="">`;
        kicker = unique ? t('Dado único') : t(rarities[spec.rarity].name);
        name = displayDie(spec);
        body = `${dieFaces(spec)}<p>${unique ? t(unique.text) : traits || t('Sin efectos especiales.')}</p>`;
        action = sold ? { label: t('Comprado'), disabled: true } : owned ? { label: t('Ya tienes este dado'), disabled: true }
          : run.gold < cost ? { label: message`Te faltan ${cost - run.gold}`, disabled: true }
          : { market: 'buy-die', label: `${full ? t('Comprar y cambiar') : t('Comprar')} · ${coin}${cost}` };
      }
    }
    const button = `<button type="button" class="zbtn ${action.quiet ? '' : 'primary'} zd-action"${action.market ? ` data-market="${action.market}" data-key="${key}"` : ''}${action.disabled ? ' disabled' : ''}>${action.label}</button>`;
    this.openSheet('zdetail', `<div class="sheet-head"><small>${kicker}</small><button type="button" class="close" data-market="close-sheet" aria-label="${t('Cerrar')}">×</button></div>
      <div class="zd">${image}<div><h2 id="zd-name">${name}</h2>${body}</div></div>${button}`);
  }

  // ---------- Next mosaic sheet ----------

  nextSheet() {
    const run = this.run;
    const next = run.stage + 1;
    const boss = bossAt(run, next);
    const goal = stageAt(next, run.difficulty ?? 0, boss).goal;
    const bounty = (run.difficulty ?? 0) >= 2 ? Math.ceil(BOSS_GOLD / 2) : BOSS_GOLD;
    const bossBox = boss ? `<div class="boss-box"><small>${t('Jefe')}</small><b>${t(bosses[boss.key].name)}</b><p>${displayBossRule(boss, bossText)}</p></div>` : '';
    const oven = run.market.forged ? '' : `<p class="znote">${t('Todavía no has usado el horno.')} <button type="button" class="zlink" data-market="view" data-key="oven">${t('Ir al horno')}</button></p>`;
    this.openSheet('znext', `<div class="sheet-head"><h2 id="zn-title">${message`Mosaico ${next + 1}`}</h2><button type="button" class="close" data-market="close-sheet" aria-label="${t('Cerrar')}">×</button></div>
      ${bossBox}
      <ul class="ledger"><li><span>${t('Meta')}</span><b>${goal}</b></li>${boss ? `<li><span>${t('Si lo vences')}</span><b>${message`+${bounty} de oro`}</b></li>` : ''}</ul>
      ${oven}
      <button type="button" class="zbtn primary zn-go" data-market="advance">${message`Empezar el mosaico ${next + 1}`}</button>
      <button type="button" class="zbtn zn-exit" data-market="exit">${t('Guardar y salir')}</button>`);
  }

  openSheet(id, html) {
    this.closeSheets(false);
    const sheet = this.element.querySelector(`#${id}`);
    sheet.innerHTML = html;
    sheet.hidden = false;
    this.element.querySelector('#zscrim').hidden = false;
    this.sheet = { id, opener: document.activeElement };
    requestAnimationFrame(() => sheet.classList.add('open'));
    (sheet.querySelector('.zbtn:not(:disabled)') ?? sheet.querySelector('.close')).focus({ preventScroll: true });
  }

  closeSheets(restore = true) {
    if (!this.sheet) return false;
    const { opener } = this.sheet;
    this.sheet = null;
    for (const sheet of this.element.querySelectorAll('.zsheet')) { sheet.classList.remove('open'); sheet.hidden = true; sheet.innerHTML = ''; }
    this.element.querySelector('#zscrim').hidden = true;
    if (restore && opener?.isConnected) opener.focus({ preventScroll: true });
    return true;
  }

  // ---------- Kiln ----------

  ovenMarkup() {
    const run = this.run;
    const { market } = run;
    const forged = market.forged;
    const cost = ovenCost(run);
    if (!this.recipe || !market.oven.includes(this.recipe)) this.recipe = market.oven[0];
    this.candidates = run.forgeHand.filter(id => run.bag[id] && !run.bag[id].unique);
    const first = this.picked != null ? run.bag[this.picked] : null;
    if (this.color == null || (first && first.glaze === this.color)) this.color = basicColors.find(color => color !== first?.glaze);
    const sample = colorDie(0);
    const recipes = market.oven.map(key => {
      const shown = enchant(sample, key, key === 'dye' ? 3 : this.color, steady) ?? sample;
      return `<li><button type="button" class="mini recipe" data-market="recipe" data-key="${key}" aria-pressed="${key === this.recipe}"${forged ? ' disabled' : ''}>
        <img src="${diePicture(shown, markedFace(shown))}" alt=""><span><b>${t(upgrades[key].name)}</b><span>${effectSentence(key, shown)}</span></span></button></li>`;
    }).join('');
    const swatches = this.recipe === 'dye' && !forged ? `<div class="swatches" role="group" aria-label="${t('Segundo esmalte')}">${basicColors.map(id =>
      `<button type="button" data-market="color" data-key="${id}" style="background:${glazes[id].color}" aria-pressed="${id === this.color}" aria-label="${glazeName(id)}"${first?.glaze === id ? ' disabled' : ''}></button>`).join('')}</div>` : '';
    const bench = this.candidates.map(id => {
      const spec = run.bag[id];
      const picked = id === this.picked;
      return `<li><button type="button" class="mini${picked ? ' picked' : ''}" data-market="pick" data-key="${id}" aria-pressed="${picked}"
        aria-label="${message`${displayDie(spec)}, caras ${spec.faces.join(' ')}`}"${forged ? ' disabled' : ''}><img src="${diePortrait(spec)}" alt="">${faceChips(spec)}</button></li>`;
    }).join('') || `<li class="zempty">${t('Sin dados disponibles')}</li>`;
    const state = forged ? t('En reposo hasta el próximo zoco') : cost > 0 ? message`Una vez por visita · ${cost} de oro` : t('Una vez por visita');
    const preview = this.previewParts();
    return `<div class="kiln">
        <div class="kiln-top"><span class="chip">${state}</span>
          <button type="button" class="qbtn" data-market="oven-help" aria-label="${t('Cómo funciona el horno')}" title="${t('Cómo funciona el horno')}">?</button></div>
        <div class="kiln-pics">
          <figure class="kiln-die"><div class="slot-lg${preview.before ? ' full' : ''}">${preview.before ? `<img src="${preview.before}" alt="${t('Antes')}">` : ''}</div>
            ${preview.beforeSpec ? `<figcaption><b>${displayDie(preview.beforeSpec)}</b>${faceChips(preview.beforeSpec)}</figcaption>` : ''}</figure>
          <span class="arrow" aria-hidden="true">→</span>
          <figure class="kiln-die"><div class="slot-lg${preview.after ? ' full' : ''}${this.fired ? ' fired' : ''}">${preview.after ? `<img src="${preview.after}" alt="${t('Después')}">` : ''}</div>
            ${preview.afterSpec ? `<figcaption><b>${displayDie(preview.afterSpec)}</b>${faceChips(preview.afterSpec, preview.beforeSpec)}</figcaption>` : ''}</figure>
        </div>
        <p class="pv-text${preview.warn ? ' warn' : ''}" id="pv-text" aria-live="polite">${preview.text}</p>
      </div>
      <h3>${t('Receta')}</h3><ul class="recipes">${recipes}</ul>${swatches}
      <h3>${t('Dado')}</h3><ul class="bench">${bench}</ul>`;
  }

  // Pictures and sentence for the box on top of the kiln.
  previewParts() {
    const run = this.run;
    if (this.fired) {
      const { before, after, recipe } = this.fired;
      const face = telling(before, after);
      return { before: diePicture(before, face), after: diePicture(after, face), beforeSpec: before, afterSpec: after,
        text: `${t(upgrades[recipe].name)}: ${message`${displayDie(after)} ha vuelto a tu bolsa.`}` };
    }
    if (run.market.forged) return { text: t('El horno ya coció en este zoco.') };
    if (this.picked == null) return { text: t('Elige una receta y un dado del banco.') };
    const before = run.bag[this.picked];
    const state = this.forgeState();
    const after = enchant(before, this.recipe, this.color, steady);
    if (!after) return { before: diePicture(before, markedFace(before)), beforeSpec: before, text: state.text, warn: true };
    const face = telling(before, after);
    const chance = this.recipe === 'uniform' || (this.recipe === 'wild' && after.wild !== 63);
    return { before: diePicture(before, face), after: diePicture(after, face), beforeSpec: before, afterSpec: after, text: state.warn ? state.text : `${effectSentence(this.recipe, after)}${chance ? ` ${t('(ejemplo)')}` : ''}`, warn: state.warn };
  }

  forgeState() {
    const run = this.run;
    const cost = ovenCost(run);
    if (run.market.forged || this.picked == null) return { ready: false, text: '' };
    if (cost > 0 && run.gold < cost) return { text: message`Necesitas ${cost} de oro para usar el horno.`, warn: true };
    if (!canForge(run, this.recipe, [this.picked], this.color)) {
      const spec = run.bag[this.picked];
      return { text: this.recipe === 'dye' && spec.rainbow ? t('Un dado multicolor no admite otro esmalte.') : t(refusals[this.recipe] ?? 'Este dado ya tiene el máximo de mejoras de este tipo.'), warn: true };
    }
    return { ready: true, text: '' };
  }

  fire() {
    if (!this.forgeState().ready) return;
    const before = this.run.bag[this.picked];
    const recipe = this.recipe;
    const after = forge(this.run, recipe, [this.picked], this.color);
    if (!after) return;
    incrementAchievement(ACHIEVEMENTS.kilnMaster, 1);
    this.fired = { before, after, recipe };
    this.picked = null;
    this.callbacks.changed();
    this.callbacks.note('forge');
    this.refresh();
    this.toast(t('¡Cocido!'));
    this.element.querySelector('[data-market="next"]')?.focus({ preventScroll: true });
  }

  // ---------- Actions ----------

  click(event) {
    const button = event.target.closest('[data-market]');
    if (!button || !this.mode || button.disabled) return;
    const { market, key, kind } = button.dataset;
    if (market === 'view') { this.closeSheets(false); if (key !== this.mode) this.show(key); }
    else if (market === 'detail') this.detail(kind, kind === 'tile' || kind === 'owned' ? key : Number(key));
    else if (market === 'close-sheet') this.closeSheets();
    else if (market === 'buy-tile') this.purchase('tile', key);
    else if (market === 'buy-die') this.purchase('die', Number(key));
    else if (market === 'buy-combo') this.purchaseCombo(Number(key));
    else if (market === 'sell') this.sell(key);
    else if (market === 'recipe') { if (!this.run.market.forged) { this.recipe = key; this.refresh(); } }
    else if (market === 'color') { this.color = Number(key); this.refresh(); }
    else if (market === 'pick') {
      const id = Number(key);
      this.picked = this.picked === id ? null : id;
      this.fired = null;
      this.callbacks.note('pick');
      this.refresh();
      this.element.querySelector(`[data-market="pick"][data-key="${id}"]`)?.focus({ preventScroll: true });
    }
    else if (market === 'forge') this.fire();
    else if (market === 'oven-help') showGuide('oven');
    else if (market === 'next') this.nextSheet();
    else if (market === 'collection') this.callbacks.collection();
    else if (market === 'plates') openPlateShelf(this.run, { host: this.element });
    else if (market === 'exit') { this.closeSheets(false); this.callbacks.exit(); }
    else if (market === 'advance') { this.closeSheets(false); this.callbacks.advance(); }
  }

  bought(text) {
    this.closeSheets(false);
    this.callbacks.note('place');
    this.callbacks.changed();
    this.refresh();
    this.callbacks.bump?.(this.element.querySelector('#workshop-gold'));
    this.toast(text);
  }

  purchase(kind, key, replaceIndex = null) {
    if (kind === 'die') {
      const spec = this.run.market.dice[key];
      if (spec?.unique && (this.run.uniques?.length || 0) >= 3 && replaceIndex == null) { this.closeSheets(false); this.promptBreakUnique(key); return; }
    }
    if (!buy(this.run, kind, key, replaceIndex)) return;
    this.bought(kind === 'tile' ? message`${t(powers[key].name)} equipado` : message`${displayDie(this.run.market.dice[key])} es tuyo`);
  }

  purchaseCombo(key) {
    const spec = this.run.market.dice[key];
    const oldLevel = this.run.comboLevels[spec.combo] || 1;
    if (!buy(this.run, 'combo', key)) return;
    this.bought(message`${t(spec.name)} · Niv. ${this.run.comboLevels[spec.combo]}`);
    this.callbacks.note('levelUp');
    openPlateShelf(this.run, { host: this.element, upgradedKey: spec.combo, oldLevel, newLevel: this.run.comboLevels[spec.combo] });
  }

  sell(key) {
    if (!sellTile(this.run, key)) return;
    this.closeSheets(false);
    this.callbacks.changed();
    this.callbacks.note('chip');
    this.refresh();
    this.toast(message`+${Math.floor(powers[key].price / 2)} de oro`);
  }

  // With three unique dice already, buying a fourth asks which one it replaces.
  promptBreakUnique(dieKey) {
    const spec = this.run.market.dice[dieKey];
    if (!spec) return;
    const cost = rarities[spec.rarity].price;
    const choices = this.run.uniques.map((owned, index) => `<li><button type="button" class="mini" data-market="replace" data-key="${dieKey}" data-replace="${index}">
      <img src="${diePortrait(owned)}" alt=""><b>${displayDie(owned)}</b></button></li>`).join('');
    this.openSheet('zdetail', `<div class="sheet-head"><small>${t('Ya tienes 3 dados únicos')}</small><button type="button" class="close" data-market="close-sheet" aria-label="${t('Cerrar')}">×</button></div>
      <div class="zd"><img class="zd-die" src="${diePortrait(spec)}" alt=""><div><h2 id="zd-name">${t('¿Cuál sustituye?')}</h2><p>${message`${displayDie(spec)} ocupará su bolsillo por ${cost} de oro.`}</p></div></div>
      <ul class="minis">${choices}</ul>`);
    for (const button of this.element.querySelectorAll('[data-market="replace"]')) {
      button.addEventListener('click', () => this.purchase('die', dieKey, Number(button.dataset.replace)), { once: true });
    }
  }

  toast(text) {
    const toast = this.toastElement;
    toast.textContent = text;
    toast.classList.remove('visible');
    void toast.offsetWidth;
    toast.classList.add('visible');
  }

  back() {
    if (this.closeSheets()) return true;
    if (this.mode === 'oven') { this.show('shop'); return true; }
    return false;
  }

  close() {
    this.closeSheets(false);
    this.mode = null;
  }

  frame() {}
}
