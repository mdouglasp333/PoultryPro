import { motion } from 'framer-motion';

const particles = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  x: Math.random() * 100,
  delay: Math.random() * 3,
  duration: 3 + Math.random() * 4,
  size: 2 + Math.random() * 4,
}));

export default function Scene9({ currentScene }: { currentScene: number }) {
  return (
    <motion.div
      className="absolute inset-0 w-full h-full overflow-hidden flex items-center justify-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
      transition={{ duration: 0.6 }}
    >
      {/* Background */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#0d1a10] via-[#1a5c38] to-[#0a1208]" />

      {/* Radial glow behind logo */}
      <motion.div
        className="absolute w-96 h-96 rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(212,160,23,0.25) 0%, transparent 70%)' }}
        animate={{ scale: [1, 1.15, 1] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Floating gold particles */}
      {particles.map(p => (
        <motion.div
          key={p.id}
          className="absolute rounded-full bg-[#d4a017]"
          style={{ width: p.size, height: p.size, left: `${p.x}%`, bottom: '-5%' }}
          animate={{ y: [0, -window.innerHeight * 1.2], opacity: [0, 0.8, 0] }}
          transition={{ delay: p.delay, duration: p.duration, repeat: Infinity, ease: 'linear' }}
        />
      ))}

      {/* Center content */}
      <div className="relative z-10 flex flex-col items-center text-center px-10">
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="text-7xl font-bold text-[#f5f0e8] mb-3 drop-shadow-xl"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          PoultryPro
        </motion.div>

        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.8, delay: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="h-0.5 bg-[#d4a017] mb-5"
          style={{ width: 220 }}
        />

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="text-2xl font-semibold text-[#f5f0e8]/90 mb-2"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Manage smarter. Grow faster.
        </motion.p>

        <motion.p
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 1.2 }}
          className="text-base text-[#f5f0e8]/60 mb-8"
        >
          Start managing your farm today
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 1.5 }}
          className="bg-[#d4a017]/20 border border-[#d4a017]/40 text-[#d4a017] font-bold text-base px-6 py-2 rounded-full backdrop-blur-sm"
        >
          stephenspoultry.replit.app
        </motion.div>
      </div>
    </motion.div>
  );
}
