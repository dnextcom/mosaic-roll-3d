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

await page.goto(`${process.env.URL ?? 'http://localhost:5199/'}?debug&seed=4`);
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
  check(`${spot}: touching it opens its sheet`, await page.locator('.sheet').isVisible());
  if (await page.locator('.sheet').isVisible()) {
    const before = await page.evaluate(() => window.biscuit.run.gold);
    await tapOn('.sheet .main');
    check(`${spot}: buying spends gold`, await page.evaluate(() => window.biscuit.run.gold) < before);
  }
}
const tag = await page.locator('.tag').first().boundingBox();
await tap({ x: tag.x + tag.width / 2, y: tag.y + tag.height / 2 });
check('touching a price opens its sheet', await page.locator('.sheet').isVisible());
if (await page.locator('.sheet').isVisible()) await tap({ x: width / 2, y: 20 });
check('touching outside closes the sheet', !(await page.locator('.sheet').isVisible()));
check('sound is running after a touch', await page.evaluate(() => window.biscuit.audioState?.() === 'running'));
await page.screenshot({ path: '.shots/touch-shop.png' });

await tapOn('[aria-label=Horno]');
await ready();
await page.screenshot({ path: '.shots/touch-kiln-1.png' });
const die = (n) => page.evaluate((i) => { const { stage, kiln, run } = window.biscuit; const uid = kiln.sorted(run)[i].uid; return stage.toScreen(kiln.dice.get(uid).position); }, n);
await tap(await die(1));
await page.waitForTimeout(1500);
await page.screenshot({ path: '.shots/touch-kiln-2.png' });
await tapOn('.tabs button:nth-child(3)');
await page.waitForTimeout(800);
await page.screenshot({ path: '.shots/touch-kiln-3.png' });
await tapOn('.tabs button:nth-child(1)');
check('fusing asks for another die', await page.locator('text=Toca otro dado').isVisible());
await tap(await die(5));
await page.waitForTimeout(1500);
await page.screenshot({ path: '.shots/touch-kiln-4.png' });
const dice = await page.evaluate(() => window.biscuit.run.bag.length);
await tapOn('.bottom .main');
await ready();
check('fusing leaves one die less', await page.evaluate(() => window.biscuit.run.bag.length) === dice - 1);

// The table: drag, tap and chisel
await tapOn('[aria-label="Volver a la tienda"]');
await ready();
await tapOn('text=Siguiente');
await ready();
await page.evaluate(() => { window.biscuit.run.target = 9999; });
const spotOf = (kind, n) => page.evaluate(([k, i]) => {
  const { stage, table, run } = window.biscuit;
  return stage.toScreen(k === 'cell' ? table.cellPoint(i) : table.dice.get(run.hand[i].uid).position);
}, [kind, n]);
const cdp = await context.newCDPSession(page);
const from = await spotOf('die', 0);
const to = await spotOf('cell', 4);
to.y += 34;
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
for (let k = 1; k <= 8; k++) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * k) / 8, y: from.y + ((to.y - from.y) * k) / 8 }] });
  await page.waitForTimeout(50);
}
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await page.waitForTimeout(900);
check('dragging a die with the finger places it', await page.evaluate(() => window.biscuit.run.board.cells[4]?.uid === window.biscuit.run.hand[0].uid));
await tap(await spotOf('die', 1));
await tap(await spotOf('cell', 0));
check('tapping a die and a cell places it', await page.evaluate(() => window.biscuit.run.board.cells[0]?.uid === window.biscuit.run.hand[1].uid));
await tapOn('.bottom .main');
await ready();
await tap(await page.evaluate(() => { const { stage, table } = window.biscuit; const p = table.chiselPoint(); p.x -= 0.7; return stage.toScreen(p); }));
await tap(await spotOf('cell', 4));
await ready();
check('the chisel removes a grey die', await page.evaluate(() => window.biscuit.run.board.cells[4] === null));
console.log(failed ? `${failed} failed` : 'all passed');
await browser.close();
process.exit(failed ? 1 : 0);
