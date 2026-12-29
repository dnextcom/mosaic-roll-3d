import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Updates } from '../src/update.js';

// Google Play as the plugin tells it
const store = (first) => {
  const plugin = {
    calls: [], answer: first, tell: null,
    addListener: async (name, listener) => { plugin.tell = listener; },
    status: async () => { if (plugin.answer instanceof Error) throw plugin.answer; return plugin.answer; },
    start: async () => { plugin.calls.push('start'); return plugin.accepts ?? { started: true }; },
    install: async () => { plugin.calls.push('install'); },
  };
  return plugin;
};
const ready = async (first) => {
  const plugin = store(first);
  const seen = [];
  const updates = new Updates(plugin);
  updates.onChange = (step) => seen.push(step);
  await updates.check();
  return { plugin, updates, seen };
};

describe('versión nueva', () => {
  test('sin versión nueva, sin tienda o en la web no se dice nada', async () => {
    for (const first of [{ available: false }, new Error('no es de Google Play')]) assert.equal((await ready(first)).updates.step, null);
    const web = new Updates(null);
    await web.check();
    assert.equal(web.step, null);
  });
  test('se ofrece, se descarga mientras se juega y al final pide reiniciar', async () => {
    const { plugin, updates, seen } = await ready({ available: true });
    assert.equal(updates.step, 'available');
    await updates.go();
    assert.equal(updates.step, 'loading');
    plugin.tell({ step: 'loading' });
    plugin.tell({ step: 'ready' });
    assert.equal(updates.step, 'ready');
    await updates.go();
    assert.deepEqual(plugin.calls, ['start', 'install']);
    assert.deepEqual(seen, ['available', 'loading', 'ready']);
  });
  test('mientras se descarga, tocar otra vez no hace nada', async () => {
    const { plugin, updates } = await ready({ available: true });
    await updates.go();
    await updates.go();
    assert.deepEqual(plugin.calls, ['start']);
  });
  test('si se dice que no o falla la descarga, se puede volver a intentar', async () => {
    const { plugin, updates } = await ready({ available: true });
    plugin.accepts = { started: false };
    await updates.go();
    assert.equal(updates.step, 'available');
    plugin.accepts = { started: true };
    await updates.go();
    plugin.tell({ step: 'failed' });
    assert.equal(updates.step, 'available');
  });
  test('una descarga que ya terminó pide reiniciar al volver al juego', async () => {
    const { updates } = await ready({ available: false, ready: true });
    assert.equal(updates.step, 'ready');
  });
  test('volver al juego a mitad de la descarga no la pierde de vista', async () => {
    const { updates } = await ready({ available: true });
    await updates.go();
    await updates.check();
    assert.equal(updates.step, 'loading');
  });
});
