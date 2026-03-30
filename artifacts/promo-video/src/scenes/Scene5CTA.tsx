import React from 'react';
import { motion } from 'framer-motion';

export default function Scene5CTA() {
  return (
    <motion.div 
      className="absolute inset-0 bg-brand-900 overflow-hidden flex flex-col items-center justify-center py-12 px-6 text-center"
      initial={{ opacity: 0, y: "100%" }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 1, ease: [0.76, 0, 0.24, 1] }}
    >
      {/* Background animated circles */}
      <motion.div 
        className="absolute top-0 right-0 w-96 h-96 bg-brand-700 rounded-full blur-[80px] z-0 opacity-50"
        animate={{ scale: [1, 1.2, 1], x: [0, -50, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div 
        className="absolute bottom-0 left-0 w-96 h-96 bg-green-500 rounded-full blur-[100px] z-0 opacity-30"
        animate={{ scale: [1, 1.5, 1], y: [0, -50, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
      />

      <div className="relative z-10 w-full flex flex-col items-center">
        
        <motion.div
          className="w-24 h-24 bg-white rounded-2xl p-3 shadow-2xl mb-6"
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: 0.5, type: "spring", stiffness: 200, damping: 20 }}
        >
          <img src={`${import.meta.env.BASE_URL}images/logo.png`} alt="PoultryPro Logo" className="w-full h-full object-contain" />
        </motion.div>

        <motion.h1 
          className="text-4xl md:text-5xl font-extrabold text-white mb-2"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8, duration: 0.6 }}
        >
          PoultryPro
        </motion.h1>

        <motion.p 
          className="text-xl text-brand-100 font-medium mb-12"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2, duration: 0.6 }}
        >
          Start Free Trial Today
        </motion.p>

        {/* Fake CTA Button */}
        <motion.div
          className="w-full bg-brand-500 text-white text-2xl font-bold py-5 rounded-full shadow-[0_10px_30px_rgba(34,197,94,0.4)] border-2 border-brand-400 relative overflow-hidden"
          initial={{ y: 50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 1.6, type: "spring", stiffness: 200 }}
          whileHover={{ scale: 1.05 }}
        >
          <motion.div 
            className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent -skew-x-12"
            initial={{ x: "-100%" }}
            animate={{ x: "200%" }}
            transition={{ delay: 2.5, duration: 1.5, repeat: Infinity, repeatDelay: 3 }}
          />
          Get It Now
        </motion.div>

        {/* WhatsApp Contact */}
        <motion.div
          className="mt-8 flex flex-col items-center bg-white/10 backdrop-blur-md p-4 rounded-3xl w-full border border-white/20"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 2.2, duration: 0.8 }}
        >
          <p className="text-sm text-brand-200 mb-2 uppercase tracking-widest font-bold">Message us on WhatsApp</p>
          <div className="flex items-center gap-3">
            {/* Fake WhatsApp Icon */}
            <div className="w-8 h-8 bg-green-500 rounded-full flex items-center justify-center">
               <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="bi bi-whatsapp text-white" viewBox="0 0 16 16">
                 <path d="M13.601 2.326A7.854 7.854 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.933 7.933 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.898 7.898 0 0 0 13.6 2.326zM7.994 14.521a6.573 6.573 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.557 6.557 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592zm3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.886-.59-.452-.985-1.009-1.1-1.206-.114-.198-.012-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.729.729 0 0 0-.529.247c-.182.198-.691.677-.691 1.654 0 .977.71 1.916.81 2.049.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232z"/>
               </svg>
            </div>
            <p className="text-white font-bold text-2xl tracking-wide">+256 700 123 456</p>
          </div>
        </motion.div>

      </div>
    </motion.div>
  );
}
