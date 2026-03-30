import React from 'react';
import { motion } from 'framer-motion';

export default function Scene1Problem() {
  return (
    <motion.div 
      className="absolute inset-0 bg-neutral-950 overflow-hidden flex flex-col justify-end pb-24 items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: "-100%" }}
      transition={{ duration: 1, ease: [0.76, 0, 0.24, 1] }}
    >
      <motion.div 
        className="absolute inset-0 z-0"
        initial={{ scale: 1.1, filter: "brightness(0.4)" }}
        animate={{ scale: 1, filter: "brightness(0.6)" }}
        transition={{ duration: 7, ease: "easeOut" }}
      >
        <img 
          src={`${import.meta.env.BASE_URL}images/exhausted_farmer.png`} 
          alt="Exhausted farmer" 
          className="w-full h-full object-cover object-top"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent" />
      </motion.div>

      <div className="relative z-10 w-full px-8 text-center flex flex-col items-center">
        
        {/* Floating paper calculation elements */}
        <div className="absolute -top-64 w-full h-full pointer-events-none">
          {['−UGX 500k', 'Feed ?', 'Mortality 12%', 'Vaccine Overdue'].map((alert, i) => (
            <motion.div
              key={i}
              className="absolute bg-white/10 backdrop-blur-sm border border-red-500/30 text-red-400 font-mono text-sm py-2 px-4 rounded-lg shadow-lg"
              initial={{ opacity: 0, y: 50, x: (i%2===0 ? -40 : 40) }}
              animate={{ opacity: [0, 1, 1, 0], y: -150 }}
              transition={{ delay: 0.5 + i * 1.5, duration: 3, ease: "easeOut" }}
            >
              {alert}
            </motion.div>
          ))}
        </div>

        <motion.p
          className="text-2xl md:text-3xl font-medium text-neutral-300 mb-4"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1, duration: 0.8 }}
        >
          Counting by hand.
        </motion.p>
        
        <motion.p
          className="text-2xl md:text-3xl font-medium text-neutral-300 mb-8"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 2, duration: 0.8 }}
        >
          Missing alerts.
        </motion.p>

        <motion.div
          className="bg-red-600 w-16 h-1 mb-8 rounded-full"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ delay: 3, duration: 0.8 }}
        />

        <motion.h2
          className="text-3xl md:text-4xl font-bold text-white leading-tight"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 3.5, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        >
          One mistake can cost you <br/>
          <motion.span 
            className="text-red-500 font-extrabold text-5xl inline-block mt-2"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 4.2, type: "spring", stiffness: 300 }}
          >
            THOUSANDS
          </motion.span>
        </motion.h2>

      </div>
    </motion.div>
  );
}
