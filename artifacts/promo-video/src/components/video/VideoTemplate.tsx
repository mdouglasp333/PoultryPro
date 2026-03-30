import { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import Scene0Hook from '@/scenes/Scene0Hook';
import Scene1Problem from '@/scenes/Scene1Problem';
import Scene2Reveal from '@/scenes/Scene2Reveal';
import Scene3Features from '@/scenes/Scene3Features';
import Scene4Benefits from '@/scenes/Scene4Benefits';
import Scene5CTA from '@/scenes/Scene5CTA';

const SCENE_DURATIONS = [
  8000,  // 0-8s:  Hook
  7000,  // 8-15s: Problem
  7000,  // 15-22s: Reveal
  23000, // 22-45s: Features
  7000,  // 45-52s: Benefits
  8000,  // 52-60s: CTA
];

export default function VideoTemplate() {
  const [currentScene, setCurrentScene] = useState(0);

  useEffect(() => {
    const id = setTimeout(() => {
      setCurrentScene(prev => (prev + 1) % SCENE_DURATIONS.length);
    }, SCENE_DURATIONS[currentScene]);
    return () => clearTimeout(id);
  }, [currentScene]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-black flex items-center justify-center font-sans text-white">
      <div className="relative w-full h-full max-w-[56.25vh] aspect-[9/16] bg-black overflow-hidden shadow-2xl">
        <AnimatePresence mode="wait">
          {currentScene === 0 && <Scene0Hook key="scene0" />}
          {currentScene === 1 && <Scene1Problem key="scene1" />}
          {currentScene === 2 && <Scene2Reveal key="scene2" />}
          {currentScene === 3 && <Scene3Features key="scene3" />}
          {currentScene === 4 && <Scene4Benefits key="scene4" />}
          {currentScene === 5 && <Scene5CTA key="scene5" />}
        </AnimatePresence>
      </div>
    </div>
  );
}
