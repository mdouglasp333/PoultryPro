import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, BookOpenCheck, Receipt, TestTube, Egg, FileBarChart2,
  Settings, Bird, Wheat, AlertTriangle, TrendingUp, Calendar, CheckCircle2,
  Wifi, Battery, ChevronRight, BarChart3
} from 'lucide-react';

// PWA nav items matching the real app exactly
const NAV_ITEMS = [
  { href: "/", label: "Dashboard",     icon: LayoutDashboard },
  { href: "/records", label: "Daily Records", icon: BookOpenCheck },
  { href: "/expenses", label: "Expenses",     icon: Receipt },
  { href: "/feed",    label: "Feed Formula",  icon: TestTube },
  { href: "/production", label: "Egg Production", icon: Egg },
  { href: "/report",  label: "Reports",       icon: FileBarChart2 },
  { href: "/settings", label: "Flock Settings", icon: Settings },
];

const FEATURES = [
  { label: "Dashboard",      nav: "/",           Component: DashboardMock },
  { label: "Daily Records",  nav: "/records",    Component: DailyRecordsMock },
  { label: "Feed Formula",   nav: "/feed",       Component: FeedFormulaMock },
  { label: "Egg Production", nav: "/production", Component: EggProductionMock },
  { label: "Expenses",       nav: "/expenses",   Component: ExpensesMock },
  { label: "Reports",        nav: "/report",     Component: ReportsMock },
];

export default function Scene3Features() {
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setActiveIdx(p => (p + 1) % FEATURES.length), 3800);
    return () => clearInterval(t);
  }, []);

  const CurrentMock = FEATURES[activeIdx].Component;

  return (
    <motion.div
      className="absolute inset-0 bg-[#f0f4f1] overflow-hidden flex flex-col items-center justify-between py-8"
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, y: "-10%" }}
      transition={{ duration: 0.8 }}
    >
      {/* Background blobs */}
      <motion.div
        className="absolute -top-24 -right-24 w-72 h-72 bg-[#52b788] rounded-full opacity-10 blur-3xl z-0"
        animate={{ scale: [1, 1.2, 1] }}
        transition={{ duration: 6, repeat: Infinity }}
      />
      <motion.div
        className="absolute -bottom-24 -left-24 w-64 h-64 bg-[#2d6a4f] rounded-full opacity-10 blur-3xl z-0"
        animate={{ scale: [1, 1.3, 1] }}
        transition={{ duration: 8, repeat: Infinity, delay: 1 }}
      />

      {/* Section label */}
      <div className="relative z-10 w-full px-6 flex flex-col items-center mt-2">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeIdx}
            initial={{ y: -16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="flex items-center gap-2 bg-white px-5 py-2 rounded-full shadow border border-[#52b788]/20"
          >
            {React.createElement(NAV_ITEMS.find(n => n.href === FEATURES[activeIdx].nav)?.icon ?? LayoutDashboard, {
              className: "text-[#2d6a4f] w-5 h-5"
            })}
            <span className="text-base font-bold text-neutral-800">{FEATURES[activeIdx].label}</span>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Browser Mockup */}
      <div className="relative z-10 flex-1 flex items-center justify-center w-full px-4 mt-4 mb-2">
        <BrowserMockup activeNav={FEATURES[activeIdx].nav}>
          <AnimatePresence mode="wait">
            <motion.div
              key={activeIdx}
              className="w-full h-full overflow-hidden"
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              transition={{ duration: 0.35 }}
            >
              <CurrentMock />
            </motion.div>
          </AnimatePresence>
        </BrowserMockup>
      </div>

      {/* Progress dots */}
      <div className="relative z-10 flex gap-2 mb-2">
        {FEATURES.map((_, i) => (
          <motion.div
            key={i}
            className="rounded-full"
            animate={{
              width: i === activeIdx ? 20 : 6,
              backgroundColor: i === activeIdx ? '#2d6a4f' : '#b7dbc9'
            }}
            style={{ height: 6 }}
            transition={{ duration: 0.3 }}
          />
        ))}
      </div>
    </motion.div>
  );
}

/* ── Browser / Desktop Mockup Frame ── */
function BrowserMockup({ children, activeNav }: { children: React.ReactNode; activeNav: string }) {
  return (
    <motion.div
      className="w-full max-w-[340px] bg-white rounded-2xl shadow-2xl shadow-black/30 border border-neutral-200 overflow-hidden"
      initial={{ y: 60, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
    >
      {/* Browser chrome */}
      <div className="flex items-center gap-2 px-3 py-2 bg-neutral-100 border-b border-neutral-200">
        <div className="flex gap-1">
          <div className="w-2.5 h-2.5 rounded-full bg-red-400" />
          <div className="w-2.5 h-2.5 rounded-full bg-yellow-400" />
          <div className="w-2.5 h-2.5 rounded-full bg-green-400" />
        </div>
        <div className="flex-1 bg-white rounded-full px-3 py-0.5 text-[9px] text-neutral-400 font-mono border border-neutral-200 flex items-center gap-1">
          <span className="text-[#2d6a4f]">🔒</span>
          <span style={{ filter: 'blur(3px)', userSelect: 'none' }}>spf.replit.app{activeNav === '/' ? '' : activeNav}</span>
        </div>
      </div>

      {/* App layout: sidebar + content */}
      <div className="flex" style={{ height: 420 }}>
        {/* Sidebar */}
        <div className="w-[52px] bg-[#1a3d2b] flex flex-col items-center py-3 gap-1 flex-shrink-0">
          {/* Logo mark */}
          <div className="w-8 h-8 bg-[#52b788] rounded-lg flex items-center justify-center mb-3">
            <Bird className="w-4 h-4 text-white" />
          </div>
          {NAV_ITEMS.map(item => {
            const isActive = item.href === activeNav;
            return (
              <div
                key={item.href}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                  isActive ? 'bg-[#52b788]' : 'hover:bg-white/10'
                }`}
              >
                <item.icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-white/40'}`} />
              </div>
            );
          })}
        </div>

        {/* Page content */}
        <div className="flex-1 bg-[#f7faf8] overflow-hidden">
          {children}
        </div>
      </div>
    </motion.div>
  );
}

/* ── Page Mocks ── */

function DashboardMock() {
  return (
    <div className="p-3 h-full flex flex-col">
      <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest mb-2">Farm Overview</p>

      <div className="grid grid-cols-2 gap-2 mb-3">
        {[
          { label: "Live Birds", value: "203", color: "text-[#2d6a4f]" },
          { label: "Mortality", value: "0.5%", color: "text-red-500" },
          { label: "Eggs Today", value: "186", color: "text-[#52b788]" },
          { label: "Week", value: "Wk 7", color: "text-neutral-700" },
        ].map((stat, i) => (
          <motion.div
            key={i}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.1 + i * 0.1 }}
            className="bg-white rounded-xl p-2 shadow-sm border border-neutral-100"
          >
            <p className="text-[9px] text-neutral-400">{stat.label}</p>
            <p className={`text-lg font-black ${stat.color}`}>{stat.value}</p>
          </motion.div>
        ))}
      </div>

      {/* Mini bar chart */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.4 }}
        className="bg-white rounded-xl p-2 shadow-sm border border-neutral-100 mb-3"
      >
        <p className="text-[9px] text-neutral-400 mb-2">Eggs — Last 7 Days</p>
        <div className="flex items-end gap-1 h-14">
          {[70, 85, 88, 92, 91, 89, 186].map((h, i) => (
            <motion.div
              key={i}
              className="flex-1 bg-[#52b788] rounded-t"
              initial={{ height: 0 }}
              animate={{ height: `${h}%` }}
              transition={{ delay: 0.5 + i * 0.06, duration: 0.5 }}
            />
          ))}
        </div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7 }}
        className="bg-[#2d6a4f] rounded-xl p-3 text-white shadow"
      >
        <p className="text-[9px] text-[#52b788] mb-0.5">Net Profit (Cycle)</p>
        <p className="text-base font-black">UGX 845,000</p>
      </motion.div>
    </div>
  );
}

function DailyRecordsMock() {
  return (
    <div className="p-3 h-full flex flex-col">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest">Daily Record</p>
        <span className="text-[9px] bg-[#e9f5ef] text-[#2d6a4f] px-2 py-0.5 rounded-full font-semibold">Auto-save ✓</span>
      </div>

      {/* Date selector */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.15 }}
        className="flex items-center justify-between bg-white rounded-xl px-3 py-2 border border-neutral-100 shadow-sm mb-3"
      >
        <span className="text-[9px] text-neutral-400">◀</span>
        <span className="text-[10px] font-bold text-neutral-700">Mon 30 Mar 2026</span>
        <span className="text-[9px] text-neutral-400">▶</span>
      </motion.div>

      <div className="space-y-2">
        {[
          { label: "Feed Consumed", value: "25.5 kg", icon: Wheat, color: "text-amber-600", bg: "bg-amber-50" },
          { label: "Eggs Collected", value: "186", icon: Egg, color: "text-[#2d6a4f]", bg: "bg-[#e9f5ef]" },
          { label: "Eggs Sold", value: "162", icon: Receipt, color: "text-blue-600", bg: "bg-blue-50" },
          { label: "Dead Birds", value: "0", icon: Bird, color: "text-red-500", bg: "bg-red-50" },
        ].map((field, i) => (
          <motion.div
            key={i}
            initial={{ x: -16, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.2 + i * 0.1 }}
            className="flex items-center gap-2 bg-white rounded-xl px-3 py-2 shadow-sm border border-neutral-100"
          >
            <div className={`${field.bg} p-1.5 rounded-lg`}>
              <field.icon className={`w-3 h-3 ${field.color}`} />
            </div>
            <span className="text-[10px] text-neutral-500 flex-1">{field.label}</span>
            <span className="text-[11px] font-bold text-neutral-800">{field.value}</span>
          </motion.div>
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.7 }}
        className="mt-2 bg-[#2d6a4f] text-white text-[10px] font-bold text-center py-2 rounded-xl shadow"
      >
        Save Record
      </motion.div>
    </div>
  );
}

function FeedFormulaMock() {
  const phases = [
    { label: "Pre Starter", weeks: "Wk 0–1", feedKg: "1.2", color: "bg-yellow-400", textColor: "text-yellow-700", bg: "bg-yellow-50" },
    { label: "Starter",     weeks: "Wk 2–6", feedKg: "8.4", color: "bg-blue-400",   textColor: "text-blue-700",   bg: "bg-blue-50"   },
    { label: "Grower",      weeks: "Wk 7–10", feedKg: "14.1", color: "bg-violet-400", textColor: "text-violet-700", bg: "bg-violet-50" },
    { label: "Layer 1",     weeks: "Wk 29–45", feedKg: "87.3", color: "bg-[#52b788]", textColor: "text-[#2d6a4f]", bg: "bg-[#e9f5ef]" },
  ];
  return (
    <div className="p-3 h-full flex flex-col">
      <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest mb-1">Feed Formula</p>
      <p className="text-[9px] text-neutral-400 mb-3">Optimised per-phase feed plan • 203 birds</p>

      <div className="space-y-2 flex-1">
        {phases.map((phase, i) => (
          <motion.div
            key={i}
            initial={{ x: -16, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.15 + i * 0.12 }}
            className={`${phase.bg} rounded-xl p-2.5 border-l-4 ${phase.color.replace('bg-', 'border-')}`}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className={`text-[10px] font-bold ${phase.textColor}`}>{phase.label}</p>
                <p className="text-[9px] text-neutral-400">{phase.weeks}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] text-neutral-400">Total feed</p>
                <p className={`text-sm font-black ${phase.textColor}`}>{phase.feedKg} kg</p>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.7 }}
        className="mt-2 bg-white border border-[#52b788]/30 rounded-xl p-2 flex justify-between items-center"
      >
        <div>
          <p className="text-[9px] text-neutral-400">Full Cycle Total</p>
          <p className="text-sm font-black text-[#2d6a4f]">2,847 kg</p>
        </div>
        <div className="bg-[#e9f5ef] px-2 py-1 rounded-lg">
          <p className="text-[9px] font-bold text-[#2d6a4f]">Ingredients: 5</p>
        </div>
      </motion.div>
    </div>
  );
}

function EggProductionMock() {
  const bars = [55, 72, 85, 91, 93, 92, 90, 88, 89, 91];
  return (
    <div className="p-3 h-full flex flex-col">
      <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest mb-2">Egg Production</p>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.15 }}
        className="bg-white rounded-xl p-3 shadow-sm border border-neutral-100 mb-3"
      >
        <div className="flex justify-between items-center mb-2">
          <p className="text-[9px] text-neutral-400">Production Rate (Wk 20–29)</p>
          <p className="text-[10px] font-bold text-[#2d6a4f]">91%</p>
        </div>
        <div className="flex items-end gap-0.5 h-16">
          {bars.map((h, i) => (
            <motion.div
              key={i}
              className="flex-1 rounded-t"
              style={{ backgroundColor: h >= 90 ? '#2d6a4f' : '#52b788' }}
              initial={{ height: 0 }}
              animate={{ height: `${h}%` }}
              transition={{ delay: 0.25 + i * 0.06, duration: 0.5 }}
            />
          ))}
        </div>
      </motion.div>

      <div className="space-y-2">
        {[
          { date: "Today", eggs: 186, trays: "6.2", pct: "91.6%", status: "good" },
          { date: "Yesterday", eggs: 184, trays: "6.1", pct: "90.6%", status: "good" },
          { date: "Sat 28", eggs: 179, trays: "6.0", pct: "88.2%", status: "ok" },
        ].map((rec, i) => (
          <motion.div
            key={i}
            initial={{ x: 16, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.4 + i * 0.1 }}
            className="bg-white rounded-xl px-3 py-2 shadow-sm border border-neutral-100 flex justify-between items-center"
          >
            <div>
              <p className="text-[10px] font-bold text-neutral-700">{rec.date}</p>
              <p className="text-[9px] text-neutral-400">{rec.trays} trays • {rec.pct}</p>
            </div>
            <p className="text-sm font-bold text-[#2d6a4f]">{rec.eggs}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function ExpensesMock() {
  const items = [
    { cat: "Feed",      amt: "1,800,000", pct: 56, color: "#2d6a4f" },
    { cat: "Medicine",  amt: "320,000",   pct: 14, color: "#52b788" },
    { cat: "Labour",    amt: "280,000",   pct: 12, color: "#f59e0b" },
    { cat: "Utilities", amt: "180,000",   pct: 8,  color: "#94a3b8" },
  ];
  return (
    <div className="p-3 h-full flex flex-col">
      <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest mb-2">Expenses</p>

      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.15 }}
        className="bg-white rounded-xl p-3 shadow-sm border border-neutral-100 flex justify-between items-center mb-3"
      >
        <div>
          <p className="text-[9px] text-neutral-400 mb-0.5">Total Expenses</p>
          <p className="text-base font-black text-red-500">UGX 2,580,000</p>
        </div>
        <div className="text-right">
          <p className="text-[9px] text-neutral-400">This Cycle</p>
          <p className="text-[10px] font-semibold text-neutral-600">7 wks</p>
        </div>
      </motion.div>

      <div className="space-y-2 flex-1">
        {items.map((item, i) => (
          <motion.div
            key={i}
            initial={{ x: 16, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.2 + i * 0.1 }}
            className="bg-white rounded-xl px-3 py-2 shadow-sm border border-neutral-100"
          >
            <div className="flex justify-between items-center mb-1">
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                <p className="text-[10px] font-semibold text-neutral-700">{item.cat}</p>
              </div>
              <p className="text-[10px] font-bold text-neutral-800">{item.amt}</p>
            </div>
            <div className="w-full bg-neutral-100 rounded-full h-1">
              <motion.div
                className="h-1 rounded-full"
                style={{ backgroundColor: item.color }}
                initial={{ width: 0 }}
                animate={{ width: `${item.pct}%` }}
                transition={{ delay: 0.4 + i * 0.1, duration: 0.7 }}
              />
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function ReportsMock() {
  return (
    <div className="p-3 h-full flex flex-col">
      <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest mb-2">Financial Report</p>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
        className="bg-[#2d6a4f] rounded-xl p-3 text-white shadow mb-3"
      >
        <p className="text-[9px] text-[#52b788] mb-1">Pricing Strategy</p>
        <div className="space-y-2 mt-1">
          <div className="flex justify-between">
            <p className="text-[9px] text-neutral-300">Cost / Egg</p>
            <p className="text-[10px] font-bold">UGX 63</p>
          </div>
          <div className="flex justify-between">
            <p className="text-[9px] text-neutral-300">Break-even / tray</p>
            <p className="text-[10px] font-bold">UGX 1,890</p>
          </div>
          <div className="border-t border-[#52b788]/30 pt-2 flex justify-between items-end">
            <p className="text-[9px] text-[#52b788]">Suggested / tray</p>
            <p className="text-sm font-black text-white">UGX 2,457</p>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-2 gap-2 mb-3">
        {[
          { label: "Proj. Eggs",     val: "11,586",  color: "text-neutral-800" },
          { label: "Profit Margin",  val: "30%",     color: "text-[#52b788]" },
          { label: "Revenue",        val: "3.1M UGX", color: "text-blue-600" },
          { label: "Net Profit",     val: "845k UGX", color: "text-[#2d6a4f]" },
        ].map((item, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.35 + i * 0.1 }}
            className="bg-white rounded-xl p-2 shadow-sm border border-neutral-100"
          >
            <p className="text-[9px] text-neutral-400">{item.label}</p>
            <p className={`text-sm font-black ${item.color}`}>{item.val}</p>
          </motion.div>
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.75 }}
        className="bg-white rounded-xl px-3 py-2 border border-neutral-100 shadow-sm flex items-center justify-between"
      >
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-[#2d6a4f]" />
          <p className="text-[10px] font-bold text-neutral-700">Weekly Trend</p>
        </div>
        <span className="text-[9px] text-[#52b788] font-bold">↑ 12% vs last week</span>
      </motion.div>
    </div>
  );
}
