import { motion } from 'framer-motion';

const pills = ['📱 Mobile-ready', '🌐 Works offline', '🔒 Secure login'];

export default function Scene8({ currentScene }: { currentScene: number }) {
  const bgImage = `${import.meta.env.BASE_URL}images/farmer-phone.png`;

  return (
    <motion.div
      className="absolute inset-0 w-full h-full overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.03 }}
      transition={{ duration: 0.5 }}
    >
      {/* Background image */}
      <motion.div
        className="absolute inset-0 w-full h-full bg-cover bg-center"
        style={{ backgroundImage: `url(${bgImage})` }}
        initial={{ scale: 1.05 }}
        animate={{ scale: 1.0 }}
        transition={{ duration: 6, ease: 'linear' }}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#0d1a10]/85 via-[#0d1a10]/60 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0d1a10]/70 via-transparent to-transparent" />

      {/* Step label */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="absolute top-8 left-12 text-xs font-bold tracking-widest text-[#d4a017] uppercase z-10"
      >
        Step 8 of 8 — Mobile Ready
      </motion.div>

      {/* Content */}
      <div className="absolute inset-0 flex items-center z-10 px-12">
        <div className="w-1/2">
          <motion.h2
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="text-4xl font-bold text-[#f5f0e8] mb-4 leading-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Works on your phone — anywhere on the farm.
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.5 }}
            className="text-[#f5f0e8]/70 text-base mb-6"
          >
            PoultryPro is a Progressive Web App. No app store needed — just open your browser.
          </motion.p>
          <div className="flex flex-wrap gap-2">
            {pills.map((pill, i) => (
              <motion.div
                key={pill}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.7 + i * 0.15, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="bg-white/10 border border-white/20 text-white text-sm font-semibold px-4 py-2 rounded-full backdrop-blur-sm"
              >
                {pill}
              </motion.div>
            ))}
          </div>
        </div>

        {/* Phone mockup */}
        <div className="w-1/2 flex justify-center">
          <motion.div
            initial={{ opacity: 0, rotate: -8, scale: 0.85 }}
            animate={{ opacity: 1, rotate: -2, scale: 1 }}
            transition={{ delay: 0.4, duration: 1.0, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-48 h-80 bg-[#1c1c1c] rounded-3xl border-4 border-[#333] shadow-2xl overflow-hidden"
          >
            {/* Phone notch */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 w-12 h-2 bg-[#333] rounded-full z-10" />
            {/* Phone screen — mini dashboard */}
            <div className="absolute inset-0 bg-[#f5f0e8] pt-6">
              <div className="bg-[#1a5c38] px-3 py-2 flex items-center justify-between">
                <span className="text-white text-[10px] font-bold">PoultryPro</span>
                <span className="text-white/60 text-[8px]">📶</span>
              </div>
              <div className="px-3 pt-2 space-y-1.5">
                <div className="text-[8px] text-gray-600 font-semibold">Sunrise Layers Farm</div>
                <div className="grid grid-cols-2 gap-1">
                  {[
                    { label: 'Eggs', val: '1,450', color: '#1a5c38' },
                    { label: 'Feed', val: '85 kg', color: '#d4a017' },
                    { label: 'Revenue', val: '4.2M', color: '#2d9e7a' },
                    { label: 'Birds', val: '2,000', color: '#6b7280' },
                  ].map(card => (
                    <div key={card.label} className="bg-white rounded p-1.5 shadow-sm">
                      <div className="text-[7px] text-gray-400">{card.label}</div>
                      <div className="text-[9px] font-bold" style={{ color: card.color }}>{card.val}</div>
                    </div>
                  ))}
                </div>
                <div className="bg-white rounded p-1.5 shadow-sm">
                  <div className="text-[7px] text-gray-400 mb-1">Week 24 progress</div>
                  <div className="h-1 bg-gray-100 rounded-full"><div className="h-1 bg-[#1a5c38] rounded-full" style={{ width: '60%' }} /></div>
                </div>
              </div>
            </div>
            {/* Home indicator */}
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-10 h-1 bg-[#444] rounded-full" />
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
