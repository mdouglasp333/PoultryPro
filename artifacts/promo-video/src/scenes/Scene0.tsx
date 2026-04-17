import { motion } from 'framer-motion';

export default function Scene0({ currentScene }: { currentScene: number }) {
  const bgImage = `${import.meta.env.BASE_URL}images/farm-hero.png`;

  return (
    <motion.div 
      className="absolute inset-0 w-full h-full overflow-hidden flex"
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      exit={{ opacity: 0, scale: 1.03 }} 
      transition={{ duration: 0.5 }}
    >
      <motion.div 
        className="absolute inset-0 w-full h-full bg-cover bg-center"
        style={{ backgroundImage: `url(${bgImage})` }}
        initial={{ scale: 1.1 }}
        animate={{ scale: 1.0 }}
        transition={{ duration: 6, ease: 'linear' }}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#1a5c38]/90 to-[#1a5c38]/30" />
      
      <div className="relative z-10 flex flex-col justify-center pl-20 w-1/2 h-full text-[#f5f0e8]">
        <motion.h1 
          className="text-8xl font-bold leading-none mb-6 drop-shadow-lg"
          style={{ fontFamily: 'var(--font-display)' }}
          initial={{ clipPath: 'polygon(0 0, 0 0, 0 100%, 0% 100%)' }}
          animate={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)' }}
          transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
        >
          PoultryPro
        </motion.h1>
        
        <motion.p 
          className="text-3xl font-light drop-shadow-md mb-8"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.8 }}
        >
          Smart Farm Management for African Poultry Farmers
        </motion.p>
        
        <motion.div 
          className="h-1 bg-[#d4a017]"
          initial={{ width: 0 }}
          animate={{ width: 120 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 1.2 }}
        />
      </div>

      <div className="relative z-10 w-1/2 h-full flex items-center justify-center">
        <motion.div 
          className="bg-white/10 backdrop-blur-md border border-white/20 p-8 rounded-2xl shadow-2xl flex items-center gap-6"
          initial={{ opacity: 0, scale: 0.8, y: 40 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 1.5 }}
        >
          <div className="text-6xl">🐔</div>
          <div>
            <div className="text-4xl font-bold text-white mb-1">2,000+</div>
            <div className="text-xl text-[#f5f0e8]/80">farms tracked</div>
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
