import { useEffect, useRef, useState, useCallback } from 'react';
import { AnimatePresence } from 'framer-motion';
import Scene0 from '@/scenes/Scene0';
import Scene1 from '@/scenes/Scene1';
import Scene2 from '@/scenes/Scene2';
import Scene3 from '@/scenes/Scene3';
import Scene4 from '@/scenes/Scene4';
import Scene5 from '@/scenes/Scene5';
import Scene6 from '@/scenes/Scene6';
import Scene7 from '@/scenes/Scene7';
import Scene8 from '@/scenes/Scene8';
import Scene9 from '@/scenes/Scene9';

const TOTAL_SCENES = 10;
const MIN_SCENE_MS = [5000, 6000, 7000, 8000, 10000, 7000, 7000, 8000, 5000, 6000];
const IS_HEADLESS  = new URLSearchParams(window.location.search).has('headless');

export default function VideoTemplate() {
  const [currentScene, setCurrentScene] = useState(0);
  const [muted, setMuted]               = useState(true);

  const sceneStartMs = useRef<number>(Date.now());
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const advanceScene = useCallback((fromScene: number) => {
    setCurrentScene(prev => prev !== fromScene ? prev : (prev + 1) % TOTAL_SCENES);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => advanceScene(currentScene), MIN_SCENE_MS[currentScene]);
    return () => clearTimeout(t);
  }, [currentScene]);

  const resetToStart = useCallback(() => {
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
    setCurrentScene(0);
    setMuted(false);
  }, []);

  const base = import.meta.env.BASE_URL;

  return (
    <div
      className="relative w-full h-screen overflow-hidden bg-black flex flex-col items-center justify-center font-sans text-white"
      onClick={() => setMuted(false)}
    >
      {/* ── Landscape 16:9 video canvas ── */}
      <div className="relative w-full h-full bg-black overflow-hidden">
        <AnimatePresence mode="sync">
          {currentScene === 0 && <Scene0 key="s0" currentScene={currentScene} />}
          {currentScene === 1 && <Scene1 key="s1" currentScene={currentScene} />}
          {currentScene === 2 && <Scene2 key="s2" currentScene={currentScene} />}
          {currentScene === 3 && <Scene3 key="s3" currentScene={currentScene} />}
          {currentScene === 4 && <Scene4 key="s4" currentScene={currentScene} />}
          {currentScene === 5 && <Scene5 key="s5" currentScene={currentScene} />}
          {currentScene === 6 && <Scene6 key="s6" currentScene={currentScene} />}
          {currentScene === 7 && <Scene7 key="s7" currentScene={currentScene} />}
          {currentScene === 8 && <Scene8 key="s8" currentScene={currentScene} />}
          {currentScene === 9 && <Scene9 key="s9" currentScene={currentScene} />}
        </AnimatePresence>

        {/* Step counter */}
        {currentScene > 0 && currentScene < 9 && (
          <div className="absolute bottom-6 right-6 z-50 bg-black/40 backdrop-blur-sm text-white/70 text-xs font-semibold px-3 py-1.5 rounded-full border border-white/20">
            Step {currentScene} of 8
          </div>
        )}
      </div>

      {/* ── Bottom toolbar ── */}
      {!IS_HEADLESS && (
        <div className="absolute bottom-0 left-0 right-0 flex items-center justify-center gap-3 px-4 pb-4 pt-3 bg-gradient-to-t from-black/80 to-transparent z-50">
          <button
            onClick={e => { e.stopPropagation(); resetToStart(); }}
            className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-4 py-2 rounded-full border border-white/20 transition-colors"
          >
            ↺ Restart
          </button>
          <a
            href={`${base}PoultryPro-Tutorial.mp4`}
            download="PoultryPro-Tutorial.mp4"
            onClick={e => e.stopPropagation()}
            className="flex items-center gap-1.5 bg-[#1a5c38] hover:bg-[#2d9e7a] text-white text-xs font-bold px-5 py-2 rounded-full shadow-lg transition-colors"
          >
            ⬇ Download MP4
          </a>
          <a
            href={window.location.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={e => e.stopPropagation()}
            className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-4 py-2 rounded-full border border-white/20 transition-colors"
          >
            ↗ Full Screen
          </a>
        </div>
      )}
    </div>
  );
}
