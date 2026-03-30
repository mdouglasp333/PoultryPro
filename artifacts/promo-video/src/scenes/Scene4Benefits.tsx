import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, TrendingUp } from 'lucide-react';

export default function Scene4Benefits() {
  return (
    <motion.div 
      className="absolute inset-0 bg-neutral-900 overflow-hidden flex flex-col justify-end pb-16 items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.8 }}
    >
      {/* Background 1: Chicken House */}
      <motion.div 
        className="absolute inset-0 z-0"
        initial={{ opacity: 1, scale: 1.1, x: -20 }}
        animate={{ opacity: 0, scale: 1, x: 0 }}
        transition={{ delay: 3, duration: 2, ease: "easeInOut" }}
      >
        <img 
          src={`${import.meta.env.BASE_URL}images/chicken_house.png`} 
          alt="Clean modern poultry house" 
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
      </motion.div>

      {/* Background 2: Happy Farmer */}
      <motion.div 
        className="absolute inset-0 z-0"
        initial={{ opacity: 0, scale: 1.1, x: 20 }}
        animate={{ opacity: 1, scale: 1, x: 0 }}
        transition={{ delay: 3, duration: 2, ease: "easeInOut" }}
      >
        <img 
          src={`${import.meta.env.BASE_URL}images/happy_farmer.png`} 
          alt="Happy farmer using app" 
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
      </motion.div>

      <div className="relative z-10 w-full px-6 flex flex-col">
        
        <motion.div
          className="bg-white/10 backdrop-blur-md border border-white/20 p-5 rounded-3xl mb-4 shadow-xl"
          initial={{ x: -50, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 1, type: "spring", stiffness: 100 }}
        >
          <div className="flex items-center gap-4">
            <div className="bg-brand-500 p-3 rounded-2xl">
              <Clock className="text-white w-6 h-6" />
            </div>
            <div>
              <p className="text-brand-300 text-sm font-bold uppercase tracking-wider">Time Saved</p>
              <p className="text-white text-2xl font-black">15 Hours / Week</p>
            </div>
          </div>
        </motion.div>

        <motion.div
          className="bg-white/10 backdrop-blur-md border border-white/20 p-5 rounded-3xl mb-8 shadow-xl"
          initial={{ x: 50, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 1.5, type: "spring", stiffness: 100 }}
        >
          <div className="flex items-center gap-4">
            <div className="bg-green-500 p-3 rounded-2xl">
              <TrendingUp className="text-white w-6 h-6" />
            </div>
            <div>
              <p className="text-green-300 text-sm font-bold uppercase tracking-wider">Profit Increase</p>
              <p className="text-white text-2xl font-black">Up to 40%</p>
            </div>
          </div>
        </motion.div>

        <motion.div 
          className="flex flex-col gap-2 mb-4"
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 2.5, duration: 0.8 }}
        >
          <h2 className="text-4xl md:text-5xl font-extrabold text-white leading-tight">
            Join the <span className="text-brand-400">smart</span> farmers.
          </h2>
        </motion.div>

      </div>
    </motion.div>
  );
}
