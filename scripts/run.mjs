// Plays a long run through the real interface with a simple strategy, reloading halfway
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium', args: [...(process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--headless=new', '--use-angle=gles', '--use-gl=angle', '--ignore-gpu-blocklist']), '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 240, height: 520 }, locale: 'es-ES' });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.setDefaultTimeout(240000);
const url = `${process.env.URL ?? 'http://localhost:8090/'}?debug&todo&notips`;
const goal = Number(process.env.ROUNDS ?? 6);
const options = { bag: process.env.BAG ?? 'classic', difficulty: Number(process.env.LEVEL ?? 0) };

const ready = async () => {
  const duel = await page.$('.duel button');
  if (duel) await duel.click();
  await page.waitForTimeout(150);
  await page.waitForFunction(() => window.bescuit.place !== 'title', null, { polling: 100 });
  await page.waitForFunction(() => { const b = window.bescuit; document.querySelector('.duel button')?.click(); if (!b.pointer.enabled) b.clock.speed = 6; return b.pointer.enabled; }, null, { polling: 100 });
};
const sceneMatches = () => page.evaluate(async () => {
  const { run, table } = window.bescuit;
  await new Promise((r) => setTimeout(r, 1500));
  const wanted = [...table.homes(run).keys()].sort().join();
  const shown = [...table.dice.keys()].sort().join();
  return wanted === shown ? null : `scene has ${shown}, run has ${wanted}`;
});

await page.goto(url);
await page.waitForSelector('.screen button');
await page.evaluate(([o, seed]) => { const b = window.bescuit; b.run = b.game.createRun(seed, o); b.hud.close(); b.resume(); }, [options, Number(process.env.SEED ?? 21)]);
await ready();
let reloaded = false;
for (let guard = 0; guard < 90; guard++) {
  if (await page.$('.duel')) await page.click('.duel button');
  const { phase, round, turn } = await page.evaluate(() => window.bescuit.run);
  if (phase === 'lost' || phase === 'won' || round > goal) { console.log(`end: ${phase}, round ${round}`); break; }
  if (phase === 'play') {
    await page.evaluate(() => {
      const { run, game, table } = window.bescuit;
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
      const before = await page.evaluate(() => JSON.stringify(window.bescuit.run.board));
      await page.goto(url);
      await page.click('.screen .main');
      await ready();
      const after = await page.evaluate(() => JSON.stringify(window.bescuit.run.board));
      console.log('reload keeps the board:', before === after);
    }
    await page.click('.bottom .main');
    await ready();
  } else {
    if (await page.$('.sheet .main')) await page.click('.sheet .main');
    await ready();
    await page.waitForSelector('text=Siguiente');
    // Buys what it can pay, the most expensive first
    for (let k = 0; k < 3; k++) {
      const at = await page.evaluate(() => {
        const { shop, run, stage } = window.bescuit;
        const able = [...shop.items.values()].filter(({ offer }) => offer.price <= run.gold && (offer.kind !== 'special' || run.specials.length < 2)).sort((a, b) => b.offer.price - a.offer.price)[0];
        return able && stage.toScreen(able.object.position);
      });
      if (!at) break;
      await page.mouse.click(at.x, at.y);
      const buy = await page.$('.tip .main:not([disabled])');
      if (buy) await buy.click(); else { await page.evaluate(() => window.bescuit.hud.closeTip()); break; }
      await page.waitForTimeout(200);
    }
    await page.click('.bottom .main');
    await ready();
    // Bakes the first die that accepts the first recipe
    await page.evaluate(() => { const { kiln, run } = window.bescuit; kiln.toggle(run.bag[0].uid); });
    const oven = await page.$('.bottom .fire:not([disabled])');
    if (oven) {
      await oven.click();
      // It asks first when the die would lose another improvement
      const sure = await page.$('.sheet .main');
      if (sure) await sure.click();
      await ready();
    }
    const news = await page.evaluate(() => {
      const { run } = window.bescuit;
      return `gold ${run.gold}, tiles ${run.tiles.map((t) => t.id)}, unique ${run.specials.map((s) => s.id)}, baked ${run.bag.flatMap((d) => Object.keys(d.baked))}`;
    });
    console.log(`round ${round} done: ${news}`);
    await page.click(oven ? '.bottom .main' : '.bottom .quiet');
    await ready();
  }
}
console.log(errors.length ? `ERRORS\n${errors.join('\n')}` : 'no errors');
await browser.close();
