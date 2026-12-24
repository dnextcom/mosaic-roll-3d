// Plays a long run through the real interface with a simple strategy, reloading halfway
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 240, height: 520 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.setDefaultTimeout(120000);
const url = `${process.env.URL ?? 'http://localhost:8090/'}?debug&seed=${process.env.SEED ?? 21}`;
const goal = Number(process.env.ROUNDS ?? 6);

const ready = async () => {
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.biscuit.clock.speed = 6; });
  await page.waitForFunction(() => { const b = window.biscuit; if (!b.pointer.enabled) b.clock.speed = 6; return b.pointer.enabled; }, null, { polling: 100 });
};
const sceneMatches = () => page.evaluate(async () => {
  const { run, table } = window.biscuit;
  await new Promise((r) => setTimeout(r, 1500));
  const wanted = [...table.homes(run).keys()].sort().join();
  const shown = [...table.dice.keys()].sort().join();
  return wanted === shown ? null : `scene has ${shown}, run has ${wanted}`;
});

await page.goto(url);
await page.click('.screen .main');
await ready();
let reloaded = false;
for (let guard = 0; guard < 80; guard++) {
  const { phase, round, turn } = await page.evaluate(() => window.biscuit.run);
  if (phase === 'lost' || round > goal) { console.log(`end: ${phase}, round ${round}`); break; }
  if (phase === 'play') {
    await page.evaluate(() => {
      const { run, game, table } = window.biscuit;
      // Best single placement for each die, one after another
      for (const uid of [...run.hand.map((d) => d.uid), ...run.specials.filter((s) => !s.used).map((s) => s.uid)]) {
        let best = null;
        run.board.cells.forEach((c, i) => {
          if (c || run.board.broken.includes(i)) return;
          const copy = structuredClone(run);
          if (!game.place(copy, uid, i)) return;
          const { total } = game.preview(copy);
          if (!best || total > best.total) best = { total, i };
        });
        if (best) table.actions.place(uid, best.i);
      }
      run.target = Math.min(run.target, 40);
    });
    const problem = await sceneMatches();
    if (problem) errors.push(`round ${round} turn ${turn}: ${problem}`);
    if (round === 3 && !reloaded) {
      reloaded = true;
      const before = await page.evaluate(() => JSON.stringify(window.biscuit.run.board));
      await page.goto(url);
      await page.click('text=Continuar');
      await ready();
      const after = await page.evaluate(() => JSON.stringify(window.biscuit.run.board));
      console.log('reload keeps the board:', before === after);
    }
    await page.click('.bottom .main');
    await ready();
  } else {
    if (await page.$('.sheet .main')) await page.click('.sheet .main');
    await ready();
    await page.waitForSelector('text=Siguiente');
    const buys = await page.evaluate(() => {
      const { shop, run } = window.biscuit;
      return [...shop.items.values()].filter(({ offer }) => offer.price <= run.gold).map(({ object }) => window.biscuit.stage.toScreen(object.position));
    });
    if (buys.length) {
      await page.mouse.click(buys[0].x, buys[0].y);
      const buy = await page.$('.tip .main:not([disabled])');
      if (buy) await buy.click(); else await page.evaluate(() => window.biscuit.hud.closeTip());
    }
    const state = await page.evaluate(() => { const { run } = window.biscuit; return `gold ${run.gold}, tiles ${run.tiles.map((t) => t.id)}, specials ${run.specials.map((s) => s.id)}`; });
    console.log(`round ${round} done: ${state}`);
    await page.click('.bottom .main');
    await ready();
    await page.click('.bottom .main');
    await ready();
  }
}
console.log(errors.length ? `ERRORS\n${errors.join('\n')}` : 'no errors');
await browser.close();
