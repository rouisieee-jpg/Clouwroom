import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Star, Award, Sparkles } from 'lucide-react';

interface StarCelebrationProps {
  visible: boolean;
  activityName: string;
  newStars?: number;
  newlyUnlocked?: { id: number; name: string; description: string }[];
  onClose: () => void;
}

export const StarCelebration: React.FC<StarCelebrationProps> = ({
  visible,
  activityName,
  newStars,
  newlyUnlocked = [],
  onClose,
}) => {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#181528]/50 backdrop-blur-sm p-4"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#181528] p-6 text-center shadow-2xl border border-violet-100 dark:border-violet-800/80"
          >
            <motion.div
              initial={{ rotate: -15, scale: 0.7 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 16 }}
              className="mx-auto w-20 h-20 rounded-3xl bg-gradient-to-br from-violet-100 via-white to-sky-100 dark:from-violet-900/70 dark:via-[#211D35] dark:to-sky-900/60 border border-violet-200 dark:border-violet-700 flex items-center justify-center shadow-sm mb-4"
            >
              <Star className="w-10 h-10 text-violet-600 dark:text-violet-300 fill-amber-300" />
            </motion.div>

            <h3 className="text-xl font-bold text-[#181528] dark:text-white">
              +1 Estrella ganada
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              Completaste <span className="font-semibold text-violet-700 dark:text-violet-300">{activityName}</span> correctamente.
            </p>

            {typeof newStars === 'number' && (
              <div className="mt-4 py-2.5 px-4 rounded-2xl bg-[#F3F0FF] dark:bg-[#211D35] inline-flex items-center gap-2 text-sm font-medium text-violet-900 dark:text-violet-100">
                <Sparkles className="w-4 h-4 text-sky-500" />
                <span>Total permanente:</span>
                <span className="font-mono-num font-bold text-base">{newStars}</span>
              </div>
            )}

            {newlyUnlocked.length > 0 && (
              <div className="mt-4 pt-4 border-t border-violet-100 dark:border-violet-800/60 text-left space-y-2">
                <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                  Logros desbloqueados
                </p>
                {newlyUnlocked.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-start gap-2.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/40 p-2.5"
                  >
                    <Award className="w-4 h-4 text-sky-600 dark:text-sky-300 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-[#181528] dark:text-white">{b.name}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{b.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="mt-6 w-full min-h-[44px] rounded-2xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition-all active:scale-[0.98]"
            >
              Continuar
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
