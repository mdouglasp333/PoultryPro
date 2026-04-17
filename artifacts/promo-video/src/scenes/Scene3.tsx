import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';

export default function Scene3({ currentScene }: { currentScene: number }) {
  const [feed, setFeed] = useState(0);
  const [eggs, setEggs] = useState(0);
  const [showToast, setShowToast] = useState(false);

  useEffect(() => {
    const feedInterval = setInterval(() => setFeed(p => Math.min(p + 3, 87)), 40);
    const eggInterval = setInterval(() => setEggs(p => Math.min(p + 45, 1480)), 40);
    
    setTimeout(() => setShowToast(true), 4000);
    
    return () => {
      clearInterval(feedInterval);
      clearInterval(eggInterval);
    };
  }, []);

  const formFields = [
    { label: 'Date', val: '2026-04-17', delay: 0.2 },
    { label: 'Feed consumed (kg)', val: feed, delay: 0.4 },
    { label: 'Eggs collected', val: eggs, delay: 0.6 },
    { label: 'Bird deaths', val: '1', delay: 0.8 },
    { label: 'Water (litres)', val: '240', delay: 1.0 },
  ];

  return (
    <motion.div 
      className="absolute inset-0 w-full h-full overflow-hidden flex bg-[#f5f0e8] text-[#1c1c1c]"
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      exit={{ opacity: 0, scale: 1.03 }} 
      transition={{ duration: 0.5 }}
    >
      <AnimateToast show={showToast} />
      
      {/* Left Form */}
      <div className="w-[45%] h-full bg-white p-12 shadow-xl z-10">
        <motion.h2 
          className="text-3xl font-bold mb-8" style={{ fontFamily: 'var(--font-display)' }}
          initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
        >
          Daily Records
        </motion.h2>
        
        <div className="space-y-5">
          {formFields.map((f, i) => (
            <motion.div 
              key={i}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, delay: f.delay }}
            >
              <label className="block text-sm font-medium text-gray-500 mb-1">{f.label}</label>
              <div className="w-full h-12 bg-gray-50 border border-gray-200 rounded-lg flex items-center px-4 font-semibold text-lg">
                {f.val}
              </div>
            </motion.div>
          ))}
          
          <motion.div 
            className="w-full h-12 bg-[#1a5c38] text-white rounded-lg flex items-center justify-center font-bold text-lg mt-8"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0, scale: showToast ? [1, 0.95, 1] : 1 }}
            transition={{ duration: 0.5, delay: 1.5 }}
          >
            Save Daily Record
          </motion.div>
        </div>
      </div>

      {/* Right Preview */}
      <div className="w-[55%] h-full p-16 flex items-center justify-center relative overflow-hidden">
        <motion.div 
          className="absolute inset-0 opacity-10"
          style={{ background: 'radial-gradient(circle at 50% 50%, #2d9e7a 0%, transparent 70%)' }}
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ duration: 8, repeat: Infinity }}
        />
        
        <motion.div 
          className="bg-white w-full max-w-md rounded-2xl shadow-xl p-8 relative z-10"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.5 }}
        >
          <div className="text-center mb-8">
            <h3 className="text-xl font-bold text-gray-400 uppercase tracking-widest mb-2">Today at a glance</h3>
            <div className="text-3xl font-bold text-[#1a5c38]">April 17, 2026</div>
          </div>
          
          <div className="space-y-6">
            <div className="flex justify-between items-center border-b border-gray-100 pb-4">
              <span className="text-gray-500 text-lg">Feed Used</span>
              <span className="text-2xl font-bold text-[#2d9e7a]">{feed} kg</span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-100 pb-4">
              <span className="text-gray-500 text-lg">Production</span>
              <span className="text-2xl font-bold text-[#d4a017]">{eggs} eggs</span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-100 pb-4">
              <span className="text-gray-500 text-lg">Efficiency</span>
              <span className="text-2xl font-bold text-blue-500">{eggs > 0 ? ((eggs / 2000) * 100).toFixed(1) : 0}%</span>
            </div>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}

function AnimateToast({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <motion.div 
      className="absolute top-8 left-1/2 -translate-x-1/2 bg-[#2d9e7a] text-white px-6 py-3 rounded-full shadow-lg font-medium z-50 flex items-center gap-2"
      initial={{ opacity: 0, y: -50 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
    >
      ✓ Daily record saved for April 17
    </motion.div>
  );
}
