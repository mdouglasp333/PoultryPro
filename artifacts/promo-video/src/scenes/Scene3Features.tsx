import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PhoneMockup } from '../components/PhoneMockup';
import { LayoutDashboard, Bird, Wheat, Egg, Stethoscope, TrendingUp } from 'lucide-react';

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
    { title: "Bird Inventory", icon: Bird, Component: InventoryMock },
    { title: "Feed Management", icon: Wheat, Component: FeedMock },
    { title: "Egg Production", icon: Egg, Component: EggMock },
    { title: "Health & Vax", icon: Stethoscope, Component: HealthMock },
    { title: "Profit Report", icon: TrendingUp, Component: ProfitMock }
  ];

  const CurrentMock = features[activeFeature].Component;

  return (
    <motion.div 
      className="absolute inset-0 bg-brand-50 overflow-hidden flex flex-col items-center justify-between py-12"
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, y: "-10%" }}
      transition={{ duration: 0.8 }}
    >
      {/* Dynamic background shapes */}
      <motion.div 
        className="absolute -top-[20%] -right-[20%] w-[140%] h-[60%] bg-brand-500 rounded-b-full opacity-10 z-0"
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
            className="flex items-center gap-3 bg-white px-6 py-3 rounded-full shadow-lg border border-brand-100"
          >
            {React.createElement(features[activeFeature].icon, { className: "text-brand-600 w-6 h-6" })}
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
              className="w-full h-full bg-neutral-50 overflow-hidden"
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
          <p className="text-xs text-neutral-500 font-medium uppercase">Overview</p>
          <h2 className="text-lg font-bold text-neutral-800">Today</h2>
        </div>
        <div className="w-8 h-8 bg-brand-100 rounded-full flex items-center justify-center border border-brand-200">
          <Bird className="w-4 h-4 text-brand-600" />
        </div>
      </div>
      
      <div className="grid grid-cols-2 gap-3 mb-4">
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="bg-white p-3 rounded-2xl shadow-sm border border-neutral-100">
          <p className="text-xs text-neutral-500 mb-1">Total Birds</p>
          <p className="text-xl font-bold text-brand-600">1,248</p>
        </motion.div>
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }} className="bg-white p-3 rounded-2xl shadow-sm border border-neutral-100">
          <p className="text-xs text-neutral-500 mb-1">Health Rate</p>
          <p className="text-xl font-bold text-green-500">87%</p>
        </motion.div>
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 }} className="bg-white p-3 rounded-2xl shadow-sm border border-neutral-100">
          <p className="text-xs text-neutral-500 mb-1">Eggs Today</p>
          <p className="text-xl font-bold text-orange-500">2,340</p>
        </motion.div>
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }} className="bg-white p-3 rounded-2xl shadow-sm border border-neutral-100">
          <p className="text-xs text-neutral-500 mb-1">Revenue</p>
          <p className="text-sm font-bold text-neutral-800">UGX 1.85M</p>
        </motion.div>
      </div>

      <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.6 }} className="mt-2 bg-brand-600 p-4 rounded-2xl text-white shadow-md">
        <p className="text-xs text-brand-100 mb-1">Profit Trend</p>
        <div className="flex items-end gap-2">
          <p className="text-2xl font-bold">+14%</p>
          <p className="text-xs text-brand-200 pb-1">this month</p>
        </div>
      </motion.div>
    </div>
  );
}

function InventoryMock() {
  return (
    <div className="p-4 flex flex-col h-full bg-neutral-50 pt-8">
      <h2 className="text-lg font-bold text-neutral-800 mb-4">Active Flocks</h2>
      
      <div className="space-y-3">
        <motion.div initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="bg-white p-4 rounded-2xl shadow-sm border border-neutral-100">
          <div className="flex justify-between items-center mb-2">
            <h3 className="font-bold text-neutral-800">Layer Birds</h3>
            <span className="bg-green-100 text-green-700 text-[10px] font-bold px-2 py-1 rounded-full">GOOD</span>
          </div>
          <p className="text-sm text-neutral-500 mb-2">650 birds • 28 weeks old</p>
          <div className="w-full bg-neutral-100 rounded-full h-1.5 mt-2">
            <motion.div initial={{ width: 0 }} animate={{ width: "80%" }} transition={{ delay: 0.5, duration: 1 }} className="bg-brand-500 h-1.5 rounded-full" />
          </div>
        </motion.div>

        <motion.div initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 }} className="bg-white p-4 rounded-2xl shadow-sm border border-neutral-100">
          <div className="flex justify-between items-center mb-2">
            <h3 className="font-bold text-neutral-800">Broilers</h3>
            <span className="bg-blue-100 text-blue-700 text-[10px] font-bold px-2 py-1 rounded-full">GROWING</span>
          </div>
          <p className="text-sm text-neutral-500 mb-2">598 birds • 6 weeks old</p>
          <div className="w-full bg-neutral-100 rounded-full h-1.5 mt-2">
            <motion.div initial={{ width: 0 }} animate={{ width: "40%" }} transition={{ delay: 0.7, duration: 1 }} className="bg-blue-500 h-1.5 rounded-full" />
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function FeedMock() {
  return (
    <div className="p-4 flex flex-col h-full bg-neutral-50 pt-8">
      <h2 className="text-lg font-bold text-neutral-800 mb-4">Feed Tracker</h2>
      
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2 }} className="bg-white p-5 rounded-2xl shadow-sm border border-neutral-100 mb-4 flex flex-col items-center">
        <div className="w-24 h-24 rounded-full border-4 border-brand-100 flex items-center justify-center mb-2 relative">
          <svg className="absolute inset-0 w-full h-full -rotate-90">
            <motion.circle cx="48" cy="48" r="44" stroke="currentColor" strokeWidth="8" fill="none" className="text-brand-500" initial={{ strokeDasharray: "276", strokeDashoffset: "276" }} animate={{ strokeDashoffset: "100" }} transition={{ delay: 0.5, duration: 1 }} />
          </svg>
          <div className="text-center">
            <p className="text-xl font-bold text-neutral-800">180</p>
            <p className="text-[10px] text-neutral-500">kg used</p>
          </div>
        </div>
        <p className="text-sm font-medium text-neutral-600 mt-2">Today's Consumption</p>
      </motion.div>

      <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }} className="bg-red-50 border border-red-200 p-3 rounded-xl flex items-start gap-3">
        <div className="bg-red-100 p-2 rounded-lg text-red-600">
          <Wheat className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-bold text-red-800">Low Stock Alert</p>
          <p className="text-xs text-red-600">Starter mash below 50kg. Restock soon.</p>
        </div>
      </motion.div>
    </div>
  );
}

function EggMock() {
  return (
    <div className="p-4 flex flex-col h-full bg-neutral-50 pt-8">
      <h2 className="text-lg font-bold text-neutral-800 mb-4">Production & Sales</h2>
      
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="bg-white p-4 rounded-2xl shadow-sm border border-neutral-100 mb-4">
        <div className="flex justify-between items-end mb-4">
          <p className="text-sm text-neutral-500">Collection</p>
          <p className="text-lg font-bold text-brand-600">74 trays</p>
        </div>
        
        {/* Simple Bar Chart */}
        <div className="flex items-end justify-between h-20 gap-1 mt-2">
          {[40, 55, 60, 45, 70, 65, 85].map((h, i) => (
            <div key={i} className="w-full flex flex-col items-center gap-1">
              <motion.div 
                className="w-full bg-brand-400 rounded-t-sm"
                initial={{ height: 0 }}
                animate={{ height: `${h}%` }}
                transition={{ delay: 0.3 + i * 0.1, duration: 0.5 }}
              />
            </div>
          ))}
        </div>
      </motion.div>

      <div className="space-y-2">
        <p className="text-xs font-bold text-neutral-400 uppercase tracking-wider">Recent Sales</p>
        {[
          { buyer: "Kato Supermarket", amount: "UGX 450,000", trays: 45 },
          { buyer: "Mirembe Hotel", amount: "UGX 200,000", trays: 20 }
        ].map((sale, i) => (
          <motion.div key={i} initial={{ x: 20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.6 + i * 0.2 }} className="bg-white p-3 rounded-xl shadow-sm border border-neutral-100 flex justify-between items-center">
            <div>
              <p className="text-sm font-bold text-neutral-800">{sale.buyer}</p>
              <p className="text-xs text-neutral-500">{sale.trays} trays</p>
            </div>
            <p className="text-sm font-bold text-green-600">{sale.amount}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function HealthMock() {
  return (
    <div className="p-4 flex flex-col h-full bg-neutral-50 pt-8">
      <h2 className="text-lg font-bold text-neutral-800 mb-4">Health Status</h2>
      
      <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }} className="bg-green-50 p-4 rounded-2xl border border-green-200 mb-4 flex items-center gap-3">
        <div className="bg-green-500 text-white p-2 rounded-full">
          <Stethoscope className="w-5 h-5" />
        </div>
        <div>
          <p className="font-bold text-green-800">All Flocks Healthy</p>
          <p className="text-xs text-green-600">No disease outbreaks detected</p>
        </div>
      </motion.div>

      <h3 className="text-sm font-bold text-neutral-800 mb-2 mt-4">Vaccination Schedule</h3>
      <div className="space-y-3">
        {[
          { name: "Newcastle Disease", flock: "Broilers (Wk 2)", status: "done" },
          { name: "Fowl Pox", flock: "Layers (Wk 8)", status: "pending", days: "2 days left" }
        ].map((vax, i) => (
          <motion.div key={i} initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.4 + i * 0.2 }} className="bg-white p-3 rounded-xl shadow-sm border border-neutral-100 flex items-center gap-3">
            <div className={`w-4 h-4 rounded-full flex-shrink-0 ${vax.status === 'done' ? 'bg-green-500' : 'bg-orange-400 border-2 border-orange-200'}`} />
            <div className="flex-1">
              <p className="text-sm font-bold text-neutral-800">{vax.name}</p>
              <p className="text-xs text-neutral-500">{vax.flock}</p>
            </div>
            {vax.status === 'pending' && <span className="text-xs font-bold text-orange-500 bg-orange-50 px-2 py-1 rounded-md">{vax.days}</span>}
            {vax.status === 'done' && <span className="text-xs font-bold text-green-500 bg-green-50 px-2 py-1 rounded-md">Done</span>}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function ProfitMock() {
  return (
    <div className="p-4 flex flex-col h-full bg-neutral-50 pt-8">
      <h2 className="text-lg font-bold text-neutral-800 mb-2">Financial Report</h2>
      <p className="text-xs text-neutral-500 mb-4">Last 30 Days</p>
      
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2 }} className="bg-brand-600 p-5 rounded-3xl text-white shadow-lg shadow-brand-500/30 mb-6">
        <p className="text-brand-100 text-sm mb-1">Net Profit</p>
        <p className="text-2xl font-black mb-4">UGX 2,450,000</p>
        
        <div className="flex justify-between text-xs border-t border-brand-500 pt-3">
          <div>
            <p className="text-brand-200">Previous</p>
            <p className="font-bold">UGX 850,000</p>
          </div>
          <div className="text-right">
            <p className="text-brand-200">Growth</p>
            <p className="font-bold text-brand-100 flex items-center gap-1 justify-end"><TrendingUp className="w-3 h-3"/> +188%</p>
          </div>
        </div>
      </motion.div>

      {/* Line chart mock */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-neutral-100 flex-1 relative">
         <p className="text-xs font-bold text-neutral-400 uppercase mb-2">Profit Trend</p>
         <div className="absolute bottom-4 left-4 right-4 h-24">
            <svg className="w-full h-full" preserveAspectRatio="none" viewBox="0 0 100 100">
              <motion.path 
                d="M0,80 Q20,70 40,60 T70,30 T100,10" 
                fill="none" 
                stroke="#22c55e" 
                strokeWidth="4"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ delay: 0.5, duration: 1.5, ease: "easeOut" }}
              />
              <motion.path 
                d="M0,80 Q20,70 40,60 T70,30 T100,10 L100,100 L0,100 Z" 
                fill="url(#grad)" 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.5, duration: 0.5 }}
              />
              <defs>
                <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#22c55e" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
                </linearGradient>
              </defs>
            </svg>
         </div>
      </div>
    </div>
  );
}
