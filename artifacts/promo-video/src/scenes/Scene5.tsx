import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';

export default function Scene5({ currentScene }: { currentScene: number }) {
  const [phase, setPhase] = useState(0);
  const birdCount = 50;
  const pricePerBird = 22000;
  const total = birdCount * pricePerBird;
  const paid = 800000;
  const outstanding = total - paid;

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase(1), 600),
      setTimeout(() => setPhase(2), 1500),
      setTimeout(() => setPhase(3), 2800),
      setTimeout(() => setPhase(4), 4000),
      setTimeout(() => setPhase(5), 5200),
      setTimeout(() => setPhase(6), 6200),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  const fmt = (n: number) => `UGX ${n.toLocaleString()}`;

  return (
    <motion.div
      className="absolute inset-0 w-full h-full overflow-hidden flex"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.03 }}
      transition={{ duration: 0.5 }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#1c1c1c] via-[#1a2e20] to-[#0d1a10]" />
      <motion.div
        className="absolute w-96 h-96 rounded-full bg-[#d4a017]/10 blur-3xl"
        animate={{ x: [0, 60, 0], y: [0, -40, 0] }}
        transition={{ duration: 8, repeat: Infinity }}
        style={{ top: '-10%', right: '5%' }}
      />

      <div className="relative z-10 flex w-full h-full">
        {/* Left — form */}
        <div className="w-1/2 h-full flex flex-col justify-center px-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="mb-2 text-xs font-bold tracking-widest text-[#d4a017] uppercase"
          >
            Step 5 of 8 — Bird Sales
          </motion.div>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="text-4xl font-bold text-[#f5f0e8] mb-6"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Record Bird Sale
          </motion.h2>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-6 space-y-3 backdrop-blur-sm">
            {/* Customer */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: phase >= 1 ? 1 : 0, x: phase >= 1 ? 0 : -20 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col gap-1"
            >
              <label className="text-xs text-white/50 font-medium">Customer</label>
              <div className="bg-white/10 rounded-lg px-3 py-2 text-[#f5f0e8] font-semibold text-sm flex items-center gap-2">
                <span className="text-base">👤</span> Okello James
              </div>
            </motion.div>

            {/* Birds sold */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: phase >= 2 ? 1 : 0, x: phase >= 2 ? 0 : -20 }}
              transition={{ duration: 0.5 }}
              className="flex gap-3"
            >
              <div className="flex-1">
                <label className="text-xs text-white/50 font-medium">Birds sold</label>
                <div className="bg-white/10 rounded-lg px-3 py-2 text-[#f5f0e8] font-semibold text-sm">50 broilers</div>
              </div>
              <div className="flex-1">
                <label className="text-xs text-white/50 font-medium">Price / bird</label>
                <div className="bg-white/10 rounded-lg px-3 py-2 text-[#f5f0e8] font-semibold text-sm">UGX 22,000</div>
              </div>
            </motion.div>

            {/* Total */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: phase >= 3 ? 1 : 0, y: phase >= 3 ? 0 : 10 }}
              transition={{ duration: 0.5 }}
              className="bg-[#1a5c38]/30 border border-[#2d9e7a]/30 rounded-lg px-3 py-2"
            >
              <div className="flex justify-between items-center">
                <span className="text-white/60 text-sm">Total amount</span>
                <span className="text-[#2d9e7a] font-bold text-lg">{fmt(total)}</span>
              </div>
            </motion.div>

            {/* Amount paid */}
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: phase >= 4 ? 1 : 0, x: phase >= 4 ? 0 : -20 }}
              transition={{ duration: 0.5 }}
            >
              <label className="text-xs text-white/50 font-medium">Amount paid</label>
              <div className="bg-white/10 rounded-lg px-3 py-2 text-[#f5f0e8] font-semibold text-sm mt-1">{fmt(paid)}</div>
            </motion.div>

            {/* Outstanding badge */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: phase >= 5 ? 1 : 0, scale: phase >= 5 ? 1 : 0.9 }}
              transition={{ duration: 0.5, type: 'spring', stiffness: 200 }}
              className="flex items-center gap-2 bg-red-500/20 border border-red-400/30 rounded-lg px-3 py-2"
            >
              <span className="text-red-400 text-base">⚠</span>
              <div>
                <p className="text-red-300 font-bold text-sm">Balance Owed</p>
                <p className="text-red-200 text-xs">{fmt(outstanding)} still outstanding</p>
              </div>
            </motion.div>
          </div>
        </div>

        {/* Right — receipt */}
        <div className="w-1/2 h-full flex items-center justify-center px-10">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: phase >= 6 ? 1 : 0, y: phase >= 6 ? 0 : 30 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="bg-white rounded-2xl p-6 w-full max-w-xs shadow-2xl text-gray-800"
          >
            <div className="text-center mb-4 pb-3 border-b border-gray-200">
              <div className="text-[#1a5c38] font-bold text-lg" style={{ fontFamily: 'var(--font-display)' }}>PoultryPro</div>
              <div className="text-xs text-gray-500">Bird Sale Receipt</div>
              <div className="text-xs text-gray-400 mt-1">April 17, 2026</div>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">Customer</span><span className="font-semibold">Okello James</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Birds</span><span className="font-semibold">50 broilers</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Price/bird</span><span className="font-semibold">UGX 22,000</span></div>
              <div className="border-t border-gray-200 pt-2 mt-2 flex justify-between font-bold">
                <span>Total</span><span className="text-[#1a5c38]">{fmt(total)}</span>
              </div>
              <div className="flex justify-between text-sm"><span className="text-gray-500">Paid</span><span>{fmt(paid)}</span></div>
              <div className="flex justify-between text-sm font-semibold text-red-600">
                <span>Outstanding</span><span>{fmt(outstanding)}</span>
              </div>
            </div>
            <div className="mt-3 text-center text-xs text-gray-400">Tracked automatically in PoultryPro</div>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
