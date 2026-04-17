import { motion } from 'framer-motion';

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];
const barHeights = [55, 65, 72, 85, 100];

const expenses = [
  { label: 'Feed Cost', amount: 1200000, pct: 57, color: '#d4a017' },
  { label: 'Labour', amount: 500000, pct: 24, color: '#2d9e7a' },
  { label: 'Medicine', amount: 250000, pct: 12, color: '#1a5c38' },
  { label: 'Other', amount: 150000, pct: 7, color: '#6b7280' },
];

const fmt = (n: number) => `UGX ${(n / 1000000).toFixed(1)}M`;
const fmtFull = (n: number) => `UGX ${n.toLocaleString()}`;

export default function Scene7({ currentScene }: { currentScene: number }) {
  return (
    <motion.div
      className="absolute inset-0 w-full h-full overflow-hidden flex"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.03 }}
      transition={{ duration: 0.5 }}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-[#0a1f12] via-[#0d1a10] to-[#1c1c1c]" />
      <motion.div
        className="absolute w-72 h-72 rounded-full bg-[#d4a017]/10 blur-3xl"
        animate={{ x: [0, 40, 0], y: [0, -30, 0] }}
        transition={{ duration: 9, repeat: Infinity }}
        style={{ top: '10%', right: '15%' }}
      />

      <div className="relative z-10 flex w-full h-full px-14 py-10">
        {/* Left side */}
        <div className="w-[55%] flex flex-col justify-center pr-8">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-xs font-bold tracking-widest text-[#d4a017] uppercase mb-4"
          >
            Step 7 of 8 — Financial Reports
          </motion.div>
          <motion.h2
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="text-4xl font-bold text-[#f5f0e8] mb-5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Financial Report
          </motion.h2>

          {/* KPI cards */}
          <div className="grid grid-cols-3 gap-3 mb-6">
            {[
              { label: 'Total Revenue', value: fmt(4200000), color: '#2d9e7a', delay: 0.3 },
              { label: 'Total Expenses', value: fmt(2100000), color: '#ef4444', delay: 0.45 },
              { label: 'Net Profit', value: fmt(2100000), color: '#d4a017', bold: true, delay: 0.6 },
            ].map(card => (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: card.delay, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="bg-white/5 border border-white/10 rounded-xl p-3 text-center backdrop-blur-sm"
              >
                <div className="text-xs text-white/50 mb-1 font-medium">{card.label}</div>
                <div className={`font-bold text-base ${card.bold ? 'text-xl' : ''}`} style={{ color: card.color }}>
                  {card.value}
                </div>
                {card.bold && <div className="text-[#d4a017] text-xs mt-0.5">↑ +50% YTD</div>}
              </motion.div>
            ))}
          </div>

          {/* Bar chart */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8, duration: 0.5 }}
            className="bg-white/5 border border-white/10 rounded-xl p-4 backdrop-blur-sm"
          >
            <div className="text-xs text-white/40 mb-3 font-semibold uppercase tracking-wider">Monthly Revenue Trend</div>
            <div className="flex items-end gap-3 h-20">
              {months.map((month, i) => (
                <div key={month} className="flex-1 flex flex-col items-center gap-1">
                  <motion.div
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ delay: 1.0 + i * 0.1, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                    style={{ height: `${barHeights[i]}%`, transformOrigin: 'bottom', background: 'linear-gradient(to top, #1a5c38, #2d9e7a)' }}
                    className="w-full rounded-t-md"
                  />
                  <span className="text-[10px] text-white/40">{month}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Right side — expense breakdown */}
        <div className="w-[45%] flex flex-col justify-center pl-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.7, duration: 0.5 }}
            className="bg-white/5 border border-white/10 rounded-2xl p-5 backdrop-blur-sm"
          >
            <div className="text-sm font-bold text-[#f5f0e8] mb-4" style={{ fontFamily: 'var(--font-display)' }}>
              Expense Breakdown
            </div>
            <div className="space-y-4">
              {expenses.map((exp, i) => (
                <motion.div
                  key={exp.label}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.9 + i * 0.15, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-white/70 font-medium">{exp.label}</span>
                    <span className="text-white/50">{fmtFull(exp.amount)}</span>
                  </div>
                  <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${exp.pct}%` }}
                      transition={{ delay: 1.1 + i * 0.15, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: exp.color }}
                    />
                  </div>
                  <div className="text-right text-[10px] text-white/30 mt-0.5">{exp.pct}%</div>
                </motion.div>
              ))}
            </div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.8, duration: 0.5 }}
              className="mt-4 pt-3 border-t border-white/10 flex justify-between items-center"
            >
              <span className="text-xs text-white/50">Outstanding Credits</span>
              <span className="text-blue-300 text-sm font-bold">+UGX 20,000</span>
            </motion.div>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
