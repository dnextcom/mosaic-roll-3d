// Checks the whole game with real touches: a phone sends an extra click after each one
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium', args: [...(process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--headless=new', '--use-angle=gles', '--use-gl=angle', '--ignore-gpu-blocklist']), '--mute-audio'] });
const [width, height] = (process.env.SIZE ?? '390x844').split('x').map(Number);
const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, locale: 'es-ES' });
const page = await context.newPage();
let failed = 0;
const check = (name, ok) => { console.log(ok ? 'pass' : 'FAIL', name); if (!ok) failed++; };
page.on('pageerror', (e) => check(`no exceptions: ${e.stack}`, false));
page.setDefaultTimeout(180000);
const url = `${process.env.URL ?? 'http://localhost:8090/'}?debug&seed=4`;
const tap = async ({ x, y }) => { await page.touchscreen.tap(x, y); await page.waitForTimeout(900); };
const tapOn = async (selector) => {
  const box = await page.locator(selector).last().boundingBox();
  await tap({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
};
const ready = async () => {
  await page.waitForTimeout(600);
  await page.waitForFunction(() => window.bescuit.pointer.enabled, null, { polling: 100 });
  await page.waitForTimeout(1200);
};
const state = (f, arg) => page.evaluate(f, arg);
const inPlace = (name) => state((n) => window.bescuit.place === n, name);
const spot = (kind, n) => state(([k, i]) => {
  const { stage, table, kiln, shop, bags, run } = window.bescuit;
  const point = {
    cell: () => table.cellPoint(i),
    // Where things end up: on a slow machine they may still be on their way
    die: () => table.handPoint(i, run.hand.length),
    special: () => table.specialPoint(i),
    kiln: () => kiln.dicePoint(i),
    offer: () => shop.items.get(i).object.position,
    niche: () => shop.nichePoint(),
    bag: () => bags.targets()[i * 2].point,
    level: () => bags.targets()[i].point,
  }[k]();
  return stage.toScreen(point);
}, [kind, n]);

// A screen where nothing moves must not draw anything: that is what spends the battery
const isStill = async (name) => {
  await page.waitForTimeout(1500);
  const frames = await state(async () => {
    const { stage } = window.bescuit;
    const before = stage.frames;
    await new Promise((r) => setTimeout(r, 2500));
    return stage.frames - before;
  });
  check(`${name}: nothing is drawn while nothing moves (${frames} frames)`, frames === 0);
};

// ---- Picture ----

// At every quality the scene has to be there: a wrong format draws only what moves over a black screen
for (const level of [0, 1]) {
  await page.goto(`${url}&quality=${level}`);
  await page.waitForSelector('.screen button');
  await page.waitForTimeout(700);
  const light = await state(() => {
    const { stage } = window.bescuit;
    const seen = [true, false].map((moving) => {
      if (moving) stage.painter.seen = [];
      stage.painter.draw(true);
      const gl = stage.renderer.getContext();
      const pixels = new Uint8Array(4 * 400);
      gl.readPixels(gl.drawingBufferWidth >> 2, Math.round(gl.drawingBufferHeight * 0.6), 20, 20, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels.reduce((n, v, i) => n + (i % 4 < 3 ? v : 0), 0) / 1200;
    });
    return seen.map(Math.round);
  });
  check(`quality ${level}: the scene is seen the same moving and still (${light})`, light.every((v) => v > 40) && Math.abs(light[0] - light[1]) < 12);
}

// ---- Languages ----

const start = page.locator('.screen .main');
await page.goto(`${url}&lang=en`);
await start.waitFor();
check('the game can speak another language', await start.innerText() === 'Play');
await page.goto(url);
await start.waitFor();
await page.waitForTimeout(700);
check('and by default the one of the device', await start.innerText() === 'Jugar');
await tapOn('.screen button:has-text("Ajustes")');
await tapOn('.choice:last-of-type button:last-child');
await tapOn('.choice:last-of-type button:last-child');
check('the settings change it at once', await page.locator('.sheet h2').innerText() === 'Ajustos');
await tapOn('.sheet .main');
await page.reload();
await start.waitFor();
await page.waitForTimeout(700);
check('and it is remembered', await page.locator('.screen button:has-text("Catàleg")').count() === 1);
await state(() => localStorage.removeItem('bescuit.language'));

// ---- New version ----

check('nothing is said about updates outside the app', await page.locator('.update').count() === 0);
await state(() => {
  const { updates } = window.bescuit;
  updates.plugin = {
    addListener: async (_, tell) => { window.tellUpdate = tell; },
    status: async () => ({ available: true }),
    start: async () => ({ started: true }),
    install: async () => { window.installed = true; },
  };
  return updates.check();
});
await tapOn('.update');
check('touching the notice downloads the new version', await page.locator('.update').isDisabled());
await state(() => window.tellUpdate({ step: 'ready' }));
await tapOn('.update');
check('and once it is ready, installs it', await state(() => window.installed === true));

// ---- Tutorial ----

await page.goto(url);
await page.waitForSelector('.screen button');
await page.waitForTimeout(800);
await tapOn('.screen button:has-text("Catálogo")');
await page.waitForSelector('.catalogue li');
check('the catalogue opens from the title', await page.locator('.catalogue li').count() === 28);
await tapOn('.catalogue header button');
await tapOn('.screen .main');
await ready();
const step = () => state(() => {
  const s = window.bescuit.lessonStep();
  return s && { ...s, hand: window.bescuit.run.hand.findIndex((d) => d.uid === s.uid) };
});
check('a new player starts with the tutorial', await inPlace('table') && (await step())?.id === 'drag');
await tap(await spot('die', 3));
await tap(await spot('cell', 0));
check('only what it asks for can be done', (await step())?.id === 'drag' && await page.locator('.bottom .main').isDisabled());
for (let guard = 0; guard < 9; guard++) {
  const now = await step();
  if (!now) break;
  if (now.hand >= 0) { await tap(await spot('die', now.hand)); await tap(await spot('cell', now.cell)); }
  else if (now.cell !== undefined) { await tap(await spot('cell', now.cell)); await tap(await spot('cell', now.cell)); await ready(); }
  else { await tapOn('.bottom .main'); await ready(); }
}
check('following it wins the round', await state(() => window.bescuit.run.phase === 'shop' && !window.bescuit.run.lesson));
await tapOn('.sheet .main');
await page.waitForSelector('.marks');
await page.waitForTimeout(500);
await tapOn('.marks');
check('the shop is explained once', await page.locator('.marks').count() === 0 && await inPlace('shop'));
check('the music sounds from the next room', await state(() => { const m = window.bescuit.musicState(); return m.playing && m.mood === 'shop'; }));
await tapOn('.bottom .main');
await page.waitForSelector('.marks');
await page.waitForTimeout(500);
await tapOn('.marks');
await tapOn('.bottom .quiet');
await ready();
check('the kiln can be skipped, and the run goes on', await inPlace('table') && await state(() => window.bescuit.run.round === 2));
await isStill('table');

// ---- Menu ----

await page.goto(url);
await page.waitForSelector('.screen button');
await page.waitForTimeout(800);
check('the run can be continued', (await page.locator('.screen .main').innerText()) === 'Continuar, ronda 2');
await tapOn('.screen button:has-text("Tutorial")');
await ready();
await tapOn('.coach button');
await page.waitForTimeout(1500);
check('repeating the tutorial does not lose the run', await inPlace('title') && await state(() => window.bescuit.run.round === 2));
await tapOn('.screen button:has-text("Partida nueva")');
await ready();
check('playing starts by choosing a bag', await inPlace('bags') && await page.locator('.tag.bag').count() === 4);
check('only the first bag is open', await page.locator('.tag.shut').count() === 3);
await tap(await spot('bag', 1));
check('a closed bag cannot be chosen', await state(() => window.bescuit.bags.bag === null));
await tap(await spot('bag', 0));
await ready();
check('an open bag leads to its levels', await page.locator('.levels h2').innerText() === 'Nivel 1. Barro cocido');
await tap(await spot('level', 2));
check('a closed level stays closed', await page.locator('.levels h2').innerText() === 'Nivel 1. Barro cocido');
await page.screenshot({ path: '.shots/touch-levels.png' });
await tapOn('.bottom .main');
await tapOn('.sheet .main');
await ready();
check('the run starts with that bag', await inPlace('table') && await state(() => window.bescuit.run.bagId === 'classic' && window.bescuit.run.round === 1));

// ---- Shop ----

await state(() => {
  const b = window.bescuit;
  const run = b.game.createRun(9);
  run.target = 0;
  b.game.endTurn(run);
  run.gold = 90;
  run.shop.recipes = ['gild', 'dye'];
  run.shop.special = { id: 'compass', price: 12, sold: false };
  b.run = run;
  b.resume();
});
await ready();
check('the shutters open when there is a unique die', await state(() => window.bescuit.shop.opened === 1));
await isStill('shop');
for (const name of ['tile_0', 'combo_1', 'special_0', 'chisel_0']) {
  const at = await spot('offer', name);
  // It hangs from its handle
  if (name === 'chisel_0') at.y -= 30;
  await tap(at);
  const card = await page.locator('.tip').boundingBox({ timeout: 2000 }).catch(() => null);
  const gap = card && Math.max(card.y - at.y, at.y - card.y - card.height, card.x - at.x, at.x - card.x - card.width);
  check(`${name}: its card opens next to it (${Math.round(gap)} px) and on screen`, card && gap > 0 && gap < 60 && card.x >= 0 && card.x + card.width <= width && card.y >= 0);
  const before = await state(() => window.bescuit.run.gold);
  await tapOn('.tip .main');
  check(`${name}: buying spends gold`, await state(() => window.bescuit.run.gold) < before);
}
await page.waitForTimeout(800);
check('and close once it is sold', await state(() => window.bescuit.shop.opened === 0));
await tap(await spot('niche'));
check('touching them says when the next one comes', (await page.locator('.hint').innerText()).includes('tras el jefe'));
const tag = await page.locator('.tag').first().boundingBox();
await tap({ x: tag.x + tag.width / 2, y: tag.y + tag.height / 2 });
check('touching a price opens its card', await page.locator('.tip').isVisible());
await tap({ x: width / 2, y: 20 });
check('touching outside closes the card', !(await page.locator('.tip').isVisible()));
check('sound is running after a touch', await state(() => window.bescuit.audioState?.() === 'running'));

// ---- Kiln ----

await tapOn('.bottom .main');
await ready();
check('next goes from the shop to the kiln', await inPlace('kiln'));
// Each recipe in turn: neither its name nor its drawing may leave the card
const spilt = await state(async () => {
  const { kiln, run } = window.bescuit;
  const offered = run.shop.recipes;
  const out = [];
  for (const id of ['double', 'gild', 'wild', 'dye', 'raise', 'lower', 'eternal', 'numberEcho', 'colorEcho']) {
    run.shop.recipes = [id, 'gild'];
    kiln.actions.changed();
    const card = document.querySelector('.recipe');
    const { left, right } = card.getBoundingClientRect();
    const inside = [...card.querySelectorAll('b, .cells, .icon')].map((e) => e.getBoundingClientRect());
    if (Math.min(...inside.map((r) => r.left)) < left + 5 || Math.max(...inside.map((r) => r.right)) > right - 5) out.push(id);
  }
  run.shop.recipes = offered;
  kiln.actions.changed();
  return out;
});
check(`every recipe fits in its card (${spilt.join() || 'all'})`, spilt.length === 0);
check('the whole bag to choose from, and baking waits for one', await state(() => window.bescuit.kiln.bagged.length === window.bescuit.run.bag.length) && await page.locator('.bottom .fire').isDisabled());
await tap(await spot('kiln', 1));
await page.waitForTimeout(900);
check('with a die inside, baking is the button that lights up', await page.locator('.bottom .fire').isEnabled() && await page.locator('.bottom .main').count() === 1);
await tapOn('.recipes button:nth-child(2)');
await tapOn('.swatches button:last-child');
await page.screenshot({ path: '.shots/touch-kiln.png' });
const shown = await state(() => { const b = window.bescuit; return b.run.bag.find((d) => d.uid === b.kiln.inside).colors.length; });
await tapOn('.bottom .fire');
await ready();
await page.waitForTimeout(2500);
check('baking adds the chosen colour to the die', shown === 1 && await state(() => { const b = window.bescuit; return b.run.bag.find((d) => d.uid === b.kiln.inside).colors.length === 2; }));
check('only one die per visit, and then the way on lights up', await page.locator('.bottom .fire').count() === 0 && await page.locator('.bottom .main').innerText() === 'Siguiente');
await tapOn('.bottom .main');
await ready();
check('next goes from the kiln to the round', await inPlace('table') && await state(() => window.bescuit.run.round === 2));

// ---- Table ----

await state(() => { window.bescuit.run.target = 9999; });
const cdp = await context.newCDPSession(page);
const from = await spot('die', 0);
const to = await spot('cell', 0);
to.y += 34;
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
for (let k = 1; k <= 8; k++) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * k) / 8, y: from.y + ((to.y - from.y) * k) / 8 }] });
  await page.waitForTimeout(50);
}
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await page.waitForTimeout(900);
check('dragging a die with the finger places it', await state(() => window.bescuit.run.board.cells[0]?.uid === window.bescuit.run.hand[0].uid));
await tap(await spot('die', 1));
await tap(await spot('cell', 1));
check('tapping a die and a cell places it', await state(() => window.bescuit.run.board.cells[1]?.uid === window.bescuit.run.hand[1].uid));
await tapOn('.bottom .main');
await ready();

const greys = () => state(() => { const { run, table } = window.bescuit; return [0, 1].map((i) => table.dice.get(run.board.cells[i].uid).grey); });
check('fired dice are grey', (await greys()).every(Boolean));
await state(() => {
  const { run, table } = window.bescuit;
  run.specials = [['kiln', 0, 1], ['bud', 2, 2], ['pick', 0, 'left']].map(([id, face, value], i) => ({ uid: 700 + i, id, face, value, used: false }));
  table.settle(run);
});
await page.waitForTimeout(1500);
await tap(await spot('special', 0));
check('touching a unique die only picks it up', await page.locator('.tip').count() === 0 && await state(() => window.bescuit.table.selected === 700));
await tap(await spot('cell', 2));
await page.waitForTimeout(1200);
await state(() => window.bescuit.hud.closeTip());
check('Ascua wakes up only the grey die beside it', (await greys()).join() === 'true,false');
await tap(await spot('cell', 2));
await page.waitForTimeout(900);
check('taking it back turns it grey again', (await greys()).every(Boolean));
await tap(await spot('special', 1));
await tap(await spot('cell', 4));
await page.waitForTimeout(900);
check('Brote shows the copies it will leave', await state(() => window.bescuit.table.ghosts.size) === 2);
await page.screenshot({ path: '.shots/touch-bud.png' });
await tap(await spot('cell', 4));
await tap(await spot('cell', 1));
await page.waitForTimeout(700);
check('one touch only aims the chisel', await state(() => window.bescuit.table.armed === 1 && Boolean(window.bescuit.run.board.cells[1])));
await tap(await spot('cell', 1));
await ready();
check('the second touch breaks the die', await state(() => window.bescuit.run.board.cells[1] === null));

// ---- Information ----

const hold = async ({ x, y }) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(800);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(500);
};
await state(() => { const { run, table } = window.bescuit; run.hand[2].baked = { double: 1 }; run.bag.find((d) => d.uid === run.hand[2].uid).baked = { double: 1 }; table.select(null); table.settle(run); });
await hold(await spot('die', 3));
check('keeping the finger on a die tells what it is', (await page.locator('.tip h2').innerText()).startsWith('Dado '));
await state(() => window.bescuit.hud.closeTip());
await tap(await spot('die', 2));
check('touching it only picks it up', await page.locator('.tip').count() === 0);
await hold(await spot('die', 2));
check('an improved die tells what it does', (await page.locator('.tip').innerText()).includes('Puntos dobles'));
await state(() => { window.bescuit.hud.closeTip(); window.bescuit.table.select(null); });

// ---- Bosses ----

await state(() => { const b = window.bescuit; const run = b.game.createRun(4); Object.assign(run, { round: 3, phase: 'shop', nextBoss: 'toll' }); b.game.nextRound(run); b.run = run; b.resume(); });
await page.waitForSelector('.duel');
check('a boss is announced with its rule', (await page.locator('.duel').innerText()).includes('Pagas 1 de oro'));
await page.waitForTimeout(1200);
await tapOn('.duel button');
await ready();
check('and stays in sight', await page.locator('.goal.boss .rule').isVisible());
await state(() => { const { run } = window.bescuit; run.target = 0; });
await tapOn('.bottom .main');
await page.waitForSelector('.sheet .main');
await page.waitForTimeout(600);
await tapOn('.sheet .main');
await ready();
check('beating it brings a unique die to the shop', await state(() => Boolean(window.bescuit.run.shop.special)));
await tapOn('.tools button:last-child');
check('combos can be seen from the shop', await page.locator('.sheet tr').count() === 9);
await tap({ x: 8, y: height - 8 });
await state(() => { const b = window.bescuit; b.game.nextRound(b.run); b.resume(); });
await ready();

// ---- Dead ends ----

// No chisel, and the last cells about to be filled
const corner = (id) => state((boss) => {
  const b = window.bescuit;
  const run = b.game.createRun(4);
  Object.assign(run, { round: 3, phase: 'shop', nextBoss: boss });
  b.game.nextRound(run);
  run.target = 9999;
  run.board.cells = run.board.cells.map((_, i) => (i ? { ...run.bag[i], face: 0, value: 1, used: true } : null));
  run.turn = 2;
  run.hand = run.hand.filter((d) => !run.board.cells.some((c) => c?.uid === d.uid));
  b.run = run;
  b.resume();
}, id);
await corner('stuck');
await page.waitForFunction(() => window.bescuit.place === 'table');
await ready();
await tap(await spot('die', 0));
await tap(await spot('cell', 0));
await tapOn('.bottom .main');
check('a play that leaves nothing to do is asked about first', await page.locator('.sheet').isVisible() && await state(() => window.bescuit.run.phase === 'play'));
await tapOn('.sheet .main');
await tap(await spot('cell', 0));
check('and it can be taken back', await state(() => window.bescuit.run.board.cells[0] === null));
await tap(await spot('die', 0));
await tap(await spot('cell', 0));
await tapOn('.bottom .main');
await tapOn('.sheet .quiet');
await page.waitForSelector('.ending');
await ready();
check('going on ends the run and says why', (await page.locator('.ending header').innerText()).includes('no podías romper'));
await tapOn('.ending .main');
await page.waitForFunction(() => window.bescuit.place === 'table' && window.bescuit.run.round === 1);
await ready();
check('and another run can start', await state(() => window.bescuit.run.phase === 'play'));

// ---- Winning opens the next bag and level, and it stays open ----

await state(() => { const { run } = window.bescuit; run.round = 16; run.target = 1; run.boss = null; });
await tap(await spot('die', 0));
await tap(await spot('cell', 5));
await tapOn('.bottom .main');
await page.waitForSelector('.ending');
await ready();
const news = await page.locator('.ending').innerText();
check('winning announces the new bag and the new level', news.includes('Bolsa amarilla') && news.includes('Esmalte de cobre'));
await page.screenshot({ path: '.shots/touch-win.png' });
await page.goto(url);
await page.waitForSelector('.screen button');
await page.waitForTimeout(800);
await tapOn('.screen button:has-text("Partida nueva")');
await page.waitForFunction(() => window.bescuit.place === 'bags');
await ready();
check('after closing the game the second bag is still open', await page.locator('.tag.shut').count() === 2);
await page.screenshot({ path: '.shots/touch-bags.png' });
console.log(failed ? `${failed} failed` : 'all passed');
await browser.close();
process.exit(failed ? 1 : 0);
