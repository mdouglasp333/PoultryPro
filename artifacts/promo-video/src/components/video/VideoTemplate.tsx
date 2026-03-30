import { useEffect, useRef, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Scene0Hook from '@/scenes/Scene0Hook';
import Scene1Problem from '@/scenes/Scene1Problem';
import Scene2Reveal from '@/scenes/Scene2Reveal';
import Scene3Features from '@/scenes/Scene3Features';
import Scene4Benefits from '@/scenes/Scene4Benefits';
import Scene5CTA from '@/scenes/Scene5CTA';

const TOTAL_SCENES = 6;

// Minimum time (ms) each scene must show before the audio-driven transition fires.
// Prevents scenes from flashing too quickly if audio is very short.
const MIN_SCENE_MS = [4000, 5000, 5000, 18000, 4000, 5000];

const NARRATION_SRCS = [
  'scene0.mp3',
  'scene1.mp3',
  'scene2.mp3',
  'scene3.mp3',
  'scene4.mp3',
  'scene5.mp3',
];

const AMBIENT_SRC = 'chicken-ambient.mp3';
const AMBIENT_VOLUME = 0.12; // 12% volume — subtle background

export default function VideoTemplate() {
  const [currentScene, setCurrentScene] = useState(0);
  const [muted, setMuted] = useState(true);

  const narrationRef = useRef<HTMLAudioElement[]>([]);
  const ambientRef   = useRef<HTMLAudioElement | null>(null);
  const sceneStartMs = useRef<number>(Date.now());
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialized  = useRef(false);

  // ── Init audio once ────────────────────────────────────────────────────────
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const base = import.meta.env.BASE_URL;

    // Narration tracks
    narrationRef.current = NARRATION_SRCS.map(src => {
      const a = new Audio(`${base}audio/${src}`);
      a.preload = 'auto';
      return a;
    });

    // Ambient track — loop at low volume
    const ambient = new Audio(`${base}audio/${AMBIENT_SRC}`);
    ambient.loop   = true;
    ambient.volume = AMBIENT_VOLUME;
    ambient.muted  = true;
    ambient.preload = 'auto';
    ambientRef.current = ambient;

    return () => {
      narrationRef.current.forEach(a => { a.pause(); a.src = ''; });
      if (ambientRef.current) { ambientRef.current.pause(); ambientRef.current.src = ''; }
    };
  }, []);

  // ── Advance to next scene (called when narration ends or min-time elapses) ─
  const advanceScene = useCallback((fromScene: number) => {
    setCurrentScene(prev => {
      if (prev !== fromScene) return prev; // already advanced
      return (prev + 1) % TOTAL_SCENES;
    });
  }, []);

  // ── On scene change: play correct narration + schedule fallback timer ──────
  useEffect(() => {
    const narrations = narrationRef.current;
    if (!narrations.length) return;

    // Stop all narration except current
    narrations.forEach((a, i) => {
      if (i !== currentScene) { a.pause(); a.currentTime = 0; }
    });

    const track = narrations[currentScene];
    if (!track) return;

    sceneStartMs.current = Date.now();

    // When narration ends → advance (respecting minimum scene time)
    const onEnded = () => {
      const elapsed = Date.now() - sceneStartMs.current;
      const remaining = MIN_SCENE_MS[currentScene] - elapsed;
      if (remaining > 0) {
        pendingTimer.current = setTimeout(() => advanceScene(currentScene), remaining);
      } else {
        advanceScene(currentScene);
      }
    };

    track.currentTime = 0;
    track.muted = muted;
    track.addEventListener('ended', onEnded, { once: true });
    track.play().catch(() => {/* autoplay blocked — needs user tap */});

    // Fallback: if audio never loads/plays, use 2× expected min duration
    const fallbackMs = MIN_SCENE_MS[currentScene] * 2;
    pendingTimer.current = setTimeout(() => advanceScene(currentScene), fallbackMs);

    return () => {
      track.removeEventListener('ended', onEnded);
      if (pendingTimer.current) clearTimeout(pendingTimer.current);
    };
  }, [currentScene]);

  // ── Apply mute state to all audio ─────────────────────────────────────────
  useEffect(() => {
    narrationRef.current.forEach(a => { a.muted = muted; });
    if (ambientRef.current) {
      ambientRef.current.muted = muted;
      if (!muted) {
        ambientRef.current.play().catch(() => {});
      }
    }
  }, [muted]);

  const handleTap = useCallback(() => {
    setMuted(false);
  }, []);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-black flex items-center justify-center font-sans text-white"
      onClick={handleTap}
    >
      <div className="relative w-full h-full max-w-[56.25vh] aspect-[9/16] bg-black overflow-hidden shadow-2xl">
        <AnimatePresence mode="wait">
          {currentScene === 0 && <Scene0Hook key="scene0" />}
          {currentScene === 1 && <Scene1Problem key="scene1" />}
          {currentScene === 2 && <Scene2Reveal key="scene2" />}
          {currentScene === 3 && <Scene3Features key="scene3" />}
          {currentScene === 4 && <Scene4Benefits key="scene4" />}
          {currentScene === 5 && <Scene5CTA key="scene5" />}
        </AnimatePresence>

        {/* Tap-to-unmute prompt */}
        <AnimatePresence>
          {muted && (
            <motion.div
              key="unmute"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ delay: 1.5, duration: 0.4 }}
              className="absolute bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none"
            >
              <div className="flex items-center gap-2 bg-black/70 backdrop-blur-md text-white text-xs font-semibold px-4 py-2.5 rounded-full border border-white/20 shadow-lg whitespace-nowrap">
                <span>🔇</span>
                <span>Tap anywhere for narrator + sound</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mute toggle button */}
        <button
          className="absolute top-4 right-4 z-50 w-9 h-9 bg-black/50 backdrop-blur-sm rounded-full flex items-center justify-center border border-white/20 hover:bg-black/70 transition-colors"
          onClick={e => { e.stopPropagation(); setMuted(m => !m); }}
          title={muted ? 'Unmute' : 'Mute'}
        >
          <span className="text-base leading-none">{muted ? '🔇' : '🔊'}</span>
        </button>
      </div>
    </div>
  );
}
