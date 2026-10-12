import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

/**
 * Background sound of chicks peeping in the brooder, with a rooster crowing now and then, looping
 * while the app is open.
 *
 *  - Phones and browsers block sound until the person touches the screen, so it
 *    starts on the first tap or key press.
 *  - It pauses when the app goes to the background and resumes on return.
 *  - The speaker button turns it on/off; the choice is remembered on this phone.
 *
 * Web Audio (not an <audio> tag) is used so the loop is seamless, with no gap.
 */
const STORAGE_KEY = "spf-farm-sound";
const SRC = `${import.meta.env.BASE_URL}sounds/chicks-rooster-loop.mp3`;
const VOLUME = 0.3;

type Ctx = {
  ctx: AudioContext;
  gain: GainNode;
  source: AudioBufferSourceNode | null;
};

function readPref(): boolean {
  try { return localStorage.getItem(STORAGE_KEY) !== "off"; } catch { return true; }
}

export function FarmAmbience() {
  const [on, setOn] = useState<boolean>(readPref);
  const audio = useRef<Ctx | null>(null);
  const buffer = useRef<Promise<AudioBuffer> | null>(null);
  const unlocked = useRef(false);
  const onRef = useRef(on);
  onRef.current = on;

  const fadeTo = (target: number, seconds: number) => {
    const a = audio.current;
    if (!a) return;
    const now = a.ctx.currentTime;
    a.gain.gain.cancelScheduledValues(now);
    a.gain.gain.setValueAtTime(a.gain.gain.value, now);
    a.gain.gain.linearRampToValueAtTime(target, now + seconds);
  };

  const start = useCallback(async () => {
    if (!onRef.current || document.visibilityState === "hidden") return;
    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      if (!audio.current) {
        const ctx = new AC();
        const gain = ctx.createGain();
        gain.gain.value = 0;
        gain.connect(ctx.destination);
        audio.current = { ctx, gain, source: null };
      }
      const a = audio.current;
      if (a.ctx.state === "suspended") await a.ctx.resume();
      if (!a.source) {
        buffer.current ??= fetch(SRC)
          .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
          .then(data => a.ctx.decodeAudioData(data));
        const buf = await buffer.current;
        if (a.source || !onRef.current) return;
        const source = a.ctx.createBufferSource();
        source.buffer = buf;
        source.loop = true;
        source.connect(a.gain);
        source.start();
        a.source = source;
      }
      fadeTo(VOLUME, 2.5);
    } catch {
      buffer.current = null; // try again on the next tap
    }
  }, []);

  const pause = useCallback(() => {
    const a = audio.current;
    if (!a) return;
    fadeTo(0, 0.4);
    window.setTimeout(() => {
      if (audio.current && (!onRef.current || document.visibilityState === "hidden")) {
        void audio.current.ctx.suspend().catch(() => {});
      }
    }, 450);
  }, []);

  // Start on the first interaction (browsers require a tap before sound).
  useEffect(() => {
    const unlock = () => {
      unlocked.current = true;
      void start();
    };
    const events = ["pointerdown", "touchend", "keydown"] as const;
    events.forEach(e => window.addEventListener(e, unlock, { passive: true }));
    return () => events.forEach(e => window.removeEventListener(e, unlock));
  }, [start]);

  // Pause in the background, resume when the app is back on screen.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "hidden") pause();
      else if (onRef.current && unlocked.current) void start();
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", pause);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", pause);
    };
  }, [start, pause]);

  // Close the audio context if the component ever unmounts.
  useEffect(() => () => { void audio.current?.ctx.close().catch(() => {}); audio.current = null; }, []);

  const toggle = () => {
    const next = !on;
    setOn(next);
    onRef.current = next;
    try { localStorage.setItem(STORAGE_KEY, next ? "on" : "off"); } catch { /* ignore */ }
    if (next) { unlocked.current = true; void start(); } else pause();
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={on ? "Turn chick sounds off" : "Turn chick sounds on"}
      title={on ? "Chick sounds: on" : "Chick sounds: off"}
      className="fixed left-3 bottom-3 z-40 w-10 h-10 rounded-full flex items-center justify-center shadow-md border border-border bg-background/90 backdrop-blur text-primary hover:bg-background transition-colors print:hidden"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      {on ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5 text-muted-foreground" />}
    </button>
  );
}
