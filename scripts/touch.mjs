// Checks the whole game with real touches: a phone sends an extra click after each one
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const [width, height] = (process.env.SIZE ?? '390x844').split('x').map(Number);
const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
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
  await page.waitForFunction(() => window.biscuit.pointer.enabled, null, { polling: 100 });
  await page.waitForTimeout(1200);
};
const state = (f, arg) => page.evaluate(f, arg);
const inPlace = (name) => state((n) => window.biscuit.place === n, name);
const spot = (kind, n) => state(([k, i]) => {
  const { stage, table, kiln, shop, bags, run } = window.biscuit;
  const point = {
    cell: () => table.cellPoint(i),
    // Where things end up: on a slow machine they may still be on their way
    die: () => table.handPoint(i, run.hand.length),
    special: () => table.specialPoint(i),
    kiln: () => kiln.dicePoint(i),
    offer: () => shop.items.get(i).object.position,
    bag: () => bags.targets()[i * 2].point,
    level: () => bags.targets()[i].point,
  }[k]();
  return stage.toScreen(point);
}, [kind, n]);

// ---- Menu ----

await page.goto(url);
await page.waitForSelector('.screen button');
await page.waitForTimeout(800);
await tapOn('.screen button:has-text("Catálogo")');
check('the catalogue opens from the title', await page.locator('.catalogue li').count() === 28);
await tapOn('.catalogue header button');
await tapOn('.screen .main');
await ready();
check('playing starts by choosing a bag', await inPlace('bags') && await page.locator('.tag.bag').count() === 4);
check('only the first bag is open', await page.locator('.tag.shut').count() === 3);
await tap(await spot('bag', 1));
check('a closed bag cannot be chosen', await state(() => window.biscuit.bags.bag === null));
await tap(await spot('bag', 0));
await ready();
check('an open bag leads to its levels', await page.locator('.levels h2').innerText() === 'Nivel 1. Barro cocido');
await tap(await spot('level', 2));
check('a closed level stays closed', await page.locator('.levels h2').innerText() === 'Nivel 1. Barro cocido');
await page.screenshot({ path: '.shots/touch-levels.png' });
await tapOn('.bottom .main');
await ready();
check('the run starts with that bag', await inPlace('table') && await state(() => window.biscuit.run.bagId === 'classic' && window.biscuit.run.round === 1));

// ---- Shop ----

await state(() => {
  const b = window.biscuit;
  const run = b.game.createRun(9);
  run.target = 0;
  b.game.endTurn(run);
  run.gold = 90;
  run.shop.recipes = ['gild', 'dye'];
  b.run = run;
  b.resume();
});
await ready();
for (const name of ['tile_0', 'combo_1', 'special_0', 'chisel_0']) {
  const at = await spot('offer', name);
  await tap(at);
  const card = await page.locator('.tip').boundingBox({ timeout: 2000 }).catch(() => null);
  const gap = card && Math.max(card.y - at.y, at.y - card.y - card.height);
  check(`${name}: its card opens next to it (${Math.round(gap)} px) and on screen`, card && gap > 0 && gap < 60 && card.x >= 0 && card.x + card.width <= width && card.y >= 0);
  const before = await state(() => window.biscuit.run.gold);
  await tapOn('.tip .main');
  check(`${name}: buying spends gold`, await state(() => window.biscuit.run.gold) < before);
}
const tag = await page.locator('.tag').first().boundingBox();
await tap({ x: tag.x + tag.width / 2, y: tag.y + tag.height / 2 });
check('touching a price opens its card', await page.locator('.tip').isVisible());
await tap({ x: width / 2, y: 20 });
check('touching outside closes the card', !(await page.locator('.tip').isVisible()));
check('sound is running after a touch', await state(() => window.biscuit.audioState?.() === 'running'));

// ---- Kiln ----

await tapOn('.bottom .main');
await ready();
check('next goes from the shop to the kiln', await inPlace('kiln'));
await tap(await spot('kiln', 1));
await page.waitForTimeout(900);
await tapOn('.recipes button:nth-child(2)');
await tapOn('.swatches button:last-child');
await page.screenshot({ path: '.shots/touch-kiln.png' });
const shown = await state(() => { const b = window.biscuit; return b.run.bag.find((d) => d.uid === b.kiln.inside).colors.length; });
await tapOn('.bottom .quiet');
await ready();
await page.waitForTimeout(2500);
check('baking adds the chosen colour to the die', shown === 1 && await state(() => { const b = window.biscuit; return b.run.bag.find((d) => d.uid === b.kiln.inside).colors.length === 2; }));
check('only one die per visit', await page.locator('.bottom .quiet').isDisabled());
await tapOn('.bottom .main');
await ready();
check('next goes from the kiln to the round', await inPlace('table') && await state(() => window.biscuit.run.round === 2));

// ---- Table ----

await state(() => { window.biscuit.run.target = 9999; });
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
check('dragging a die with the finger places it', await state(() => window.biscuit.run.board.cells[0]?.uid === window.biscuit.run.hand[0].uid));
await tap(await spot('die', 1));
await tap(await spot('cell', 1));
check('tapping a die and a cell places it', await state(() => window.biscuit.run.board.cells[1]?.uid === window.biscuit.run.hand[1].uid));
await tapOn('.bottom .main');
await ready();

const greys = () => state(() => { const { run, table } = window.biscuit; return [0, 1].map((i) => table.dice.get(run.board.cells[i].uid).grey); });
check('fired dice are grey', (await greys()).every(Boolean));
await state(() => {
  const { run, table } = window.biscuit;
  run.specials = [['kiln', 0, 1], ['bud', 2, 2], ['pick', 0, 'left']].map(([id, face, value], i) => ({ uid: 700 + i, id, face, value, used: false }));
  table.settle(run);
});
await page.waitForTimeout(1500);
await tap(await spot('special', 0));
check('touching a unique die explains it', await page.locator('.tip').isVisible());
await tap(await spot('cell', 2));
await page.waitForTimeout(1200);
check('Ascua wakes up only the grey die beside it', (await greys()).join() === 'true,false');
await tap(await spot('cell', 2));
await page.waitForTimeout(900);
check('taking it back turns it grey again', (await greys()).every(Boolean));
await tap(await spot('special', 1));
await tap(await spot('cell', 4));
await page.waitForTimeout(900);
check('Brote shows the copies it will leave', await state(() => window.biscuit.table.ghosts.size) === 2);
await page.screenshot({ path: '.shots/touch-bud.png' });
await tap(await spot('cell', 4));
await tap(await spot('cell', 1));
await page.waitForTimeout(700);
check('one touch only aims the chisel', await state(() => window.biscuit.table.armed === 1 && Boolean(window.biscuit.run.board.cells[1])));
await tap(await spot('cell', 1));
await ready();
check('the second touch breaks the die', await state(() => window.biscuit.run.board.cells[1] === null));

// ---- Winning opens the next bag and level, and it stays open ----

await state(() => { const { run } = window.biscuit; run.round = 16; run.target = 1; run.boss = null; });
await tap(await spot('die', 0));
await tap(await spot('cell', 5));
await tapOn('.bottom .main');
await page.waitForSelector('.screen h1');
await page.waitForTimeout(800);
const news = await page.locator('.screen').innerText();
check('winning announces the new bag and the new level', news.includes('Bolsa de azafrán') && news.includes('Esmalte de cobre'));
await page.screenshot({ path: '.shots/touch-win.png' });
await page.goto(url);
await page.waitForSelector('.screen button');
await page.waitForTimeout(800);
await tapOn('.screen button:has-text("Partida nueva")');
await ready();
check('after closing the game the second bag is still open', await page.locator('.tag.shut').count() === 2);
await page.screenshot({ path: '.shots/touch-bags.png' });
console.log(failed ? `${failed} failed` : 'all passed');
await browser.close();
process.exit(failed ? 1 : 0);
