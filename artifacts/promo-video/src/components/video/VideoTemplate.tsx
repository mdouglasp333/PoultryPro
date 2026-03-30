import { useEffect, useRef, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Scene0Hook from '@/scenes/Scene0Hook';
import Scene1Problem from '@/scenes/Scene1Problem';
import Scene2Reveal from '@/scenes/Scene2Reveal';
import Scene3Features from '@/scenes/Scene3Features';
import Scene4Benefits from '@/scenes/Scene4Benefits';
import Scene5CTA from '@/scenes/Scene5CTA';

const TOTAL_SCENES = 6;
const MIN_SCENE_MS = [4000, 5000, 5000, 18000, 4000, 5000];

const NARRATION_SRCS = [
  'scene0.mp3', 'scene1.mp3', 'scene2.mp3',
  'scene3.mp3', 'scene4.mp3', 'scene5.mp3',
];
const AMBIENT_SRC    = 'chicken-ambient.mp3';
const AMBIENT_VOLUME = 0.22;
const VIDEO_DURATION_MS = 64000; // full loop + small buffer

type RecordState = 'idle' | 'waiting' | 'recording' | 'done';

export default function VideoTemplate() {
  const [currentScene, setCurrentScene]       = useState(0);
  const [muted, setMuted]                     = useState(true);
  const [recordState, setRecordState]         = useState<RecordState>('idle');
  const [recordProgress, setRecordProgress]   = useState(0); // 0–1

  const narrationRef  = useRef<HTMLAudioElement[]>([]);
  const ambientRef    = useRef<HTMLAudioElement | null>(null);
  const sceneStartMs  = useRef<number>(Date.now());
  const pendingTimer  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialized   = useRef(false);
  const mediaStream   = useRef<MediaStream | null>(null);
  const recorder      = useRef<MediaRecorder | null>(null);

  // ── Init audio ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const base = import.meta.env.BASE_URL;

    narrationRef.current = NARRATION_SRCS.map(src => {
      const a = new Audio(`${base}audio/${src}`);
      a.preload = 'auto';
      return a;
    });

    const ambient = new Audio(`${base}audio/${AMBIENT_SRC}`);
    ambient.loop    = true;
    ambient.volume  = AMBIENT_VOLUME;
    ambient.muted   = true;
    ambient.preload = 'auto';
    ambientRef.current = ambient;

    return () => {
      narrationRef.current.forEach(a => { a.pause(); a.src = ''; });
      if (ambientRef.current) { ambientRef.current.pause(); ambientRef.current.src = ''; }
    };
  }, []);

  // ── Scene advancement (audio-driven) ──────────────────────────────────────
  const advanceScene = useCallback((fromScene: number) => {
    setCurrentScene(prev => prev !== fromScene ? prev : (prev + 1) % TOTAL_SCENES);
  }, []);

  useEffect(() => {
    const narrations = narrationRef.current;
    if (!narrations.length) return;

    narrations.forEach((a, i) => { if (i !== currentScene) { a.pause(); a.currentTime = 0; } });
    const track = narrations[currentScene];
    if (!track) return;

    sceneStartMs.current = Date.now();

    const onEnded = () => {
      const elapsed    = Date.now() - sceneStartMs.current;
      const remaining  = MIN_SCENE_MS[currentScene] - elapsed;
      pendingTimer.current = setTimeout(
        () => advanceScene(currentScene),
        Math.max(remaining, 0)
      );
    };

    track.currentTime = 0;
    track.muted = muted;
    track.addEventListener('ended', onEnded, { once: true });
    track.play().catch(() => {});

    const fallback = setTimeout(() => advanceScene(currentScene), MIN_SCENE_MS[currentScene] * 2.5);

    return () => {
      track.removeEventListener('ended', onEnded);
      clearTimeout(fallback);
      if (pendingTimer.current) clearTimeout(pendingTimer.current);
    };
  }, [currentScene]);

  // ── Mute sync (state propagation only — no play() calls here) ────────────
  useEffect(() => {
    narrationRef.current.forEach(a => { a.muted = muted; });
    if (ambientRef.current) ambientRef.current.muted = muted;
  }, [muted]);

  // ── Tap to unmute — play() must be called inside the gesture handler ──────
  const handleTap = useCallback(() => {
    if (!muted) return;
    setMuted(false);

    // Unmute + start ambient directly inside the user-gesture callback
    const ambient = ambientRef.current;
    if (ambient) {
      ambient.muted   = false;
      ambient.volume  = AMBIENT_VOLUME;
      ambient.currentTime = 0;
      ambient.play().catch(() => {});
    }

    // Restart current narration track (may have been blocked by autoplay)
    const track = narrationRef.current[currentScene];
    if (track) {
      track.muted = false;
      if (track.paused) {
        track.currentTime = 0;
        track.play().catch(() => {});
      }
    }
  }, [muted, currentScene]);

  // ── Reset video to start ───────────────────────────────────────────────────
  const resetToStart = useCallback(() => {
    narrationRef.current.forEach(a => { a.pause(); a.currentTime = 0; });
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
    setCurrentScene(0);
    setMuted(false);
    // Play ambient directly inside this user-gesture callback
    const ambient = ambientRef.current;
    if (ambient) {
      ambient.currentTime = 0;
      ambient.muted  = false;
      ambient.volume = AMBIENT_VOLUME;
      ambient.play().catch(() => {});
    }
  }, []);

  // ── Download via screen capture ────────────────────────────────────────────
  const handleDownload = useCallback(async () => {
    setRecordState('waiting');
    try {
      const stream = await (navigator.mediaDevices as any).getDisplayMedia({
        video: { width: 1920, height: 1080, frameRate: 30 },
        audio: true,
        preferCurrentTab: true,
        selfBrowserSurface: 'include',
      });
      mediaStream.current = stream;

      // Prefer MP4, fall back to WebM
      const mimeType = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm']
        .find(t => MediaRecorder.isTypeSupported(t)) ?? 'video/webm';

      const rec = new MediaRecorder(stream, { mimeType });
      recorder.current = rec;
      const chunks: Blob[] = [];

      rec.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunks, { type: mimeType });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        const ext  = mimeType.includes('mp4') ? 'mp4' : 'webm';
        a.href     = url;
        a.download = `PoultryPro-Promo.${ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        setRecordState('done');
        setTimeout(() => setRecordState('idle'), 4000);
        setRecordProgress(0);
      };

      // Reset + start video then record
      resetToStart();
      rec.start(200);
      setRecordState('recording');
      setRecordProgress(0);

      const startTime = Date.now();
      const progressId = setInterval(() => {
        const p = Math.min((Date.now() - startTime) / VIDEO_DURATION_MS, 1);
        setRecordProgress(p);
      }, 300);

      setTimeout(() => {
        clearInterval(progressId);
        if (rec.state !== 'inactive') rec.stop();
        setRecordProgress(1);
      }, VIDEO_DURATION_MS);

    } catch (err: any) {
      if (err.name !== 'NotAllowedError') console.error('Recording error:', err);
      setRecordState('idle');
    }
  }, [resetToStart]);

  const stopRecording = useCallback(() => {
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
    mediaStream.current?.getTracks().forEach(t => t.stop());
    setRecordState('idle');
    setRecordProgress(0);
  }, []);

  const isRecording = recordState === 'recording';
  const pct = Math.round(recordProgress * 100);

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-black flex flex-col items-center justify-center font-sans text-white"
      onClick={isRecording ? undefined : handleTap}
    >
      {/* ── Video player ── */}
      <div className="relative w-full h-full max-w-[56.25vh] aspect-[9/16] bg-black overflow-hidden shadow-2xl">
        <AnimatePresence mode="wait">
          {currentScene === 0 && <Scene0Hook key="scene0" />}
          {currentScene === 1 && <Scene1Problem key="scene1" />}
          {currentScene === 2 && <Scene2Reveal key="scene2" />}
          {currentScene === 3 && <Scene3Features key="scene3" />}
          {currentScene === 4 && <Scene4Benefits key="scene4" />}
          {currentScene === 5 && <Scene5CTA key="scene5" />}
        </AnimatePresence>

        {/* Tap-to-unmute */}
        <AnimatePresence>
          {muted && !isRecording && (
            <motion.div
              key="unmute"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ delay: 1.5, duration: 0.4 }}
              className="absolute bottom-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none"
            >
              <div className="flex items-center gap-2 bg-black/70 backdrop-blur-md text-white text-xs font-semibold px-4 py-2.5 rounded-full border border-white/20 shadow-lg whitespace-nowrap">
                <span>🔇</span>
                <span>Tap anywhere for narrator + sound</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mute toggle */}
        <button
          className="absolute top-4 right-4 z-50 w-9 h-9 bg-black/50 backdrop-blur-sm rounded-full flex items-center justify-center border border-white/20 hover:bg-black/70 transition-colors"
          onClick={e => {
            e.stopPropagation();
            const goingUnmuted = muted;
            setMuted(m => !m);
            if (goingUnmuted) {
              const ambient = ambientRef.current;
              if (ambient) { ambient.muted = false; ambient.volume = AMBIENT_VOLUME; ambient.play().catch(() => {}); }
              const track = narrationRef.current[currentScene];
              if (track) { track.muted = false; if (track.paused) { track.currentTime = 0; track.play().catch(() => {}); } }
            } else {
              ambientRef.current?.pause();
            }
          }}
        >
          <span className="text-base leading-none">{muted ? '🔇' : '🔊'}</span>
        </button>

        {/* ── Recording progress overlay ── */}
        <AnimatePresence>
          {isRecording && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-40 pointer-events-none flex flex-col items-center justify-end pb-6 px-4"
            >
              {/* Red REC dot */}
              <div className="absolute top-4 left-4 flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                <span className="text-white text-[10px] font-bold uppercase tracking-widest">Recording</span>
              </div>
              {/* Progress bar */}
              <div className="w-full bg-white/20 rounded-full h-1 mb-2">
                <motion.div
                  className="bg-red-500 h-1 rounded-full"
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.3, ease: 'linear' }}
                />
              </div>
              <p className="text-white/80 text-[10px] font-mono">{pct}% — auto-saves when done</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ── Bottom toolbar ── */}
      <div className="absolute bottom-0 left-0 right-0 flex items-center justify-center gap-3 px-4 pb-4 pt-3 bg-gradient-to-t from-black/80 to-transparent z-50">
        {recordState === 'idle' && (
          <>
            <button
              onClick={e => { e.stopPropagation(); resetToStart(); }}
              className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-4 py-2 rounded-full border border-white/20 transition-colors"
            >
              ↺ Restart
            </button>
            <button
              onClick={e => { e.stopPropagation(); handleDownload(); }}
              className="flex items-center gap-1.5 bg-[#2d6a4f] hover:bg-[#52b788] text-white text-xs font-bold px-5 py-2 rounded-full shadow-lg transition-colors"
            >
              ⬇ Download Video
            </button>
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              className="flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-4 py-2 rounded-full border border-white/20 transition-colors"
            >
              ↗ Full Screen
            </a>
          </>
        )}

        {recordState === 'waiting' && (
          <div className="text-white text-xs text-center px-4">
            <p className="font-bold mb-0.5">Select this tab in the sharing dialog</p>
            <p className="text-white/60">Then click Share to start recording</p>
          </div>
        )}

        {recordState === 'recording' && (
          <button
            onClick={e => { e.stopPropagation(); stopRecording(); }}
            className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-5 py-2 rounded-full shadow-lg transition-colors"
          >
            <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
            Stop Recording ({pct}%)
          </button>
        )}

        {recordState === 'done' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex items-center gap-2 bg-[#2d6a4f] text-white text-xs font-bold px-5 py-2 rounded-full"
          >
            ✓ Saved! Check your Downloads folder
          </motion.div>
        )}
      </div>
    </div>
  );
}
