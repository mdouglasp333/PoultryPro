/* ─────────────────────────────────────────────────────────────────────────────
   Sounds — Web Audio API tone engine
   All sounds are generated programmatically (no external audio files needed).
   ───────────────────────────────────────────────────────────────────────────── */

const MUTE_KEY = "spf-sounds-muted";
let _ctx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!_ctx || _ctx.state === "closed") {
    _ctx = new AudioContext();
  }
  return _ctx;
}

export function isSoundMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, String(muted));
  } catch { /* ignore */ }
}

export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  return next;
}

/** Call this during a user gesture to unlock the AudioContext. */
export async function unlockAudio(): Promise<void> {
  try {
    const c = getCtx();
    if (c.state === "suspended") await c.resume();
  } catch { /* ignore */ }
}

// ── Low-level tone primitive ────────────────────────────────────────────────

function tone(
  freq: number,
  startTime: number,
  duration: number,
  peak: number = 0.3,
  type: OscillatorType = "sine"
): void {
  try {
    const c = getCtx();
    const osc = c.createOscillator();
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
  } catch { /* ignore */ }
}

// ── Public sound API ────────────────────────────────────────────────────────

/** Ascending chime — play when a record is saved or sync completes */
export async function playSuccess(): Promise<void> {
  if (isSoundMuted()) return;
  await unlockAudio();
  const c = getCtx();
  const t = c.currentTime;
  tone(523, t,        0.18, 0.22);  // C5
  tone(659, t + 0.13, 0.18, 0.22);  // E5
  tone(784, t + 0.26, 0.28, 0.22);  // G5
}

/** Single soft bell — play on sync complete (lighter than success) */
export async function playBell(): Promise<void> {
  if (isSoundMuted()) return;
  await unlockAudio();
  const c = getCtx();
  const t = c.currentTime;
  tone(1047, t, 0.5, 0.18, "sine"); // C6 bell tone
}

/** Two-beat cautionary chime — play when vaccinations are due soon */
export async function playWarning(): Promise<void> {
  if (isSoundMuted()) return;
  await unlockAudio();
  const c = getCtx();
  const t = c.currentTime;
  tone(660, t,        0.22, 0.28, "sine");   // E5
  tone(523, t + 0.30, 0.30, 0.22, "sine");   // C5 (drops — cautionary)
}

/** Three-pulse urgent tone — play when vaccinations are missed / overdue */
export async function playAlert(): Promise<void> {
  if (isSoundMuted()) return;
  await unlockAudio();
  const c = getCtx();
  const t = c.currentTime;
  tone(880,  t,        0.15, 0.32, "triangle"); // A5
  tone(880,  t + 0.22, 0.15, 0.32, "triangle"); // A5 repeat
  tone(1047, t + 0.44, 0.25, 0.32, "triangle"); // C6 (climax)
}
