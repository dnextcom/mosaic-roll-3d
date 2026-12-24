// Screenshots of crowded situations that take long to reach by playing
import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
});
const sizes = { phone: [390, 844], small: [360, 640], desktop: [1200, 800] };
const tiles = ['twins', 'dusk', 'mosaic', 'beacon', 'echo'];

for (const [name, round, size] of [['s2', 6, 'phone'], ['s3', 11, 'phone'], ['s4', 15, 'phone'], ['s5', 18, 'phone'], ['s1-small', 2, 'small'], ['s4-small', 15, 'small'], ['s1-desktop', 2, 'desktop']]) {
  const [width, height] = sizes[size];
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack));
  page.setDefaultTimeout(120000);
  await page.goto(`${process.env.URL ?? 'http://localhost:5199/'}?debug&seed=4`);
  await page.waitForSelector('.screen button');
  await page.evaluate(([r, ids]) => {
    const b = window.biscuit;
    const run = b.game.createRun(9);
    run.round = r;
    run.phase = 'shop';
    run.tiles = ids.map((id, i) => ({ uid: 800 + i, id, n: 4 }));
    run.specials = ['volcano', 'glass', 'sun'].map((id, i) => ({ uid: 820 + i, id, value: 3, used: false }));
    b.game.nextRound(run);
    b.run = run;
    b.hud.close();
    b.resume();
  }, [round - 1, tiles]);
  await page.waitForTimeout(500);
  await page.waitForFunction(() => window.biscuit.pointer.enabled, null, { polling: 200 });
  await page.evaluate(() => {
    const { run, table } = window.biscuit;
    run.hand.slice(0, 3).forEach((d, i) => table.actions.place(d.uid, i));
    table.actions.place(821, run.board.cols + 1);
  });
  await page.waitForTimeout(5000);
  const off = await page.evaluate(() => {
    const { run, table } = window.biscuit;
    return Math.max(...run.board.cells.map((c, i) => (c ? table.dice.get(c.uid).position.distanceTo(table.cellPoint(i)) : 0)));
  });
  console.log('largest gap between a die and its cell:', off.toFixed(3));
  await page.screenshot({ path: `.shots/${name}.png` });
  console.log('shot', name);
  await page.close();
}
await browser.close();
