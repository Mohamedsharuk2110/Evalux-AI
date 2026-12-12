import React, { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Sparkles, ShieldCheck, Cpu } from "lucide-react";

interface EvaluxSplashIntroProps {
  onComplete: () => void;
}

export default function EvaluxSplashIntro({ onComplete }: EvaluxSplashIntroProps): JSX.Element {
  const [phase, setPhase] = useState<"assemble" | "welcome" | "exit">("assemble");
  const completedRef = useRef(false);

  // Safe idempotent completion to avoid duplicate unmount calls
  const safeComplete = useCallback(() => {
    if (!completedRef.current) {
      completedRef.current = true;
      if (typeof onComplete === 'function') {
        onComplete();
      }
    }
  }, [onComplete]);

  const handleFinish = useCallback(() => {
    setPhase("exit");
    setTimeout(() => {
      safeComplete();
    }, 450);
  }, [safeComplete]);

  // Keyboard shortcut listener (Enter or Space to enter portal)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        handleFinish();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleFinish]);

  useEffect(() => {
    // Transition smoothly from logo assembly to interactive welcome view
    const timerWelcome = setTimeout(() => {
      setPhase("welcome");
    }, 850);

    return () => {
      clearTimeout(timerWelcome);
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#090D16] overflow-hidden select-none transition-all duration-500 ${
        phase === "exit" ? "opacity-0 scale-[1.02] pointer-events-none" : "opacity-100 scale-100"
      }`}
      style={{
        transitionTimingFunction: "cubic-bezier(0.16, 1, 0.3, 1)"
      }}
    >
      {/* High-Fidelity Ambient Fluid Light Orbs */}
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1.25, opacity: 0.28 }}
        transition={{
          type: "spring",
          mass: 0.5,
          stiffness: 60,
          damping: 15,
        }}
        className="absolute w-[36rem] h-[36rem] bg-gradient-to-tr from-cyan-500/40 via-indigo-600/30 to-purple-600/25 rounded-full blur-[120px] -z-10 pointer-events-none"
      />
      <div className="absolute w-80 h-80 bg-cyan-400/15 rounded-full blur-[90px] -top-10 -left-10 animate-pulse pointer-events-none" />
      <div className="absolute w-96 h-96 bg-indigo-500/15 rounded-full blur-[110px] -bottom-10 -right-10 animate-pulse pointer-events-none" />

      {/* Assembly Container with Fluid Motion Physics */}
      <div className="relative z-10 flex flex-col items-center justify-center p-6 text-center max-w-xl mx-auto">
        <motion.div
          initial={{ scale: 0.8, opacity: 0, y: 25 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{
            type: "spring",
            mass: 0.5,
            stiffness: 70,
            damping: 14,
          }}
          className="relative mb-6"
        >
          {/* Refractive Specular Halo */}
          <div className="absolute -inset-2 bg-gradient-to-r from-cyan-500/30 via-indigo-500/30 to-purple-500/30 rounded-3xl blur-md opacity-75" />
          <div className="relative p-2 rounded-3xl bg-white/5 border border-white/20 shadow-[0_12px_40px_rgba(0,180,216,0.25),inset_0_1px_1.5px_rgba(255,255,255,0.4)] backdrop-blur-xl">
            <img
              src="/evalux-final-logo.webp"
              alt="EVALUX AI"
              width="128"
              height="128"
              loading="lazy"
              decoding="async"
              className="w-28 h-28 md:w-32 md:h-32 object-contain drop-shadow-[0_10px_25px_rgba(0,245,255,0.4)]"
            />
          </div>
        </motion.div>

        {/* Dynamic Welcome Typography & Features */}
        <AnimatePresence>
          {phase === "welcome" && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                type: "spring",
                mass: 0.5,
                stiffness: 75,
                damping: 15,
                delay: 0.05
              }}
              className="flex flex-col items-center"
            >
              <div className="flex items-center justify-center gap-2 mb-2">
                <span className="text-3xl md:text-4xl font-black tracking-tight text-white">EVALU</span>
                <span className="text-3xl md:text-4xl font-black text-cyan-400 drop-shadow-[0_0_16px_rgba(0,245,255,0.85)]">X</span>
                <span className="ml-1 px-2 py-0.5 text-xs font-bold text-cyan-300 bg-cyan-950/70 border border-cyan-500/40 rounded-lg shadow-[0_0_12px_rgba(6,182,212,0.4)]">
                  AI
                </span>
              </div>

              <motion.h2
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 }}
                className="text-sm md:text-base font-bold tracking-[0.25em] text-slate-300 uppercase mt-1 mb-2"
              >
                Autonomous ABL Evaluation Platform
              </motion.h2>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.22 }}
                className="text-xs md:text-sm text-slate-400 max-w-md mx-auto leading-relaxed mb-6"
              >
                Ground-truth Activity-Based Learning assessments with strict 60:40 RAG autonomous evaluation and institutional rubric integrity.
              </motion.p>

              {/* Feature Pill Tags */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.28 }}
                className="flex flex-wrap items-center justify-center gap-2 mb-8"
              >
                <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-white/5 border border-white/10 text-cyan-300 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
                  <Cpu className="w-3.5 h-3.5 text-cyan-400" /> 60:40 Continuous Assessment
                </span>
                <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-white/5 border border-white/10 text-indigo-300 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
                  <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" /> Institutional Rubrics
                </span>
                <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-white/5 border border-white/10 text-purple-300 backdrop-blur-md flex items-center gap-1.5 shadow-sm">
                  <Sparkles className="w-3.5 h-3.5 text-purple-400" /> Grounded RAG Assistant
                </span>
              </motion.div>

              {/* Primary Interactive CTA Button (Enter Portal) */}
              <motion.button
                type="button"
                onClick={handleFinish}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ scale: 1.03, y: -2 }}
                whileTap={{ scale: 0.97 }}
                transition={{
                  type: "spring",
                  mass: 0.5,
                  stiffness: 120,
                  damping: 12
                }}
                className="group relative px-8 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 via-indigo-600 to-purple-600 hover:from-cyan-400 hover:via-indigo-500 hover:to-purple-500 text-white font-bold text-sm flex items-center gap-3 cursor-pointer shadow-[0_0_28px_rgba(6,182,212,0.4),inset_0_1px_1.5px_rgba(255,255,255,0.4)] border border-white/20 transition-all duration-300"
              >
                <span>Enter EvaluX Portal</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
              </motion.button>

              <span className="text-[10px] text-slate-500 mt-3 font-mono">
                Press Enter or click to continue
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
