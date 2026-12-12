import React, { useEffect, useState } from 'react';
import { Sparkles, ShieldCheck } from 'lucide-react';

export interface LoadingScreenProps {
  isExiting?: boolean;
  message?: string;
  subMessage?: string;
  onComplete?: () => void;
  maxTimeoutMs?: number;
}

/**
 * Apple-Grade Liquid Glass Loading Screen (TypeScript Edition)
 * Handles seamless initial boot, session hydration, and smooth GPU-accelerated exit.
 */
export default function LoadingScreen({
  isExiting = false,
  message = "Initializing Autonomous Evaluation Engine...",
  subMessage = "Calibrating RAG metrics, institutional rubrics & session...",
  onComplete,
  maxTimeoutMs = 2500
}: LoadingScreenProps): JSX.Element {
  const [progress, setProgress] = useState<number>(15);
  const [internalExiting, setInternalExiting] = useState<boolean>(isExiting);

  // Synchronize exit state
  useEffect(() => {
    if (isExiting) {
      setInternalExiting(true);
    }
  }, [isExiting]);

  // Smooth simulated progress with fluid easing
  useEffect(() => {
    const timer1 = setTimeout(() => setProgress(45), 180);
    const timer2 = setTimeout(() => setProgress(78), 450);
    const timer3 = setTimeout(() => setProgress(96), 750);

    // Fail-safe timeout: never trap user in infinite loading loop
    const fallbackTimer = setTimeout(() => {
      setProgress(100);
      setInternalExiting(true);
      if (typeof onComplete === 'function') {
        onComplete();
      }
    }, maxTimeoutMs);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      clearTimeout(fallbackTimer);
    };
  }, [maxTimeoutMs, onComplete]);

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden bg-[#070A12]/80 backdrop-blur-2xl backdrop-saturate-[180%] select-none transition-all duration-[350ms] ${
        internalExiting
          ? 'opacity-0 scale-[1.02] pointer-events-none'
          : 'opacity-100 scale-100 pointer-events-auto'
      }`}
      style={{
        transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
        transform: internalExiting ? 'scale(1.02) translateZ(0)' : 'scale(1) translateZ(0)',
        willChange: 'opacity, transform'
      }}
      aria-live="polite"
      aria-busy={!internalExiting}
    >
      {/* Dynamic Ambient Fluid Floating Light Blobs */}
      <div className="absolute w-[26rem] h-[26rem] bg-cyan-500/20 rounded-full blur-[110px] -top-14 -left-14 animate-float-orb-1 pointer-events-none" />
      <div className="absolute w-[30rem] h-[30rem] bg-indigo-600/25 rounded-full blur-[130px] -bottom-16 -right-16 animate-float-orb-2 pointer-events-none" />
      <div className="absolute w-[22rem] h-[22rem] bg-purple-500/18 rounded-full blur-[100px] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-float-orb-3 pointer-events-none" />

      {/* Central Liquid Glass Emblem & Progress Card */}
      <div className="relative z-10 w-full max-w-sm mx-4 p-8 bg-[#14161E]/70 backdrop-blur-3xl border border-white/14 rounded-[2.5rem] shadow-[0_24px_64px_rgba(0,0,0,0.55),inset_0_1px_1.5px_rgba(255,255,255,0.25),inset_0_-1px_1px_rgba(0,0,0,0.4)] flex flex-col items-center text-center overflow-hidden">
        
        {/* Specular Edge Shimmer */}
        <div className="absolute inset-0 bg-gradient-to-br from-white/12 via-transparent to-cyan-500/10 pointer-events-none" />
        <div className="liquid-shimmer-sheen absolute inset-0 pointer-events-none opacity-40" />

        {/* Minimal Emblem with Specular Shimmer & Pulse Glow Ring */}
        <div className="relative mb-6">
          <div className="absolute -inset-2.5 rounded-3xl bg-gradient-to-r from-cyan-500/30 to-indigo-500/30 blur-md animate-pulse-ring" />
          <div className="relative w-20 h-20 rounded-2xl p-1 bg-white/5 border border-white/20 shadow-[0_8px_32px_rgba(6,182,212,0.3),inset_0_1px_1.5px_rgba(255,255,255,0.4)] flex items-center justify-center overflow-hidden">
            <img
              src="/evalux-final-logo.webp"
              alt="EVALUX AI"
              width="64"
              height="64"
              loading="lazy"
              decoding="async"
              className="w-16 h-16 object-contain rounded-xl drop-shadow-[0_4px_16px_rgba(0,245,255,0.45)]"
            />
          </div>
        </div>

        {/* Brand Typographic Identity */}
        <div className="flex items-center justify-center mb-1">
          <span className="text-2xl font-black tracking-tight text-white">EVALU</span>
          <span className="text-2xl font-black text-cyan-400 drop-shadow-[0_0_12px_rgba(0,245,255,0.8)]">X</span>
          <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300 bg-cyan-950/60 border border-cyan-500/30 rounded-md">
            AI
          </span>
        </div>

        <p className="text-[10px] font-bold tracking-[0.22em] text-slate-400 uppercase mb-6">
          Autonomous ABL Evaluation Engine
        </p>

        {/* Liquid Status Progress Bar */}
        <div className="w-full mb-3">
          <div className="w-full h-1.5 bg-black/40 border border-white/10 rounded-full overflow-hidden p-0.5 shadow-inner">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-indigo-500 to-purple-500 rounded-full transition-all duration-300 shadow-[0_0_12px_rgba(6,182,212,0.6)]"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Status Indicator Label */}
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200 mb-1">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
          <span>{message}</span>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed font-normal">
          {subMessage}
        </p>

        {/* Apple Security Pill Tag */}
        <div className="mt-5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] text-slate-400 font-medium tracking-wide">
          <ShieldCheck className="w-3 h-3 text-cyan-400" />
          <span>Institutional Integrity Verification</span>
        </div>
      </div>
    </div>
  );
}
