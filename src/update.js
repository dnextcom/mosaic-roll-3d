import { Capacitor, registerPlugin } from '@capacitor/core';

// Tells when Google Play has a newer version. It downloads while the game goes on, and nothing restarts by itself.
// step: null (nothing to tell), 'available', 'loading' or 'ready' to restart. plugin: null outside the Android app
export class Updates {
  constructor(plugin) {
    this.plugin = plugin;
    this.step = null;
    this.onChange = () => {};
  }

  set(step) {
    if (step === this.step) return;
    this.step = step;
    this.onChange(step);
  }

  async check() {
    if (!this.plugin) return;
    try {
      if (!this.listening) {
        this.listening = true;
        await this.plugin.addListener('state', ({ step }) => this.set(step === 'failed' ? 'available' : step));
      }
      const { available, loading, ready } = await this.plugin.status();
      if (ready) this.set('ready');
      else if (loading) this.set('loading');
      else if (available && this.step !== 'loading') this.set('available');
    } catch { /* offline, or not installed from Google Play */ }
  }

  // What touching the notice does
  async go() {
    if (this.step === 'ready') { await this.plugin.install(); return; }
    if (this.step !== 'available') return;
    this.set('loading');
    try {
      const { started } = await this.plugin.start();
      if (!started) this.set('available');
    } catch { this.set('available'); }
  }
}

export const updates = new Updates(typeof window !== 'undefined' && Capacitor.isNativePlatform() ? registerPlugin('Update') : null);
