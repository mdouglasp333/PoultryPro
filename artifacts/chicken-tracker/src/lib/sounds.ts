/* ─────────────────────────────────────────────────────────────────────────────
   Sounds — Web Audio API tone engine

   Browsers block audio until the user has interacted with the page (click,
   key, pointer). This module handles that automatically:
   • Any user gesture unlocks the AudioContext.
   • Sounds requested before unlock are queued and play the moment it unlocks.
   • Sounds requested after unlock play immediately.
   ───────────────────────────────────────────────────────────────────────────── */

const MUTE_KEY = "spf-sounds-muted";
let _ctx: AudioContext | null = null;
let _unlocked = false;
const _queue: Array<() => void> = [];

function getCtx(): AudioContext {
  if (!_ctx || _ctx.state === "closed") {
    _ctx = new AudioContext();
  }
  return _ctx;
}

function drainQueue(): void {
  const fns = _queue.splice(0);
  for (const fn of fns) {
    try { fn(); } catch { /* ignore */ }
  }
}

function doUnlock(): void {
  if (_unlocked) return;
  try {
    const c = getCtx();
    const p = c.state === "suspended" ? c.resume() : Promise.resolve();
    p.then(() => {
      _unlocked = true;
      drainQueue();
    }).catch(() => {});
  } catch { /* ignore */ }
}

// Unlock AudioContext on the FIRST user gesture (captures phase so it fires
// before React event handlers and catches all interactions).
if (typeof document !== "undefined") {
  const handler = () => doUnlock();
  document.addEventListener("click",       handler, { capture: true });
  document.addEventListener("keydown",     handler, { capture: true });
  document.addEventListener("pointerdown", handler, { capture: true });
}

function playWhenReady(fn: () => void): void {
  if (_unlocked) {
    try { fn(); } catch { /* ignore */ }
  } else {
    _queue.push(fn);
  }
}

// ── Mute preference ──────────────────────────────────────────────────────────

export function isSoundMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === "true"; } catch { return false; }
}

export function setSoundMuted(muted: boolean): void {
  try { localStorage.setItem(MUTE_KEY, String(muted)); } catch { /* ignore */ }
}

export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  return next;
}

/** Call during any user gesture to unlock the AudioContext immediately. */
export function unlockAudio(): void {
  doUnlock();
}

// ── Low-level tone primitive ──────────────────────────────────────────────────

function tone(
  freq: number,
  startTime: number,
  duration: number,
  peak: number = 0.3,
  type: OscillatorType = "sine"
): void {
  const c = getCtx();
  const osc  = c.createOscillator();
  const gain = c.createGain();
  osc.connect(gain);
  gain.connect(c.destination);

  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);

  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(peak, startTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.05);
}

// ── Public sound API ──────────────────────────────────────────────────────────

/** Ascending chime — play when a record is saved or sync completes */
export function playSuccess(): void {
  if (isSoundMuted()) return;
  playWhenReady(() => {
    const c = getCtx();
    const t = c.currentTime;
    tone(523, t,        0.18, 0.22);  // C5
    tone(659, t + 0.13, 0.18, 0.22);  // E5
    tone(784, t + 0.26, 0.28, 0.22);  // G5
  });
}

/** Single soft bell — play on sync complete */
export function playBell(): void {
  if (isSoundMuted()) return;
  playWhenReady(() => {
    const c = getCtx();
    tone(1047, c.currentTime, 0.5, 0.18, "sine");
  });
}

/** Two-beat cautionary chime — vaccinations due soon */
export function playWarning(): void {
  if (isSoundMuted()) return;
  playWhenReady(() => {
    const c = getCtx();
    const t = c.currentTime;
    tone(660, t,        0.22, 0.28, "sine");
    tone(523, t + 0.30, 0.30, 0.22, "sine");
  });
}

/** Three-pulse urgent tone — vaccinations missed / overdue */
export function playAlert(): void {
  if (isSoundMuted()) return;
  playWhenReady(() => {
    const c = getCtx();
    const t = c.currentTime;
    tone(880,  t,        0.15, 0.32, "triangle");
    tone(880,  t + 0.22, 0.15, 0.32, "triangle");
    tone(1047, t + 0.44, 0.25, 0.32, "triangle");
  });
}
