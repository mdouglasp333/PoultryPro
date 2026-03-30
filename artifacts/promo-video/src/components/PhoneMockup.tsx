import React from 'react';
import { motion } from 'framer-motion';

export function PhoneMockup({ children, className = "" }: { children: React.ReactNode, className?: string }) {
  return (
    <motion.div 
      className={`relative w-[70%] max-w-[300px] aspect-[9/19] bg-white rounded-[2.5rem] p-2 shadow-2xl shadow-black/50 border-[4px] border-neutral-800 ${className}`}
      initial={{ y: 100, opacity: 0, rotateX: 20 }}
      animate={{ y: 0, opacity: 1, rotateX: 0 }}
      exit={{ y: -100, opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
    >
      {/* Notch */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[40%] h-6 bg-neutral-800 rounded-b-2xl z-20"></div>
      
      {/* Screen */}
      <div className="relative w-full h-full bg-neutral-50 rounded-[2rem] overflow-hidden">
        {children}
      </div>
    </motion.div>
  );
}
