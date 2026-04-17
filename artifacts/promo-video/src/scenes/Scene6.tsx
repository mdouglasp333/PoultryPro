import { motion } from 'framer-motion';

const customers = [
  { name: 'Nakato Grace', overpaid: 20000, owed: 0, net: 20000, status: 'credit' },
  { name: 'Okello James', overpaid: 0, owed: 300000, net: -300000, status: 'owed' },
  { name: 'Apio Florence', overpaid: 0, owed: 0, net: 0, status: 'settled' },
];

const fmt = (n: number) => `UGX ${Math.abs(n).toLocaleString()}`;

export default function Scene6({ currentScene }: { currentScene: number }) {
  return (
    <motion.div
      className="absolute inset-0 w-full h-full overflow-hidden flex flex-col"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.03 }}
      transition={{ duration: 0.5 }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#0d1a10] via-[#1a2e20] to-[#1c1c1c]" />
      <motion.div
        className="absolute w-80 h-80 rounded-full bg-[#2d9e7a]/15 blur-3xl"
        animate={{ x: [0, -50, 0], y: [0, 30, 0] }}
        transition={{ duration: 10, repeat: Infinity }}
        style={{ bottom: '5%', left: '10%' }}
      />

      <div className="relative z-10 flex flex-col h-full px-16 py-10 justify-center">
        {/* Step label */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="text-xs font-bold tracking-widest text-[#d4a017] uppercase mb-4"
        >
          Step 6 of 8 — Customer Accounts
        </motion.div>

        <div className="flex items-start gap-12">
          {/* Left: heading */}
          <div className="w-2/5 flex flex-col justify-start pt-2">
            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
              className="text-4xl font-bold text-[#f5f0e8] mb-4 leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Customer Account Balances
            </motion.h2>
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.8, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
              style={{ transformOrigin: 'left' }}
              className="h-0.5 bg-[#d4a017] w-32 mb-4"
            />
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.8, duration: 0.7 }}
              className="text-2xl font-bold text-[#d4a017] leading-snug mt-4"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Know exactly who owes you — at a glance.
            </motion.p>
          </div>

          {/* Right: table */}
          <div className="w-3/5">
            {/* Table header */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3, duration: 0.5 }}
              className="grid grid-cols-4 text-xs font-bold uppercase tracking-wider text-white/40 px-4 pb-2"
            >
              <span>Customer</span>
              <span className="text-center">Overpaid</span>
              <span className="text-center">Outstanding</span>
              <span className="text-right">Net Balance</span>
            </motion.div>

            {/* Rows */}
            <div className="space-y-2">
              {customers.map((c, i) => (
                <motion.div
                  key={c.name}
                  initial={{ opacity: 0, x: 30 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 + i * 0.25, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                  className="grid grid-cols-4 items-center bg-white/5 border border-white/10 rounded-xl px-4 py-3 backdrop-blur-sm"
                >
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-[#1a5c38] flex items-center justify-center text-white text-xs font-bold">
                      {c.name[0]}
                    </div>
                    <span className="text-[#f5f0e8] font-semibold text-sm">{c.name}</span>
                  </div>
                  <div className="text-center text-sm">
                    {c.overpaid > 0 ? (
                      <span className="text-blue-300 font-semibold">{fmt(c.overpaid)}</span>
                    ) : (
                      <span className="text-white/30">—</span>
                    )}
                  </div>
                  <div className="text-center text-sm">
                    {c.owed > 0 ? (
                      <span className="text-red-400 font-semibold">{fmt(c.owed)}</span>
                    ) : (
                      <span className="text-white/30">—</span>
                    )}
                  </div>
                  <div className="text-right">
                    {c.status === 'credit' && (
                      <span className="bg-blue-500/20 text-blue-300 text-xs font-bold px-2 py-1 rounded-full">+{fmt(c.net)}</span>
                    )}
                    {c.status === 'owed' && (
                      <span className="bg-red-500/20 text-red-400 text-xs font-bold px-2 py-1 rounded-full">-{fmt(c.net)}</span>
                    )}
                    {c.status === 'settled' && (
                      <span className="bg-[#2d9e7a]/20 text-[#2d9e7a] text-xs font-bold px-2 py-1 rounded-full">✓ Settled</span>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Footer total */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.5, duration: 0.6 }}
              className="mt-3 flex justify-between items-center bg-blue-500/10 border border-blue-400/20 rounded-xl px-4 py-2"
            >
              <span className="text-white/60 text-sm font-medium">Total Net Credit on Account</span>
              <span className="text-blue-300 font-bold">+UGX 20,000</span>
            </motion.div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
