import React from 'react';
import { motion } from 'framer-motion';

export default function Scene2Reveal() {
  return (
    <motion.div 
      className="absolute inset-0 bg-brand-900 overflow-hidden flex flex-col items-center justify-center"
      initial={{ opacity: 0, y: "100%" }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 1.1 }}
      transition={{ duration: 1, ease: [0.76, 0, 0.24, 1] }}
    >
      <motion.div 
        className="absolute inset-0 z-0"
        initial={{ scale: 1.2, y: 50 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ duration: 7, ease: "easeOut" }}
      >
        <img 
          src={`${import.meta.env.BASE_URL}images/sunrise_farm.png`} 
          alt="Sunrise farm" 
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-brand-900/80 via-brand-800/40 to-brand-900/90" />
      </motion.div>

      {/* Sun glow effect */}
      <motion.div 
        className="absolute top-1/4 w-64 h-64 bg-yellow-500/30 rounded-full blur-[100px] z-0"
        initial={{ opacity: 0, scale: 0.5 }}
        animate={{ opacity: 1, scale: 1.5 }}
        transition={{ delay: 1, duration: 4, ease: "easeOut" }}
      />

      <div className="relative z-10 flex flex-col items-center w-full px-8">
        <motion.div
          className="w-32 h-32 bg-white rounded-3xl p-4 shadow-2xl shadow-brand-500/20 mb-8 flex items-center justify-center relative overflow-hidden"
          initial={{ opacity: 0, scale: 0.5, rotate: -20, y: 50 }}
          animate={{ opacity: 1, scale: 1, rotate: 0, y: 0 }}
          transition={{ delay: 1.5, type: "spring", stiffness: 200, damping: 20 }}
        >
          <img src={`${import.meta.env.BASE_URL}images/logo.png`} alt="PoultryPro Logo" className="w-full h-full object-contain relative z-10" />
          <motion.div 
            className="absolute inset-0 bg-gradient-to-tr from-brand-100 to-transparent z-0"
            animate={{ rotate: 360 }}
            transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
          />
        </motion.div>

        <motion.div className="overflow-hidden mb-4">
          <motion.h2 
            className="text-4xl md:text-5xl font-extrabold text-white tracking-tight"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            transition={{ delay: 2, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            PoultryPro
          </motion.h2>
        </motion.div>

        <motion.div
          className="h-px w-24 bg-brand-400 mb-6"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ delay: 2.5, duration: 0.8 }}
        />

        <motion.p
          className="text-xl md:text-2xl text-brand-50 text-center font-medium max-w-xs leading-relaxed"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 3, duration: 0.8 }}
        >
          Your Smart Poultry Farm Command Center
        </motion.p>
      </div>
    </motion.div>
  );
}
