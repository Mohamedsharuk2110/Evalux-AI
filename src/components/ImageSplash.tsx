import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface ImageSplashProps {
  onComplete: () => void;
  imageSrc?: string;
}

export default function ImageSplash({
  onComplete,
  imageSrc = "/logo.png",
}: ImageSplashProps) {
  const [phase, setPhase] = useState<"animating" | "whiteout" | "exit">("animating");

  const triggerExit = useCallback(() => {
    setPhase("exit");
    setTimeout(() => {
      onComplete();
    }, 500);
  }, [onComplete]);

  useEffect(() => {
    const timerWhiteout = setTimeout(() => {
      setPhase("whiteout");
    }, 1400);

    const timerComplete = setTimeout(() => {
      triggerExit();
    }, 2200);

    return () => {
      clearTimeout(timerWhiteout);
      clearTimeout(timerComplete);
    };
  }, [triggerExit]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#020617] overflow-hidden transition-opacity duration-500 ${
        phase === "exit" ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* Ambient Neon Glow */}
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1.3, opacity: 0.25 }}
        transition={{ duration: 1.2, ease: "easeOut" }}
        className="absolute w-80 h-80 bg-cyan-500 rounded-full blur-3xl -z-10 pointer-events-none"
      />

      {/* Main Logo & Typography Motion */}
      <motion.div
        initial={{ scale: 0.8, opacity: 0, y: 15 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 80, damping: 14, duration: 1.0 }}
        className="relative flex flex-col items-center justify-center p-6"
      >
        <img
          src={imageSrc}
          alt="EVALUX AI"
          className="w-48 h-48 md:w-56 md:h-56 object-contain drop-shadow-[0_0_35px_rgba(0,245,255,0.4)]"
        />
      </motion.div>

      {/* Full-Screen White Flash & Welcome Reveal */}
      <AnimatePresence>
        {phase === "whiteout" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: "easeInOut" }}
            className="absolute inset-0 bg-white flex items-center justify-center z-50"
          >
            <motion.h2
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.1, duration: 0.35 }}
              className="text-3xl md:text-4xl font-extrabold tracking-[0.35em] text-slate-900 uppercase"
            >
              W E L C O M E
            </motion.h2>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Skip Button */}
      <button
        onClick={triggerExit}
        className="absolute bottom-8 right-8 z-50 px-4 py-1.5 text-xs font-semibold text-slate-400 hover:text-white bg-slate-900/70 border border-slate-700/60 rounded-full backdrop-blur-md transition-all hover:bg-slate-800 cursor-pointer"
      >
        Skip Intro ✕
      </button>
    </div>
  );
}
