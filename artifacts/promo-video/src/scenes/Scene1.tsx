import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';

export default function Scene1({ currentScene }: { currentScene: number }) {
  const [email, setEmail] = useState('');
  const fullEmail = 'admin@sunriselayers.ug';
  const [showPassword, setShowPassword] = useState(false);
  const [passwordDots, setPasswordDots] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    let i = 0;
    const interval = setInterval(() => {
      if (i < fullEmail.length) {
        setEmail(fullEmail.substring(0, i + 1));
        i++;
      } else {
        clearInterval(interval);
        setTimeout(() => setShowPassword(true), 300);
      }
    }, 50);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (showPassword) {
      let i = 0;
      const interval = setInterval(() => {
        if (i < 8) {
          setPasswordDots(prev => prev + '•');
          i++;
        } else {
          clearInterval(interval);
          setTimeout(() => setIsLoggingIn(true), 500);
        }
      }, 100);
      return () => clearInterval(interval);
    }
  }, [showPassword]);

  return (
    <motion.div 
      className="absolute inset-0 w-full h-full overflow-hidden flex"
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      exit={{ opacity: 0, scale: 1.03 }} 
      transition={{ duration: 0.5 }}
    >
      <div className="w-[40%] h-full bg-[#1c1c1c] flex flex-col justify-center px-16 relative">
        <motion.div 
          className="absolute top-10 left-10 w-64 h-64 bg-[#1a5c38]/20 rounded-full blur-3xl pointer-events-none"
          animate={{ x: [0, 20, 0], y: [0, 30, 0] }}
          transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          initial={{ opacity: 0, x: -30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        >
          <h2 className="text-5xl text-[#f5f0e8] mb-4" style={{ fontFamily: 'var(--font-display)' }}>PoultryPro</h2>
          <p className="text-xl text-[#f5f0e8]/60 font-light flex items-center gap-3">
            <span className="text-[#2d9e7a]">🌿</span> Smart Farm Management
          </p>
        </motion.div>
      </div>
      
      <div className="w-[60%] h-full bg-[#f5f0e8] flex items-center justify-center relative">
        <motion.div 
          className="bg-white w-[500px] rounded-2xl shadow-xl p-10 text-[#1c1c1c]"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
        >
          <h3 className="text-3xl font-bold mb-8 text-center" style={{ fontFamily: 'var(--font-display)' }}>Welcome back</h3>
          
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-500 mb-2">Email Address</label>
              <div className="w-full h-12 px-4 border border-gray-200 rounded-lg flex items-center text-lg">
                {email}<span className="animate-pulse">|</span>
              </div>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-500 mb-2">Password</label>
              <div className="w-full h-12 px-4 border border-gray-200 rounded-lg flex items-center text-2xl tracking-widest">
                {passwordDots}
              </div>
            </div>
            
            <motion.div 
              className={`w-full h-12 rounded-lg flex items-center justify-center text-white font-medium text-lg mt-4 ${isLoggingIn ? 'bg-[#2d9e7a]' : 'bg-[#1a5c38]'}`}
              animate={isLoggingIn ? { scale: [1, 0.97, 1] } : {}}
              transition={{ duration: 0.3 }}
            >
              {isLoggingIn ? '✓ Logging in...' : 'Sign In'}
            </motion.div>
          </div>
          
          <div className="mt-8 text-center text-sm text-gray-400">
            Secure · Private · Your data stays yours
          </div>
        </motion.div>
      </div>
    </motion.div>
  );
}
