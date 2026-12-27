import { Capacitor, registerPlugin } from '@capacitor/core';

export const FULL_PRODUCT_ID = 'full_game';
const CACHE_KEY = 'bescuit.full';

const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const trialPreview = params.has('trial');
const native = typeof window !== 'undefined' && Capacitor.isNativePlatform();
const plugin = native ? registerPlugin('Billing') : null;

const readCache = () => {
  try { return localStorage.getItem(CACHE_KEY) === '1'; } catch { return false; }
};
const writeCache = (value) => {
  try {
    if (value) localStorage.setItem(CACHE_KEY, '1');
    else localStorage.removeItem(CACHE_KEY);
  } catch { /* ignore private storage errors */ }
};

let state = {
  // Web (GitHub Pages / browser) is completely free; Android uses Play Billing + offline cache
  owned: !trialPreview && (!native || readCache()),
  pending: false,
  verified: !native,
  price: null,
};
const listeners = new Set();

function apply(next) {
  if (!next || typeof next !== 'object') return state;
  const wasOwned = state.owned;
  if (next.verified) {
    state.verified = true;
    state.owned = Boolean(next.owned);
    if (native) writeCache(state.owned);
  } else if (next.owned) {
    state.owned = true;
    if (native) writeCache(true);
  }
  if ('pending' in next) state.pending = Boolean(next.pending);
  if (next.price) state.price = next.price;
  if (wasOwned !== state.owned) listeners.forEach((fn) => fn(state));
  return state;
}

export const isNativeBilling = () => native || trialPreview;
export const isFullOwned = () => state.owned;
export const isPurchasePending = () => state.pending;
export const fullPrice = () => state.price;
export const onBillingChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export async function initBilling() {
  if (!plugin) return state;
  try {
    await plugin.addListener('status', (next) => apply(next));
    apply(await plugin.status());
  } catch { /* offline or not installed from Google Play */ }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshBilling();
  });
  return state;
}

export async function refreshBilling() {
  if (!plugin) return state;
  try { return apply(await plugin.status()); } catch { return state; }
}

export async function buyFullGame() {
  if (!plugin) return { ok: state.owned, cancelled: false, pending: false, unavailable: true };
  try {
    const res = await plugin.buy();
    apply(res);
    return { ok: state.owned, cancelled: Boolean(res?.cancelled), pending: Boolean(res?.pending), unavailable: Boolean(res?.unavailable) };
  } catch (err) {
    return { ok: state.owned, cancelled: false, pending: false, error: err?.message ?? 'error' };
  }
}

export async function restoreFullGame() {
  if (!plugin) return { ok: state.owned, verified: !native };
  try {
    const res = await plugin.restore();
    apply(res);
    return { ok: state.owned, verified: Boolean(res?.verified), pending: Boolean(res?.pending) };
  } catch (err) {
    return { ok: state.owned, verified: false, error: err?.message ?? 'error' };
  }
}
