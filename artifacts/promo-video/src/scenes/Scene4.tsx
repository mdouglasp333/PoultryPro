import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';

export default function Scene4({ currentScene }: { currentScene: number }) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const timers = [
      setTimeout(() => setPhase(1), 500),  // Heading
      setTimeout(() => setPhase(2), 1000), // Customer
      setTimeout(() => setPhase(3), 2000), // Eggs
      setTimeout(() => setPhase(4), 3000), // Trays
      setTimeout(() => setPhase(5), 4000), // Price
      setTimeout(() => setPhase(6), 5000), // Total
      setTimeout(() => setPhase(7), 6000), // Paid
      setTimeout(() => setPhase(8), 7000), // Badge
      setTimeout(() => setPhase(9), 8000), // Receipt
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <motion.div 
      className="absolute inset-0 w-full h-full overflow-hidden flex bg-[#1c1c1c] text-white"
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      exit={{ opacity: 0, scale: 1.03 }} 
      transition={{ duration: 0.5 }}
    >
      {/* Left Form */}
      <div className="w-[50%] h-full p-16 flex flex-col justify-center border-r border-white/10">
        <motion.h2 
          className="text-4xl font-bold mb-10 text-[#f5f0e8]" 
          style={{ fontFamily: 'var(--font-display)' }}
          animate={{ opacity: phase >= 1 ? 1 : 0, y: phase >= 1 ? 0 : 20 }}
        >
          Record Egg Sale
        </motion.h2>

        <div className="space-y-6">
          <motion.div animate={{ opacity: phase >= 2 ? 1 : 0, x: phase >= 2 ? 0 : -20 }}>
            <label className="block text-sm text-gray-400 mb-2">Customer</label>
            <div className="bg-white/10 border border-white/20 h-12 rounded-lg px-4 flex items-center justify-between">
              <span>Nakato Grace</span>
              <span className="text-xs bg-blue-500/20 text-blue-300 px-2 py-1 rounded">Credit: UGX 10,000</span>
            </div>
          </motion.div>

          <div className="flex gap-4">
            <motion.div className="flex-1" animate={{ opacity: phase >= 3 ? 1 : 0, x: phase >= 3 ? 0 : -20 }}>
              <label className="block text-sm text-gray-400 mb-2">Eggs Sold</label>
              <div className="bg-white/10 border border-white/20 h-12 rounded-lg px-4 flex items-center">
                600
              </div>
            </motion.div>
            <motion.div className="flex-1" animate={{ opacity: phase >= 4 ? 1 : 0, x: phase >= 4 ? 0 : -20 }}>
              <label className="block text-sm text-gray-400 mb-2">Trays</label>
              <div className="bg-white/5 border border-white/10 h-12 rounded-lg px-4 flex items-center text-gray-400">
                20.0
              </div>
            </motion.div>
          </div>

          <motion.div animate={{ opacity: phase >= 5 ? 1 : 0, x: phase >= 5 ? 0 : -20 }}>
            <label className="block text-sm text-gray-400 mb-2">Price per Tray</label>
            <div className="bg-white/10 border border-white/20 h-12 rounded-lg px-4 flex items-center">
              UGX 12,000
            </div>
          </motion.div>

          <motion.div 
            className="p-4 bg-[#1a5c38]/40 border border-[#2d9e7a]/30 rounded-lg flex justify-between items-center"
            animate={{ opacity: phase >= 6 ? 1 : 0, scale: phase >= 6 ? 1 : 0.95 }}
          >
            <span className="text-lg">Total Amount</span>
            <span className="text-2xl font-bold text-[#d4a017]">UGX 240,000</span>
          </motion.div>

          <motion.div animate={{ opacity: phase >= 7 ? 1 : 0, x: phase >= 7 ? 0 : -20 }}>
            <label className="block text-sm text-gray-400 mb-2">Amount Paid</label>
            <div className="bg-white/10 border border-white/20 h-12 rounded-lg px-4 flex items-center">
              UGX 250,000
            </div>
          </motion.div>

          <motion.div 
            className="text-center p-3 bg-blue-500/20 text-blue-300 rounded-lg font-medium"
            animate={{ opacity: phase >= 8 ? 1 : 0, y: phase >= 8 ? 0 : 10 }}
          >
            Overpaid — Credit on Account: UGX 10,000
          </motion.div>
        </div>
      </div>

      {/* Right Receipt */}
      <div className="w-[50%] h-full flex items-center justify-center bg-black/40 relative">
        <motion.div 
          className="absolute inset-0 bg-[#d4a017]/10"
          animate={{ opacity: [0.3, 0.5, 0.3] }}
          transition={{ duration: 4, repeat: Infinity }}
        />
        
        <motion.div 
          className="bg-white text-black w-96 rounded-lg p-8 shadow-2xl relative z-10 border-t-8 border-[#1a5c38]"
          animate={phase >= 9 ? { opacity: 1, y: 0, rotate: -2 } : { opacity: 0, y: 50, rotate: 0 }}
          transition={{ type: 'spring', damping: 20 }}
        >
          <div className="text-center mb-6 border-b pb-4">
            <h3 className="text-2xl font-bold" style={{ fontFamily: 'var(--font-display)' }}>PoultryPro</h3>
            <p className="text-sm text-gray-500">Receipt #INV-0042</p>
          </div>
          
          <div className="space-y-3 text-sm mb-6">
            <div className="flex justify-between"><span className="text-gray-500">Date</span><span className="font-medium">17 Apr 2026</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Customer</span><span className="font-medium">Nakato Grace</span></div>
            <div className="flex justify-between"><span className="text-gray-500">Items</span><span className="font-medium">20 Trays (Eggs)</span></div>
          </div>
          
          <div className="border-t border-b py-3 mb-6 space-y-2">
            <div className="flex justify-between font-bold"><span className="text-lg">Total</span><span className="text-lg">UGX 240,000</span></div>
            <div className="flex justify-between text-gray-600"><span>Paid</span><span>UGX 250,000</span></div>
          </div>
          
          <div className="text-center text-blue-600 bg-blue-50 py-2 rounded font-bold">
            Added to Credit: UGX 10,000
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
