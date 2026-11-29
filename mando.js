// Gamepad (Xbox / PlayStation / Switch / Android BT) + spatial menu focus support.

const AXIS_NAV_THRESHOLD = 0.52;
const AXIS_SCROLL_DEADZONE = 0.22;
const REPEAT_INITIAL_MS = 320;
const REPEAT_STEP_MS = 125;

const BTN = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  SELECT: 8,
  START: 9,
  L3: 10,
  R3: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
};

function isVisible(el) {
  if (!el || el.disabled) return false;
  if (el.closest('[hidden]')) return false;
  const closedDetails = el.closest('details:not([open])');
  if (closedDetails && !el.closest('summary')) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 1 && rect.height > 1;
}

function getActiveScope() {
  const plateTip = document.querySelector('#plate-tip:not([hidden]), #replace-tip:not([hidden])');
  if (plateTip && isVisible(plateTip)) return plateTip;

  const shelfBackdrop = document.querySelector('.plate-shelf-dialog-backdrop');
  if (shelfBackdrop && !shelfBackdrop.classList.contains('closing')) return shelfBackdrop;

  const dialog = document.getElementById('dialog');
  if (dialog && dialog.open) {
    const bookTip = dialog.querySelector('.book-tip:not([hidden])');
    if (bookTip && bookTip.querySelector('button:not(:disabled)') && isVisible(bookTip)) return bookTip;
    return dialog;
  }

  const codex = document.getElementById('codex');
  if (codex && codex.classList.contains('open')) return codex;

  const workshop = document.getElementById('workshop');
  if (workshop && !workshop.hidden) {
    const ztip = workshop.querySelector('.ztip:not([hidden])');
    if (ztip && ztip.querySelector('button:not(:disabled)') && isVisible(ztip)) return ztip;
    return workshop;
  }

  const start = document.getElementById('start');
  if (start && !start.hidden) return start;

  return null;
}

function focusablesIn(scope) {
  if (!scope) return [];
  const raw = scope.querySelectorAll('button, [href], select, input[type="radio"], summary');
  const list = [];
  for (let i = 0; i < raw.length; i++) {
    const el = raw[i];
    if (el.tabIndex < 0) continue;
    if (el.tagName === 'INPUT' && el.type === 'radio') {
      const label = el.closest('label');
      if (!label || !isVisible(label) || el.disabled) continue;
      list.push(el);
      continue;
    }
    if (isVisible(el)) list.push(el);
  }
  return list;
}

function targetRect(el) {
  if (el.tagName === 'INPUT' && el.type === 'radio') {
    const label = el.closest('label');
    if (label) return label.getBoundingClientRect();
  }
  return el.getBoundingClientRect();
}

export function createGamepadController(handlers) {
  let activeEl = null;
  let lastScope = null;
  let usedPad = false;
  let prevButtons = [];
  const dirTimers = { up: 0, down: 0, left: 0, right: 0 };
  let lastTick = 0;

  function clearFocus() {
    usedPad = false;
    if (activeEl) {
      activeEl.classList.remove('gamepad-focus');
      const wrap = activeEl.closest('.swatch');
      if (wrap) wrap.classList.remove('gamepad-focus');
      activeEl = null;
    }
  }

  function applyFocus(el) {
    if (!el) return;
    if (activeEl && activeEl !== el) {
      activeEl.classList.remove('gamepad-focus');
      const oldWrap = activeEl.closest('.swatch');
      if (oldWrap) oldWrap.classList.remove('gamepad-focus');
    }
    activeEl = el;
    el.classList.add('gamepad-focus');
    const wrap = el.closest('.swatch');
    if (wrap) wrap.classList.add('gamepad-focus');
    try {
      el.focus({ preventScroll: true });
    } catch {
      try { el.focus(); } catch {}
    }
    const scrollTarget = wrap || el;
    try {
      scrollTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } catch {}
  }

  const PREFERRED_ORDER = ['#diff-play-btn', '#play', '.bag-card.unlocked', '.btn-gold', '.door-main', '.ztip-action', '.btn-continue'];

  function pickDefaultFocus(scope) {
    const list = focusablesIn(scope);
    if (!list.length) return null;
    for (let i = 0; i < PREFERRED_ORDER.length; i++) {
      const sel = PREFERRED_ORDER[i];
      const match = list.find(el => el.matches(sel));
      if (match) return match;
    }
    return list[0];
  }

  function syncOverlayFocus() {
    if (!usedPad || handlers.isBoardActive()) {
      lastScope = null;
      return;
    }
    const scope = getActiveScope();
    if (!scope) {
      lastScope = null;
      return;
    }
    const list = focusablesIn(scope);
    const activeValid = activeEl && list.indexOf(activeEl) >= 0;
    if (scope !== lastScope || !activeValid) {
      lastScope = scope;
      const def = pickDefaultFocus(scope);
      if (def) applyFocus(def);
    }
  }

  function moveFocusInScope(scope, dir) {
    const list = focusablesIn(scope);
    if (!list.length) return;
    const current = activeEl && list.indexOf(activeEl) >= 0 ? activeEl : null;
    if (!current) {
      applyFocus(pickDefaultFocus(scope));
      return;
    }
    const curRect = targetRect(current);
    const cx = curRect.left + curRect.width / 2;
    const cy = curRect.top + curRect.height / 2;
    let best = null;
    let bestScore = Infinity;

    for (let i = 0; i < list.length; i++) {
      const cand = list[i];
      if (cand === current) continue;
      const r = targetRect(cand);
      const nx = r.left + r.width / 2;
      const ny = r.top + r.height / 2;
      const dx = nx - cx;
      const dy = ny - cy;
      let primary = 0;
      let cross = 0;
      if (dir === 'right') {
        if (dx <= 4) continue;
        primary = dx;
        cross = Math.abs(dy);
      } else if (dir === 'left') {
        if (dx >= -4) continue;
        primary = -dx;
        cross = Math.abs(dy);
      } else if (dir === 'down') {
        if (dy <= 4) continue;
        primary = dy;
        cross = Math.abs(dx);
      } else {
        if (dy >= -4) continue;
        primary = -dy;
        cross = Math.abs(dx);
      }
      const score = primary + cross * 2.4;
      if (score < bestScore) {
        bestScore = score;
        best = cand;
      }
    }
    if (best) applyFocus(best);
  }

  function activateFocused(scope) {
    const list = focusablesIn(scope);
    if (!list.length) return false;
    let el = activeEl && list.indexOf(activeEl) >= 0 ? activeEl : null;
    if (!el) {
      el = pickDefaultFocus(scope);
      if (el) applyFocus(el);
      return Boolean(el);
    }
    if (el.tagName === 'SELECT') {
      if (el.options.length > 0) {
        el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    }
    if (el.tagName === 'INPUT' && el.type === 'radio') {
      const label = el.closest('label');
      if (label) label.click();
      else el.click();
      return true;
    }
    el.click();
    setTimeout(syncOverlayFocus, 30);
    return true;
  }

  function scrollActiveScope(scope, dy) {
    if (!scope || Math.abs(dy) < AXIS_SCROLL_DEADZONE) return;
    const scroller = scope.querySelector('.window-body, .book-scroll, .plate-shelf-body, .codex-body, .bag-grid, .wall') || scope;
    if (scroller && scroller.scrollHeight > scroller.clientHeight) {
      scroller.scrollTop += dy * 14;
    }
  }

  function handleDirection(dir) {
    usedPad = true;
    if (handlers.isBoardActive()) {
      clearFocus();
      usedPad = true;
      handlers.onBoardDir(dir);
      return;
    }
    const scope = getActiveScope();
    if (scope) {
      syncOverlayFocus();
      moveFocusInScope(scope, dir);
    }
  }

  function handleButtonDown(code) {
    usedPad = true;
    if (handlers.isBoardActive()) {
      clearFocus();
      usedPad = true;
      handlers.onBoardAction(code);
      return;
    }
    syncOverlayFocus();
    const scope = getActiveScope();
    if (code === 'A') {
      if (scope) activateFocused(scope);
      return;
    }
    if (code === 'B') {
      handlers.onOverlayAction('B', scope);
      setTimeout(syncOverlayFocus, 30);
      return;
    }
    if (!handlers.onOverlayAction(code, scope) && code === 'START' && scope) {
      activateFocused(scope);
    }
    setTimeout(syncOverlayFocus, 30);
  }

  function poll(now) {
    const dt = lastTick ? Math.min(50, now - lastTick) : 16;
    lastTick = now;

    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let pad = null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) { pad = pads[i]; break; }
    }
    if (!pad) {
      prevButtons = [];
      return;
    }

    const pressed = idx => Boolean(pad.buttons[idx] && pad.buttons[idx].pressed);
    const justPressed = idx => pressed(idx) && !prevButtons[idx];
    syncOverlayFocus();

    if (justPressed(BTN.A)) handleButtonDown('A');
    if (justPressed(BTN.B)) handleButtonDown('B');
    if (justPressed(BTN.X)) handleButtonDown('X');
    if (justPressed(BTN.Y)) handleButtonDown('Y');
    if (justPressed(BTN.LB)) handleButtonDown('LB');
    if (justPressed(BTN.RB)) handleButtonDown('RB');
    if (justPressed(BTN.LT)) handleButtonDown('LT');
    if (justPressed(BTN.RT)) handleButtonDown('RT');
    if (justPressed(BTN.SELECT)) handleButtonDown('SELECT');
    if (justPressed(BTN.START)) handleButtonDown('START');
    if (justPressed(BTN.R3)) handleButtonDown('R3');

    const axX = pad.axes[0] || 0;
    const axY = pad.axes[1] || 0;
    const dirs = {
      up: pressed(BTN.UP) || axY < -AXIS_NAV_THRESHOLD,
      down: pressed(BTN.DOWN) || axY > AXIS_NAV_THRESHOLD,
      left: pressed(BTN.LEFT) || axX < -AXIS_NAV_THRESHOLD,
      right: pressed(BTN.RIGHT) || axX > AXIS_NAV_THRESHOLD,
    };

    const dirKeys = ['up', 'down', 'left', 'right'];
    for (let i = 0; i < dirKeys.length; i++) {
      const dir = dirKeys[i];
      if (dirs[dir]) {
        if (!dirTimers[dir] || now >= dirTimers[dir]) {
          handleDirection(dir);
          dirTimers[dir] = now + (dirTimers[dir] ? REPEAT_STEP_MS : REPEAT_INITIAL_MS);
        }
      } else {
        dirTimers[dir] = 0;
      }
    }

    const rx = pad.axes[2] || 0;
    const ry = pad.axes[3] || 0;
    if (handlers.isBoardActive()) {
      if (Math.abs(rx) > AXIS_SCROLL_DEADZONE || Math.abs(ry) > AXIS_SCROLL_DEADZONE) {
        const dx = Math.abs(rx) > AXIS_SCROLL_DEADZONE ? rx * (dt / 16) * 5.2 : 0;
        const dy = Math.abs(ry) > AXIS_SCROLL_DEADZONE ? ry * (dt / 16) * 4.2 : 0;
        handlers.onBoardOrbit(-dx, dy);
      }
    } else {
      scrollActiveScope(getActiveScope(), ry);
    }

    const nextPrev = [];
    for (let i = 0; i < pad.buttons.length; i++) nextPrev[i] = pressed(i);
    prevButtons = nextPrev;
  }

  window.addEventListener('pointerdown', clearFocus, { passive: true });

  return { poll, clearFocus, getActiveScope, focusFirst: () => { const s = getActiveScope(); if (s) applyFocus(pickDefaultFocus(s)); } };
}
