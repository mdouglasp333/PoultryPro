import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PhoneMockup } from '../components/PhoneMockup';
import { LayoutDashboard, Bird, Egg, Stethoscope, Wallet, TrendingUp, AlertCircle, Syringe, Calendar, CheckCircle2 } from 'lucide-react';

export default function Scene3Features() {
  const [activeFeature, setActiveFeature] = useState(0);

  useEffect(() => {
    // 23 seconds total, 6 features approx 3.8s each
    const interval = setInterval(() => {
      setActiveFeature(prev => (prev + 1) % 6);
    }, 3800);
    return () => clearInterval(interval);
  }, []);

  const features = [
    { title: "Dashboard", icon: LayoutDashboard, Component: DashboardMock },
    { title: "Flock Management", icon: Bird, Component: FlockMock },
    { title: "Egg Production", icon: Egg, Component: EggMock },
    { title: "Vaccination", icon: Stethoscope, Component: VaccineMock },
    { title: "Expenses", icon: Wallet, Component: ExpensesMock },
    { title: "Financial Report", icon: TrendingUp, Component: FinancialMock }
  ];

  const CurrentMock = features[activeFeature].Component;

  // Real App Colors: Green #2d6a4f, #52b788
  return (
    <motion.div 
      className="absolute inset-0 bg-[#f4fbf7] overflow-hidden flex flex-col items-center justify-between py-12"
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, y: "-10%" }}
      transition={{ duration: 0.8 }}
    >
      {/* Dynamic background shapes */}
      <motion.div 
        className="absolute -top-[20%] -right-[20%] w-[140%] h-[60%] bg-[#52b788] rounded-b-full opacity-10 z-0"
        animate={{ rotate: activeFeature * 10, scale: 1 + (activeFeature * 0.05) }}
        transition={{ duration: 2, ease: "easeInOut" }}
      />

      {/* Header */}
      <div className="relative z-10 w-full px-6 flex flex-col items-center mt-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeFeature}
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="flex items-center gap-3 bg-white px-6 py-3 rounded-full shadow-lg border border-[#52b788]/20"
          >
            {React.createElement(features[activeFeature].icon, { className: "text-[#2d6a4f] w-6 h-6" })}
            <h3 className="text-xl font-bold text-neutral-800">{features[activeFeature].title}</h3>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Phone Mockup Area */}
      <div className="relative z-10 flex-1 flex items-center justify-center w-full mt-8 mb-4 perspective-[1000px]">
        <PhoneMockup className="h-[90%]">
          <AnimatePresence mode="wait">
            <motion.div 
              key={activeFeature}
              className="w-full h-full bg-white overflow-hidden"
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -50 }}
              transition={{ duration: 0.4 }}
            >
              <CurrentMock />
            </motion.div>
          </AnimatePresence>
        </PhoneMockup>
      </div>
    </motion.div>
  );
}

// Sub-components for each feature screen
function DashboardMock() {
  return (
    <div className="p-4 flex flex-col h-full bg-neutral-50 pt-8">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-xl font-bold text-neutral-800">Dashboard</h2>
          <p className="text-xs text-neutral-500 font-medium">Farm Overview</p>
        </div>
        <div className="w-8 h-8 bg-[#52b788]/20 rounded-full flex items-center justify-center border border-[#52b788]/30">
          <LayoutDashboard className="w-4 h-4 text-[#2d6a4f]" />
        </div>
      </div>
      
      <div className="grid grid-cols-2 gap-3 mb-4">
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="bg-white p-3 rounded-2xl shadow-sm border border-neutral-100">
          <p className="text-xs text-neutral-500 mb-1">Live Birds</p>
          <p className="text-xl font-bold text-[#2d6a4f]">1,248</p>
        </motion.div>
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }} className="bg-white p-3 rounded-2xl shadow-sm border border-neutral-100">
          <p className="text-xs text-neutral-500 mb-1">Mortality Rate</p>
          <p className="text-xl font-bold text-red-500">1.2%</p>
        </motion.div>
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 }} className="bg-white p-3 rounded-2xl shadow-sm border border-neutral-100">
          <p className="text-xs text-neutral-500 mb-1">Eggs Today</p>
          <p className="text-xl font-bold text-[#52b788]">2,340</p>
        </motion.div>
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }} className="bg-white p-3 rounded-2xl shadow-sm border border-neutral-100">
          <p className="text-xs text-neutral-500 mb-1">Expected Eggs/Day</p>
          <p className="text-sm font-bold text-neutral-800">2,400</p>
        </motion.div>
      </div>

      <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.6 }} className="mt-2 bg-[#2d6a4f] p-4 rounded-2xl text-white shadow-md">
        <p className="text-xs text-[#52b788] mb-1">Net Profit</p>
        <div className="flex items-end gap-2">
          <p className="text-2xl font-bold">UGX 2,450,000</p>
        </div>
      </motion.div>
    </div>
  );
}

function FlockMock() {
  return (
    <div className="p-4 flex flex-col h-full bg-neutral-50 pt-8">
      <h2 className="text-xl font-bold text-neutral-800 mb-4">Flock Management</h2>
      
      <div className="space-y-3">
        <motion.div initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="bg-white p-4 rounded-2xl shadow-sm border border-neutral-100">
          <div className="flex justify-between items-start mb-2">
            <div>
              <h3 className="font-bold text-neutral-800 text-lg">Batch A</h3>
              <p className="text-xs font-medium text-[#52b788]">Layer Hens</p>
            </div>
            <span className="bg-[#e9f5ef] text-[#2d6a4f] text-[10px] font-bold px-2 py-1 rounded-full">ACTIVE</span>
          </div>
          
          <div className="grid grid-cols-2 gap-2 mt-4">
            <div>
              <p className="text-[10px] text-neutral-400">Started</p>
              <p className="text-xs font-semibold">Jan 2026</p>
            </div>
            <div>
              <p className="text-[10px] text-neutral-400">Age</p>
              <p className="text-xs font-semibold">Week 12</p>
            </div>
            <div>
              <p className="text-[10px] text-neutral-400">Phase</p>
              <p className="text-xs font-semibold text-[#2d6a4f]">Grower</p>
            </div>
            <div>
              <p className="text-[10px] text-neutral-400">Total Birds</p>
              <p className="text-xs font-semibold">1,250</p>
            </div>
          </div>

          <div className="w-full bg-neutral-100 rounded-full h-1.5 mt-4">
            <motion.div initial={{ width: 0 }} animate={{ width: "65%" }} transition={{ delay: 0.5, duration: 1 }} className="bg-[#52b788] h-1.5 rounded-full" />
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function EggMock() {
  return (
    <div className="p-4 flex flex-col h-full bg-neutral-50 pt-8">
      <h2 className="text-xl font-bold text-neutral-800 mb-4">Egg Production</h2>
      
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="bg-white p-4 rounded-2xl shadow-sm border border-neutral-100 mb-4">
        <div className="flex justify-between items-end mb-4">
          <p className="text-sm text-neutral-500">Collected Today</p>
          <p className="text-xl font-bold text-[#2d6a4f]">2,340 eggs</p>
        </div>
        
        {/* Layer Phase Production Chart Mock */}
        <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-2">Production Week 18 - 45</p>
        <div className="flex items-end justify-between h-24 gap-1 mt-2">
          {[10, 30, 55, 75, 88, 92, 90, 89].map((h, i) => (
            <div key={i} className="w-full flex flex-col items-center gap-1">
              <motion.div 
                className="w-full bg-[#52b788] rounded-t-sm"
                initial={{ height: 0 }}
                animate={{ height: `${h}%` }}
                transition={{ delay: 0.3 + i * 0.1, duration: 0.5 }}
              />
            </div>
          ))}
        </div>
      </motion.div>

      <div className="space-y-2">
        {[
          { date: "Yesterday", eggs: 2320, pct: "92%" },
          { date: "Tuesday", eggs: 2315, pct: "91%" }
        ].map((record, i) => (
          <motion.div key={i} initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.6 + i * 0.2 }} className="bg-white p-3 rounded-xl shadow-sm border border-neutral-100 flex justify-between items-center">
            <div>
              <p className="text-sm font-bold text-neutral-800">{record.date}</p>
              <p className="text-xs text-neutral-500">Production: {record.pct}</p>
            </div>
            <p className="text-sm font-bold text-[#2d6a4f]">{record.eggs}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function VaccineMock() {
  return (
    <div className="p-4 flex flex-col h-full bg-neutral-50 pt-8">
      <h2 className="text-xl font-bold text-neutral-800 mb-4">Vaccinations</h2>
      
      <div className="space-y-3">
        <motion.div initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-l-red-500 border-y border-r border-neutral-100 flex items-start gap-3">
          <div className="bg-red-50 p-2 rounded-full text-red-500 mt-1">
            <AlertCircle className="w-4 h-4" />
          </div>
          <div className="flex-1">
            <div className="flex justify-between">
              <p className="text-sm font-bold text-neutral-800">Gumboro</p>
              <span className="text-[10px] font-bold text-white bg-red-500 px-2 py-0.5 rounded-full">OVERDUE</span>
            </div>
            <p className="text-xs text-neutral-500 mt-1">Batch A • 2 days late</p>
          </div>
        </motion.div>

        <motion.div initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 }} className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-l-orange-400 border-y border-r border-neutral-100 flex items-start gap-3">
          <div className="bg-orange-50 p-2 rounded-full text-orange-500 mt-1">
            <Calendar className="w-4 h-4" />
          </div>
          <div className="flex-1">
            <div className="flex justify-between">
              <p className="text-sm font-bold text-neutral-800">Newcastle</p>
              <span className="text-[10px] font-bold text-orange-600 bg-orange-100 px-2 py-0.5 rounded-full">UPCOMING</span>
            </div>
            <p className="text-xs text-neutral-500 mt-1">Due in 3 days</p>
          </div>
        </motion.div>
        
        <motion.div initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.6 }} className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-l-[#52b788] border-y border-r border-neutral-100 flex items-start gap-3 opacity-60">
          <div className="bg-[#e9f5ef] p-2 rounded-full text-[#2d6a4f] mt-1">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="flex-1">
            <div className="flex justify-between">
              <p className="text-sm font-bold text-neutral-800">Marek's</p>
              <span className="text-[10px] font-bold text-[#2d6a4f] bg-[#e9f5ef] px-2 py-0.5 rounded-full">DONE</span>
            </div>
            <p className="text-xs text-neutral-500 mt-1">Completed last week</p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function ExpensesMock() {
  return (
    <div className="p-4 flex flex-col h-full bg-neutral-50 pt-8">
      <h2 className="text-xl font-bold text-neutral-800 mb-4">Expenses</h2>
      
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2 }} className="bg-white p-5 rounded-3xl shadow-sm border border-neutral-100 mb-6 flex flex-col items-center justify-center">
        <p className="text-xs text-neutral-500 mb-1 uppercase tracking-widest font-semibold">Total Expenses</p>
        <p className="text-2xl font-black text-red-500">UGX 3,200,000</p>
      </motion.div>

      <div className="space-y-3">
        {[
          { category: "Feed", amount: "1,800,000", pct: "56%", color: "bg-[#2d6a4f]" },
          { category: "Medicine", amount: "450,000", pct: "14%", color: "bg-[#52b788]" },
          { category: "Labor", amount: "620,000", pct: "19%", color: "bg-orange-400" },
          { category: "Other", amount: "330,000", pct: "10%", color: "bg-neutral-400" }
        ].map((item, i) => (
          <motion.div key={i} initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.15 }} className="flex items-center gap-3">
            <div className={`w-3 h-3 rounded-full ${item.color}`} />
            <div className="flex-1">
              <div className="flex justify-between items-center mb-1">
                <p className="text-sm font-semibold text-neutral-700">{item.category}</p>
                <p className="text-sm font-bold text-neutral-900">{item.amount}</p>
              </div>
              <div className="w-full bg-neutral-200 rounded-full h-1">
                <motion.div initial={{ width: 0 }} animate={{ width: item.pct }} transition={{ delay: 0.6 + i * 0.1, duration: 0.8 }} className={`h-1 rounded-full ${item.color}`} />
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function FinancialMock() {
  return (
    <div className="p-4 flex flex-col h-full bg-neutral-50 pt-8">
      <h2 className="text-xl font-bold text-neutral-800 mb-6">Financial Report</h2>
      
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-[#2d6a4f] p-5 rounded-3xl text-white shadow-lg shadow-[#2d6a4f]/30 mb-4">
        <p className="text-[#52b788] text-xs font-semibold mb-1 uppercase tracking-wider">Pricing Analysis</p>
        <div className="mt-4 space-y-4">
          <div>
            <p className="text-xs text-neutral-300">Break-even Price</p>
            <p className="text-lg font-bold">UGX 1,890 <span className="text-xs font-normal opacity-70">/ tray</span></p>
          </div>
          <div className="border-t border-[#52b788]/30 pt-4">
            <p className="text-xs text-[#52b788]">Suggested Price</p>
            <p className="text-2xl font-black text-white">UGX 2,457 <span className="text-sm font-normal opacity-70">/ tray</span></p>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-2 gap-3 mt-4">
         <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.4 }} className="bg-white p-4 rounded-2xl shadow-sm border border-neutral-100">
           <p className="text-[10px] font-bold text-neutral-400 uppercase">Projected Eggs</p>
           <p className="text-lg font-bold text-neutral-800 mt-1">62,400</p>
         </motion.div>
         <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.5 }} className="bg-white p-4 rounded-2xl shadow-sm border border-neutral-100">
           <p className="text-[10px] font-bold text-neutral-400 uppercase">Profit Margin</p>
           <p className="text-lg font-bold text-[#52b788] mt-1">30%</p>
         </motion.div>
      </div>
    </div>
  );
}
