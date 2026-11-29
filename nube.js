// Optional Google Play Games Services (Snapshots) cloud sync for Android builds.

const SNAPSHOT_NAME = 'bescuit_save_v1';
const SAVE_DEBOUNCE_MS = 1200;

function getPlugin() {
  if (typeof window === 'undefined') return null;
  return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PlayGamesSave
    ? window.Capacitor.Plugins.PlayGamesSave
    : null;
}

export function mergeProgression(localProg, remoteProg, deckOrder = ['classic', 'saffron', 'even', 'relics']) {
  const localUnlocked = Array.isArray(localProg && localProg.unlocked) ? localProg.unlocked : ['classic'];
  const remoteUnlocked = Array.isArray(remoteProg && remoteProg.unlocked) ? remoteProg.unlocked : [];
  const unlockedSet = new Set(localUnlocked.concat(remoteUnlocked));
  const unlocked = deckOrder.filter(k => unlockedSet.has(k));
  unlockedSet.forEach(k => { if (unlocked.indexOf(k) < 0) unlocked.push(k); });
  if (!unlocked.length) unlocked.push('classic');

  const completed = {};
  const lc = (localProg && localProg.completed) || {};
  const rc = (remoteProg && remoteProg.completed) || {};
  const keys = new Set(Object.keys(lc).concat(Object.keys(rc)));
  keys.forEach(k => {
    const lv = typeof lc[k] === 'number' ? lc[k] : -1;
    const rv = typeof rc[k] === 'number' ? rc[k] : -1;
    const best = Math.max(lv, rv);
    if (best >= 0) completed[k] = best;
  });

  return { unlocked, completed };
}

export function createCloudSync({ getLocalSnapshot, applyCloudSnapshot }) {
  let timer = 0;
  let pendingPayload = null;
  let saving = false;

  async function flush() {
    const plugin = getPlugin();
    if (!plugin || !pendingPayload || saving) return;
    const payload = pendingPayload;
    pendingPayload = null;
    saving = true;
    try {
      await plugin.saveSnapshot({
        name: SNAPSHOT_NAME,
        data: JSON.stringify(payload),
        description: 'Bescuit: Dau i Forn',
      });
    } catch {
      /* LocalStorage remains the source of truth if offline or unsigned. */
    } finally {
      saving = false;
      if (pendingPayload) flush();
    }
  }

  function schedule() {
    if (!getPlugin()) return;
    pendingPayload = getLocalSnapshot();
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_DEBOUNCE_MS);
  }

  async function syncOnStart() {
    const plugin = getPlugin();
    if (!plugin) return false;
    try {
      const res = await plugin.loadSnapshot({ name: SNAPSHOT_NAME });
      if (!res || !res.signedIn) return false;
      const local = getLocalSnapshot();
      if (!res.data) {
        if ((local.progression && (local.progression.unlocked.length > 1 || Object.keys(local.progression.completed || {}).length > 0)) || local.run) {
          pendingPayload = local;
          await flush();
        }
        return false;
      }
      const remote = JSON.parse(res.data);
      const mergedProg = mergeProgression(local.progression, remote.progression);
      const localTs = Number(local.updatedAt) || 0;
      const remoteTs = Number(remote.updatedAt) || 0;
      const useRemoteRun = Boolean(remote.run) && (!local.run || remoteTs > localTs);
      const nextRun = useRemoteRun ? remote.run : local.run;
      const changed = applyCloudSnapshot({
        progression: mergedProg,
        run: nextRun,
        useRemoteRun,
        updatedAt: Math.max(localTs, remoteTs, Date.now()),
      });
      if (!useRemoteRun && (localTs > remoteTs || JSON.stringify(mergedProg) !== JSON.stringify(remote.progression || {}))) {
        pendingPayload = getLocalSnapshot();
        await flush();
      }
      return changed;
    } catch {
      return false;
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && pendingPayload) {
        clearTimeout(timer);
        flush();
      }
    });
  }

  return { schedule, syncOnStart, flush };
}
