import React from 'react';

/**
 * Apple Siri / visionOS-Grade Reactive Live AI Orb
 * GPU-accelerated multi-layered fluid gradient orb with specular glass refraction.
 * States:
 *  - 'idle': Smooth harmonic breathing + continuous slow rotating multi-color aura
 *  - 'thinking': High-energy morphing liquid wave rings, rapid orbital shimmer & intense pulse glow
 *  - 'responding': Gentle rhythmic ripple wave reverberation, settling smoothly into idle
 */
export default function AiLiveOrb({
  state = 'idle', // 'idle' | 'thinking' | 'responding'
  size = 'md',    // 'sm' | 'md' | 'lg'
  className = '',
  onClick
}) {
  const sizeMap = {
    sm: 'w-7 h-7',
    md: 'w-11 h-11',
    lg: 'w-20 h-20'
  };

  const orbSizeClass = sizeMap[size] || sizeMap.md;

  return (
    <div
      onClick={onClick}
      className={`relative flex items-center justify-center shrink-0 cursor-pointer select-none transform-gpu will-change-transform ${orbSizeClass} ${className}`}
      aria-label={`EvaluX AI Assistant (${state})`}
    >
      {/* 1. Concentric Wave Rings for Thinking State */}
      {state === 'thinking' && (
        <>
          <div className="absolute inset-0 rounded-full border border-cyan-400/60 animate-orb-wave-rings pointer-events-none" />
          <div
            className="absolute inset-0 rounded-full border border-purple-400/50 animate-orb-wave-rings pointer-events-none"
            style={{ animationDelay: '0.6s' }}
          />
        </>
      )}

      {/* 2. Outer Ambient Radial Glow Bloom */}
      <div
        className={`absolute -inset-2.5 rounded-full blur-md opacity-85 transition-all duration-700 pointer-events-none ${
          state === 'thinking'
            ? 'bg-gradient-to-r from-cyan-400 via-indigo-500 to-fuchsia-500 scale-125 opacity-100'
            : state === 'responding'
            ? 'bg-gradient-to-r from-emerald-400 via-cyan-500 to-indigo-500 scale-110 opacity-90'
            : 'bg-gradient-to-r from-cyan-500/60 via-indigo-500/50 to-purple-600/50 scale-100 opacity-75'
        }`}
      />

      {/* 3. Core Liquid Morphing Mesh Layer */}
      <div
        className={`relative w-full h-full rounded-full overflow-hidden shadow-2xl transition-all duration-500 ${
          state === 'thinking'
            ? 'animate-orb-pulse-fast'
            : state === 'responding'
            ? 'animate-orb-ripple'
            : 'animate-orb-breathe'
        }`}
      >
        {/* Rotating Multi-Color Conic Gradient Core */}
        <div
          className={`absolute -inset-1 rounded-full ${
            state === 'thinking'
              ? 'animate-orb-spin-fast bg-[conic-gradient(at_center,_#06b6d4,_#3b82f6,_#8b5cf6,_#ec4899,_#06b6d4)]'
              : state === 'responding'
              ? 'animate-orb-spin-slow bg-[conic-gradient(at_center,_#10b981,_#06b6d4,_#6366f1,_#10b981)]'
              : 'animate-orb-spin-slow bg-[conic-gradient(at_center,_#06b6d4,_#6366f1,_#a855f7,_#3b82f6,_#06b6d4)]'
          }`}
        />

        {/* Inner Fluid Swirl & Volumetric Light Refraction */}
        <div className="absolute inset-0 bg-gradient-to-tr from-cyan-500/40 via-transparent to-white/30 mix-blend-overlay" />
        <div className="absolute inset-0 bg-radial-at-c from-white/30 via-transparent to-black/35" />

        {/* 4. Specular Curved Glass Refractive Shell */}
        <div
          className="absolute inset-0 rounded-full border border-white/50 pointer-events-none"
          style={{
            boxShadow:
              'inset 0 1.5px 2px rgba(255, 255, 255, 0.75), inset 0 -1.5px 2px rgba(0, 0, 0, 0.45)'
          }}
        />

        {/* Refractive Top Specular Crescent Glint */}
        <div className="absolute top-1 left-2 w-2.5 h-1.5 bg-white/70 rounded-full blur-[0.6px] -rotate-12 pointer-events-none" />
      </div>

      {/* 5. Center Reactive Micro-Sparkle (Idle and Responding) */}
      <div
        className={`absolute w-1.5 h-1.5 rounded-full bg-white/90 shadow-[0_0_8px_#ffffff] pointer-events-none transition-all duration-300 ${
          state === 'thinking' ? 'scale-150 animate-ping' : 'scale-100 opacity-80'
        }`}
      />
    </div>
  );
}
