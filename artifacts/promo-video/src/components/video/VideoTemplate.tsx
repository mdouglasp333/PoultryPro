import { useEffect, useRef, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Scene0Hook from '@/scenes/Scene0Hook';
import Scene1Problem from '@/scenes/Scene1Problem';
import Scene2Reveal from '@/scenes/Scene2Reveal';
import Scene3Features from '@/scenes/Scene3Features';
import Scene4Benefits from '@/scenes/Scene4Benefits';
import Scene5CTA from '@/scenes/Scene5CTA';

const SCENE_DURATIONS = [
  8000,  // 0:  Hook
  7000,  // 1:  Problem
  7000,  // 2:  Reveal
  23000, // 3:  Features
  7000,  // 4:  Benefits
  8000,  // 5:  CTA
];

const AUDIO_SRCS = [
  'scene0.mp3',
  'scene1.mp3',
  'scene2.mp3',
  'scene3.mp3',
  'scene4.mp3',
  'scene5.mp3',
];

export default function VideoTemplate() {
  const [currentScene, setCurrentScene] = useState(0);
  const [muted, setMuted] = useState(true);          // start muted — will unmute on first tap
  const [audioReady, setAudioReady] = useState(false);
  const audiosRef = useRef<HTMLAudioElement[]>([]);

  // Create Audio elements once on mount
  useEffect(() => {
    const base = import.meta.env.BASE_URL;
    audiosRef.current = AUDIO_SRCS.map(src => {
      const a = new Audio(`${base}audio/${src}`);
      a.preload = 'auto';
      return a;
    });
    setAudioReady(true);
    return () => {
      audiosRef.current.forEach(a => { a.pause(); a.src = ''; });
    };
  }, []);

  // Play/stop audio on scene change
  useEffect(() => {
    if (!audioReady) return;
    const audios = audiosRef.current;
    // Stop all other audio
    audios.forEach((a, i) => { if (i !== currentScene) { a.pause(); a.currentTime = 0; } });
    // Play current scene audio
    const current = audios[currentScene];
    if (current) {
      current.currentTime = 0;
      current.muted = muted;
      current.play().catch(() => {/* autoplay blocked — user needs to tap */});
    }
  }, [currentScene, audioReady]);

  // When user unmutes, apply to currently playing audio immediately
  useEffect(() => {
    if (!audioReady) return;
    const current = audiosRef.current[currentScene];
    if (current) current.muted = muted;
  }, [muted, currentScene, audioReady]);

  // Scene timer
  useEffect(() => {
    const id = setTimeout(() => {
      setCurrentScene(prev => (prev + 1) % SCENE_DURATIONS.length);
    }, SCENE_DURATIONS[currentScene]);
    return () => clearTimeout(id);
  }, [currentScene]);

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

        {/* Tap to unmute overlay — shows until user taps */}
        <AnimatePresence>
          {muted && (
            <motion.div
              key="unmute"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ delay: 1.2, duration: 0.4 }}
              className="absolute bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none"
            >
              <div className="flex items-center gap-2 bg-black/70 backdrop-blur-md text-white text-sm font-semibold px-4 py-2 rounded-full border border-white/20 shadow-lg">
                <span className="text-lg">🔇</span>
                <span>Tap anywhere for sound</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mute/unmute button (always visible) */}
        <button
          className="absolute top-4 right-4 z-50 w-9 h-9 bg-black/50 backdrop-blur-sm rounded-full flex items-center justify-center border border-white/20 hover:bg-black/70 transition-colors"
          onClick={e => { e.stopPropagation(); setMuted(m => !m); }}
          title={muted ? 'Unmute' : 'Mute'}
        >
          <span className="text-base">{muted ? '🔇' : '🔊'}</span>
        </button>
      </div>
    </div>
  );
}
