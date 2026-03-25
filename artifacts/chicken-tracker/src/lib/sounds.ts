/* ─────────────────────────────────────────────────────────────────────────────
   Sounds — Web Audio API tone engine

   Two play paths:
   1. playDirect()  — called INSIDE a user-gesture handler (button onClick).
      Creates a brand-new AudioContext each time so it is always in "running"
      state. Works even in nested iframes where autoplay is blocked.

   2. playQueued()  — called from async callbacks (onSuccess, effects) where the
      user-gesture window has already closed. Sounds are queued and flushed the
      next time the user clicks / types anywhere on the page.
   ───────────────────────────────────────────────────────────────────────────── */

const MUTE_KEY = "spf-sounds-muted";

// ── Mute preference ──────────────────────────────────────────────────────────

export function isSoundMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === "true"; } catch { return false; }
}
export function setSoundMuted(muted: boolean): void {
  try { localStorage.setItem(MUTE_KEY, String(muted)); } catch { /* noop */ }
}
export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  return next;
}

// ── Shared unlock state (for the queued path) ─────────────────────────────────

let _sharedCtx: AudioContext | null = null;
let _unlocked = false;
const _queue: Array<(ctx: AudioContext) => void> = [];

function getSharedCtx(): AudioContext {
  if (!_sharedCtx || _sharedCtx.state === "closed") {
    _sharedCtx = new AudioContext();
  }
  return _sharedCtx;
}

function drainQueue(): void {
  const fns = _queue.splice(0);
  const ctx = getSharedCtx();
  for (const fn of fns) {
    try { fn(ctx); } catch { /* ignore */ }
  }
}

function doUnlock(): void {
  if (_unlocked) return;
  try {
    const c = getSharedCtx();
    const p = c.state === "suspended" ? c.resume() : Promise.resolve();
    p.then(() => { _unlocked = true; drainQueue(); }).catch(() => {});
  } catch { /* ignore */ }
}

/** Call this from any user-gesture handler to unlock the shared context. */
export function unlockAudio(): void {
  doUnlock();
}

// Auto-unlock on first user interaction (for queued sounds on page load)
if (typeof document !== "undefined") {
  const h = () => doUnlock();
  document.addEventListener("click",       h, { capture: true });
  document.addEventListener("keydown",     h, { capture: true });
  document.addEventListener("pointerdown", h, { capture: true });
}

// ── Low-level tone helpers ───────────────────────────────────────────────────

function tone(
  ctx: AudioContext,
  freq: number,
  startTime: number,
  duration: number,
  peak: number = 0.3,
  type: OscillatorType = "sine",
): void {
  const osc  = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(peak, startTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.05);
}

// ── Path 1: playDirect — fresh AudioContext, MUST be called in click handler ──

function playDirect(fn: (ctx: AudioContext, t: number) => void): void {
  try {
    const ctx = new AudioContext();
    const exec = () => {
      try {
        fn(ctx, ctx.currentTime);
        // Close the temporary context after sounds finish
        setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, 3500);
      } catch { /* ignore */ }
    };
    if (ctx.state === "suspended") {
      ctx.resume().then(exec).catch(() => {});
    } else {
      exec();
    }
  } catch { /* ignore */ }
}

// ── Path 2: playQueued — safe from async callbacks ────────────────────────────

function playQueued(fn: (ctx: AudioContext) => void): void {
  if (_unlocked) {
    try { fn(getSharedCtx()); } catch { /* ignore */ }
  } else {
    _queue.push(fn);
  }
}

// ── Public sound API ──────────────────────────────────────────────────────────

/**
 * Urgent 3-pulse alert.
 * Call this DIRECTLY from a button onClick (uses playDirect).
 */
export function playAlert(): void {
  if (isSoundMuted()) return;
  playDirect((ctx, t) => {
    tone(ctx, 880,  t,        0.15, 0.32, "triangle");
    tone(ctx, 880,  t + 0.22, 0.15, 0.32, "triangle");
    tone(ctx, 1047, t + 0.44, 0.25, 0.32, "triangle");
  });
}

/**
 * 2-note cautionary warning.
 * Call this DIRECTLY from a button onClick (uses playDirect).
 */
export function playWarning(): void {
  if (isSoundMuted()) return;
  playDirect((ctx, t) => {
    tone(ctx, 660, t,        0.22, 0.28);
    tone(ctx, 523, t + 0.30, 0.30, 0.22);
  });
}

/**
 * Ascending 3-note chime — play on record save.
 * Safe to call from async callbacks (uses playQueued).
 */
export function playSuccess(): void {
  if (isSoundMuted()) return;
  playQueued((ctx) => {
    const t = ctx.currentTime;
    tone(ctx, 523, t,        0.18, 0.22);
    tone(ctx, 659, t + 0.13, 0.18, 0.22);
    tone(ctx, 784, t + 0.26, 0.28, 0.22);
  });
}

/**
 * Soft single bell — play on sync complete.
 * Safe to call from async callbacks (uses playQueued).
 */
export function playBell(): void {
  if (isSoundMuted()) return;
  playQueued((ctx) => {
    tone(ctx, 1047, ctx.currentTime, 0.5, 0.18);
  });
}

/**
 * Play alert directly from a dashboard effect (uses playDirect path).
 * Only works if called immediately after a user gesture, otherwise silent.
 * Prefer using the bell buttons on the vaccination banners instead.
 */
export function playAlertAuto(): void {
  if (isSoundMuted()) return;
  // Queue it — will fire on next user interaction
  _queue.push((ctx) => {
    const t = ctx.currentTime;
    tone(ctx, 880,  t,        0.15, 0.32, "triangle");
    tone(ctx, 880,  t + 0.22, 0.15, 0.32, "triangle");
    tone(ctx, 1047, t + 0.44, 0.25, 0.32, "triangle");
  });
  if (_unlocked) drainQueue();
}

export function playWarningAuto(): void {
  if (isSoundMuted()) return;
  _queue.push((ctx) => {
    const t = ctx.currentTime;
    tone(ctx, 660, t,        0.22, 0.28);
    tone(ctx, 523, t + 0.30, 0.30, 0.22);
  });
  if (_unlocked) drainQueue();
}
