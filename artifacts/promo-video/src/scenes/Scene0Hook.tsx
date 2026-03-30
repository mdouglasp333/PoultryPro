import React from 'react';
import { motion } from 'framer-motion';

export default function Scene0Hook() {
  return (
    <motion.div 
      className="absolute inset-0 bg-neutral-900 overflow-hidden flex flex-col justify-center items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
      transition={{ duration: 0.8 }}
    >
      {/* Background Image */}
      <motion.div 
        className="absolute inset-0 z-0"
        initial={{ scale: 1.2, filter: "brightness(0.5) contrast(1.2)" }}
        animate={{ scale: 1 }}
        transition={{ duration: 8, ease: "linear" }}
      >
        <img 
          src={`${import.meta.env.BASE_URL}images/stressed_farmer.png`} 
          alt="Stressed farmer" 
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/50" />
      </motion.div>

      {/* Floating abstract elements for chaos */}
      <motion.div 
        className="absolute top-1/4 -left-10 w-40 h-40 bg-red-600/20 blur-3xl rounded-full z-0"
        animate={{ x: [0, 50, -20, 0], y: [0, -30, 40, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />

      <div className="relative z-10 w-full px-8 text-center flex flex-col items-center">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="bg-red-600/90 text-white text-xs font-bold uppercase tracking-widest py-2 px-4 rounded-full mb-6 backdrop-blur-md border border-red-500/50"
        >
          Daily Struggle
        </motion.div>

        <motion.h1 
          className="text-4xl md:text-5xl font-extrabold text-white leading-tight uppercase tracking-tight"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.2, duration: 0.8 }}
        >
          <motion.span className="block" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.5 }}>Tired of</motion.span>
          <motion.span className="block text-red-500 text-5xl md:text-6xl mt-2 mb-2" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 2, type: "spring" }}>CHAOS</motion.span>
          <motion.span className="block" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 2.5 }}>on your farm?</motion.span>
        </motion.h1>

        {/* Quick flashes of chaos overlay text to mimic the montage */}
        <motion.div 
          className="absolute inset-0 pointer-events-none flex items-center justify-center"
          initial={{ opacity: 0 }}
        >
          {['Lost Birds', 'Low Eggs', 'Empty Feed', 'Wasted Time'].map((text, i) => (
            <motion.div
              key={i}
              className="absolute text-white/20 font-black text-6xl uppercase tracking-tighter whitespace-nowrap transform -rotate-12"
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ 
                opacity: [0, 1, 0], 
                scale: [0.5, 1.2, 1.5],
                y: [0, -50]
              }}
              transition={{ 
                delay: 4 + i * 0.8, 
                duration: 0.6, 
                ease: "easeOut"
              }}
            >
              {text}
            </motion.div>
          ))}
        </motion.div>
      </div>
    </motion.div>
  );
}
