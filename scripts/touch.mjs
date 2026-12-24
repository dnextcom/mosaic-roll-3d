// Checks the shop and the kiln with real touches: a phone sends an extra click after each one
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const [width, height] = (process.env.SIZE ?? '390x844').split('x').map(Number);
const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
const page = await context.newPage();
let failed = 0;
const check = (name, ok) => { console.log(ok ? 'pass' : 'FAIL', name); if (!ok) failed++; };
page.on('pageerror', (e) => check(`no exceptions: ${e.stack}`, false));
page.setDefaultTimeout(120000);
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

await page.goto(`${process.env.URL ?? 'http://localhost:8090/'}?debug&seed=4`);
await page.waitForSelector('.screen button');
await page.evaluate(() => {
  const b = window.biscuit;
  const run = b.game.createRun(9);
  run.target = 0;
  b.game.endTurn(run);
  run.gold = 60;
  b.run = run;
  b.hud.close();
  b.resume();
});
await ready();

for (const spot of ['tile_0', 'combo_1', 'special_0', 'chisel_0']) {
  const at = await page.evaluate((s) => { const { stage, shop } = window.biscuit; return stage.toScreen(shop.items.get(s).object.position); }, spot);
  await tap(at);
  check(`${spot}: touching it opens its card`, await page.locator('.tip').isVisible());
  const card = await page.locator('.tip').boundingBox({ timeout: 2000 }).catch(() => null);
  const gap = card && Math.max(card.y - at.y, at.y - card.y - card.height);
  check(`${spot}: the card is next to it (${Math.round(gap)} px) and on screen`, card && gap > 0 && gap < 60 && card.x >= 0 && card.x + card.width <= width && card.y >= 0);
  if (spot === 'special_0') await page.screenshot({ path: '.shots/touch-tip.png' });
  if (await page.locator('.tip').isVisible()) {
    const before = await page.evaluate(() => window.biscuit.run.gold);
    await tapOn('.tip .main');
    check(`${spot}: buying spends gold`, await page.evaluate(() => window.biscuit.run.gold) < before);
  }
}
const tag = await page.locator('.tag').first().boundingBox();
await tap({ x: tag.x + tag.width / 2, y: tag.y + tag.height / 2 });
check('touching a price opens its card', await page.locator('.tip').isVisible());
if (await page.locator('.tip').isVisible()) await tap({ x: width / 2, y: 20 });
check('touching outside closes the card', !(await page.locator('.tip').isVisible()));
check('sound is running after a touch', await page.evaluate(() => window.biscuit.audioState?.() === 'running'));
await page.screenshot({ path: '.shots/touch-shop.png' });

await page.waitForTimeout(300);
await tapOn('.bottom .main');
await ready();
check('next goes from the shop to the kiln', await page.evaluate(() => window.biscuit.place) === 'kiln');
const die = (n) => page.evaluate((i) => { const { stage, kiln, run } = window.biscuit; return stage.toScreen(kiln.dice.get(kiln.sorted(run)[i].uid).position); }, n);
await tap(await die(1));
await page.waitForTimeout(1500);
await page.screenshot({ path: '.shots/touch-kiln-1.png' });
await tapOn('.tabs button:nth-child(2)');
await tapOn('.change button:nth-child(3)');
await page.waitForTimeout(500);
await page.screenshot({ path: '.shots/touch-kiln-2.png' });
await tapOn('.bottom .quiet');
await ready();
await page.waitForTimeout(3000);
check('repeating copies the chosen face', await page.evaluate(() => window.biscuit.run.bag.some((d) => d.faces.join() === '2,3,3,4,5,6')));

await tapOn('.bottom .main');
await ready();
check('next goes from the kiln to the round', await page.evaluate(() => window.biscuit.run.phase === 'play' && window.biscuit.place === 'table'));
await page.evaluate(() => { window.biscuit.run.target = 9999; });
const spotOf = (kind, n) => page.evaluate(([k, i]) => {
  const { stage, table, run } = window.biscuit;
  const point = k === 'cell' ? table.cellPoint(i) : k === 'special' ? table.specialPoint(i) : table.dice.get(run.hand[i].uid).position;
  return stage.toScreen(point);
}, [kind, n]);
const cdp = await context.newCDPSession(page);
const from = await spotOf('die', 0);
const to = await spotOf('cell', 0);
to.y += 34;
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
for (let k = 1; k <= 8; k++) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * k) / 8, y: from.y + ((to.y - from.y) * k) / 8 }] });
  await page.waitForTimeout(50);
}
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await page.waitForTimeout(900);
check('dragging a die with the finger places it', await page.evaluate(() => window.biscuit.run.board.cells[0]?.uid === window.biscuit.run.hand[0].uid));
await tap(await spotOf('die', 1));
await tap(await spotOf('cell', 1));
check('tapping a die and a cell places it', await page.evaluate(() => window.biscuit.run.board.cells[1]?.uid === window.biscuit.run.hand[1].uid));
await tapOn('.bottom .main');
await ready();

// The tide wakes up the grey dice of its row as soon as it is placed
const greys = () => page.evaluate(() => { const { run, table } = window.biscuit; return [0, 1].map((i) => table.dice.get(run.board.cells[i].uid).used); });
check('fired dice are grey', (await greys()).every(Boolean));
await page.evaluate(() => { const { run, table } = window.biscuit; run.specials = ['tide', 'wild', 'volcano'].map((id, i) => ({ uid: 700 + i, id, value: 2 + i, used: false })); table.settle(run); });
await page.waitForTimeout(2500);
await tap(await spotOf('special', 0));
check('touching a special die explains it', await page.locator('.tip').isVisible());
await page.screenshot({ path: '.shots/touch-special.png' });
await tap(await spotOf('cell', 2));
await page.waitForTimeout(1200);
check('placing the tide wakes up its row', (await greys()).every((g) => !g));
await page.screenshot({ path: '.shots/touch-tide.png' });
await tap(await spotOf('cell', 2));
await page.waitForTimeout(900);
check('taking it back turns them grey again', (await greys()).every(Boolean));

await tap(await spotOf('cell', 1));
await page.waitForTimeout(700);
check('one touch only aims the chisel', await page.evaluate(() => window.biscuit.table.armed === 1 && Boolean(window.biscuit.run.board.cells[1])));
await page.screenshot({ path: '.shots/touch-chisel.png' });
await tap(await spotOf('cell', 1));
await ready();
check('the second touch breaks the die', await page.evaluate(() => window.biscuit.run.board.cells[1] === null));
console.log(failed ? `${failed} failed` : 'all passed');
await browser.close();
process.exit(failed ? 1 : 0);
