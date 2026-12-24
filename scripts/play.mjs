// Plays the built game in a phone-sized browser with real touches and saves screenshots to .shots/
import { chromium } from 'playwright-core';

const url = process.env.URL ?? 'http://localhost:5199/';
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGE ERROR', e.stack.split('\n').slice(0, 4).join('\n')); });
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.setDefaultTimeout(120000);

const shot = async (name) => { await page.screenshot({ path: `.shots/${name}.png` }); console.log('shot', name); };
const ready = () => page.waitForFunction(() => window.biscuit?.pointer.enabled, null, { polling: 200 });
const at = (what, i) => page.evaluate(([kind, n]) => {
  const { table, stage, run } = window.biscuit;
  const point = kind === 'cell' ? table.cellPoint(n) : table.dice.get(run.hand[n].uid).position;
  return stage.toScreen(point);
}, [what, i]);

async function drag(from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let k = 1; k <= 6; k++) {
    await page.mouse.move(from.x + ((to.x - from.x) * k) / 6, from.y + ((to.y - from.y) * k) / 6);
    await page.waitForTimeout(60);
  }
  await page.mouse.up();
  await page.waitForTimeout(500);
}

await page.goto(`${url}?debug&seed=${process.env.SEED ?? 3}`);
await page.waitForSelector('.screen button');
await page.waitForTimeout(1500);
await shot('01-title');
await page.click('.screen .main');
await page.waitForTimeout(700);
await ready();
await page.waitForTimeout(500);
await shot('02-hand');

// One die dragged, the rest placed by tapping
const die = await at('die', 0);
const cell = await at('cell', 0);
await drag(die, { x: cell.x, y: cell.y + 34 });
console.log('drag placed the die:', await page.evaluate(() => Boolean(window.biscuit.run.board.cells[0])));
for (let i = 1; i < 4; i++) {
  const d = await at('die', i);
  await page.mouse.click(d.x, d.y);
  await page.waitForTimeout(150);
  const c = await at('cell', i);
  await page.mouse.click(c.x, c.y);
  await page.waitForTimeout(500);
}
console.log('dice on board:', await page.evaluate(() => window.biscuit.run.board.cells.filter(Boolean).length));
await shot('03-placed');
await page.evaluate(() => { window.biscuit.run.target = 999; });
await page.click('.main');
await page.waitForTimeout(900);
await shot('04-scoring');
await ready();
await page.waitForTimeout(500);
await shot('05-second-turn');

const grey = await at('cell', 1);
await page.evaluate(() => window.biscuit.table.select('chisel'));
await page.mouse.click(grey.x, grey.y);
await ready();
await page.waitForTimeout(400);
console.log('chisel emptied the cell:', await page.evaluate(() => window.biscuit.run.board.cells[1] === null));
await shot('06-chisel');

await page.evaluate(() => { window.biscuit.run.target = 1; window.biscuit.run.gold = 40; });
await page.click('.main');
await page.waitForSelector('.sheet');
await shot('07-won');
await page.click('.sheet .main');
await page.waitForTimeout(400);
await ready();
await page.waitForTimeout(700);
await shot('08-shop');
const offer = await page.evaluate(() => window.biscuit.stage.toScreen(window.biscuit.shop.items.get('tile_0').object.position));
await page.mouse.click(offer.x, offer.y);
await page.waitForSelector('.sheet');
await shot('09-offer');
await page.click('.sheet .main');
await page.waitForTimeout(900);
console.log('tiles owned:', await page.evaluate(() => window.biscuit.run.tiles.length));
await page.click('[aria-label=Horno]');
await page.waitForTimeout(400);
await ready();
await page.waitForTimeout(500);
await shot('10-kiln');
await page.evaluate(() => { const { kiln, run } = window.biscuit; kiln.toggle(run.bag[0].uid); kiln.toggle(run.bag[1].uid); });
await page.waitForTimeout(800);
await shot('11-kiln-loaded');
await page.click('.bottom .main');
await page.waitForTimeout(1500);
await shot('12-baking');
await page.waitForTimeout(300);
await ready();
await page.waitForTimeout(500);
await shot('13-baked');
await page.click('[aria-label="Volver a la tienda"]');
await page.waitForTimeout(400);
await ready();
await page.click('.bottom .main');
await page.waitForTimeout(400);
await ready();
await page.waitForTimeout(400);
await shot('14-round-2');
await page.click('[aria-label=Combos]');
await page.waitForTimeout(400);
await shot('15-combos');
console.log('triangles', await page.evaluate(() => window.biscuit.stage.renderer.info.render));
console.log(errors.length ? `ERRORS\n${[...new Set(errors)].join('\n')}` : 'no browser errors');
await browser.close();
