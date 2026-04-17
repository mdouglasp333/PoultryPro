import { motion } from 'framer-motion';

export default function Scene2({ currentScene }: { currentScene: number }) {
  const containerParams = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1, delayChildren: 0.2 }
    }
  };

  const itemParams = {
    hidden: { opacity: 0, y: 30 },
    show: { opacity: 1, y: 0, transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] } }
  };

  return (
    <motion.div 
      className="absolute inset-0 w-full h-full overflow-hidden flex bg-[#f5f0e8] text-[#1c1c1c]"
      initial={{ opacity: 0 }} 
      animate={{ opacity: 1 }} 
      exit={{ opacity: 0, scale: 1.03 }} 
      transition={{ duration: 0.5 }}
    >
      {/* Sidebar */}
      <div className="w-[20%] h-full bg-[#1a5c38] text-white p-6 flex flex-col relative overflow-hidden">
        <motion.div 
          className="absolute -top-20 -left-20 w-64 h-64 bg-[#2d9e7a]/20 rounded-full blur-3xl"
          animate={{ y: [0, 40, 0] }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        />
        <h2 className="text-2xl font-bold mb-10 z-10" style={{ fontFamily: 'var(--font-display)' }}>PoultryPro</h2>
        <nav className="flex flex-col gap-4 z-10">
          {['Home', 'Daily Records', 'Egg Sales', 'Bird Sales', 'Reports'].map((item, i) => (
            <div key={item} className={`px-4 py-3 rounded-lg ${i === 0 ? 'bg-white/10 font-medium' : 'text-white/70 hover:bg-white/5'}`}>
              {i === 0 && '✓ '}{item}
            </div>
          ))}
        </nav>
      </div>

      {/* Main Content */}
      <motion.div 
        className="w-[80%] h-full p-12 flex flex-col overflow-hidden"
        variants={containerParams}
        initial="hidden"
        animate="show"
      >
        <motion.h1 variants={itemParams} className="text-4xl font-bold mb-8" style={{ fontFamily: 'var(--font-display)' }}>
          Good morning, Admin
        </motion.h1>

        {/* Flock Card */}
        <motion.div variants={itemParams} className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mb-6">
          <h3 className="text-lg font-bold mb-1">Sunrise Layers Farm</h3>
          <p className="text-gray-500 mb-4">2,000 birds · Week 24 · Layer Phase</p>
          <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
            <motion.div 
              className="bg-[#2d9e7a] h-full"
              initial={{ width: 0 }}
              animate={{ width: '45%' }}
              transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1], delay: 0.6 }}
            />
          </div>
        </motion.div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-6 mb-8">
          {[
            { title: 'Feed Today', val: '85 kg', color: 'border-blue-200', icon: '🌾' },
            { title: 'Eggs Collected', val: '1,450', color: 'border-orange-200', icon: '🥚' },
            { title: 'Mortality', val: '2', color: 'border-red-200', icon: '⚠️' },
            { title: 'Revenue', val: 'UGX 4.2M', color: 'border-green-200', icon: '💰' },
          ].map((stat, i) => (
            <motion.div key={i} variants={itemParams} className={`bg-white rounded-xl shadow-sm border-t-4 ${stat.color} p-5`}>
              <div className="text-2xl mb-2">{stat.icon}</div>
              <div className="text-sm text-gray-500 font-medium">{stat.title}</div>
              <div className="text-2xl font-bold mt-1">{stat.val}</div>
            </motion.div>
          ))}
        </div>

        {/* Chart area */}
        <motion.div variants={itemParams} className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 flex-1 flex flex-col">
          <h3 className="text-lg font-bold mb-6">Weekly Egg Production</h3>
          <div className="flex-1 flex items-end gap-4">
            {[40, 60, 55, 70, 85, 80, 95].map((h, i) => (
              <div key={i} className="flex-1 flex flex-col justify-end items-center gap-2 h-full">
                <motion.div 
                  className="w-full bg-gradient-to-t from-[#1a5c38] to-[#2d9e7a] rounded-t-sm"
                  initial={{ height: 0 }}
                  animate={{ height: `${h}%` }}
                  transition={{ duration: 1, ease: [0.16, 1, 0.3, 1], delay: 1 + i * 0.05 }}
                />
                <div className="text-xs text-gray-400">Day {i+1}</div>
              </div>
            ))}
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
