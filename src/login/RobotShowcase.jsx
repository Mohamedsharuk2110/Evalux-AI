import React, { useEffect, useRef, useState } from 'react';
import { Cpu, Award, ShieldCheck, Sparkles } from 'lucide-react';

/**
 * RobotShowcase
 * Executive 3D AI Robot stage showcasing the EvaluX AI Autonomous Agent (/evalux-robot.png).
 *
 * Features:
 * - Ambient Optical Halo: Soft cyan-to-cobalt radial gradient glow
 * - GPU-Accelerated 60fps Levitation: 6s organic float with synchronized ground shadow
 * - Interactive Cursor Parallax: Eased lerp tracking (max 14px shift, disabled on reduced motion)
 * - Orbiting Liquid Glass Telemetry Pills: Clean enterprise badges with Lucide icons (no emojis)
 * - Architectural Brand Caption: Crisp typography anchoring the robot's intelligence capabilities
 */
export default function RobotShowcase() {
  const containerRef = useRef(null);
  const [isReducedMotion, setIsReducedMotion] = useState(false);
  const pointerPos = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });
  const rafId = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setIsReducedMotion(mediaQuery.matches);

    const handleMotionChange = (e) => setIsReducedMotion(e.matches);
    mediaQuery.addEventListener?.('change', handleMotionChange);

    // Subtle pointer parallax tracking
    const handlePointerMove = (e) => {
      if (mediaQuery.matches) return;
      const width = window.innerWidth;
      const height = window.innerHeight;
      const nx = (e.clientX - width / 2) / (width / 2);
      const ny = (e.clientY - height / 2) / (height / 2);
      pointerPos.current.targetX = nx * 14;
      pointerPos.current.targetY = ny * 14;
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const animateParallax = () => {
      const { targetX, targetY, x, y } = pointerPos.current;
      pointerPos.current.x += (targetX - x) * 0.08;
      pointerPos.current.y += (targetY - y) * 0.08;

      if (containerRef.current) {
        containerRef.current.style.setProperty(
          '--robot-px',
          `${pointerPos.current.x.toFixed(2)}px`
        );
        containerRef.current.style.setProperty(
          '--robot-py',
          `${pointerPos.current.y.toFixed(2)}px`
        );
      }

      rafId.current = requestAnimationFrame(animateParallax);
    };

    rafId.current = requestAnimationFrame(animateParallax);

    return () => {
      mediaQuery.removeEventListener?.('change', handleMotionChange);
      window.removeEventListener('pointermove', handlePointerMove);
      if (rafId.current) cancelAnimationFrame(rafId.current);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-[560px] flex flex-col items-center justify-center select-none"
    >
      {/* Floating Robot Core Stage with Eased Parallax */}
      <div
        className="relative w-full flex items-center justify-center"
        style={{
          transform: isReducedMotion
            ? 'none'
            : 'translate3d(var(--robot-px, 0px), var(--robot-py, 0px), 0)',
          transition: isReducedMotion ? 'none' : 'transform 0.15s ease-out',
        }}
      >
        {/* Living Levitation Wrapper (6s loop) */}
        <div className="relative lg-robot-levitate flex flex-col items-center">
          {/* Main 3D Robot Image (LCP Element Optimized) */}
          <img
            src="/evalux-robot.webp"
            alt="EvaluX AI Autonomous Evaluation Agent"
            width="460"
            height="343"
            className="w-full max-w-[420px] lg:max-w-[460px] xl:max-w-[490px] h-auto object-contain drop-shadow-[0_18px_34px_rgba(15,23,42,0.24)] drop-shadow-[0_0_24px_rgba(34,211,238,0.16)]"
            loading="eager"
            fetchPriority="high"
            decoding="sync"
          />

          {/* Orbiting Telemetry Pill 1: Top-Right (Outer Edge, Never Blocking Face) */}
          <div className="absolute top-12 -right-4 sm:top-14 sm:-right-8 lg:top-16 lg:-right-6 lg-robot-pill lg-pill-orbit-1 hidden sm:flex rounded-full overflow-hidden">
            <span className="lg-badge-backing" aria-hidden="true" />
            <div
              className="relative z-10 flex items-center gap-2.5 px-4 py-2 rounded-full"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                backdropFilter: 'blur(20px) saturate(180%)',
                WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                boxShadow:
                  '0 12px 32px -4px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
              }}
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
              </span>
              <div className="flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-xs font-semibold text-white/95 tracking-wide">
                  Autonomous RAG Engine
                </span>
              </div>
            </div>
          </div>

          {/* Orbiting Telemetry Pill 2: Lower-Left (Near Torso / Arm Edge) */}
          <div className="absolute bottom-28 -left-6 sm:bottom-32 sm:-left-10 lg:bottom-36 lg:-left-8 lg-robot-pill lg-pill-orbit-2 hidden sm:flex rounded-full overflow-hidden">
            <span className="lg-badge-backing" aria-hidden="true" />
            <div
              className="relative z-10 flex items-center gap-2 px-3.5 py-1.5 rounded-full"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                backdropFilter: 'blur(20px) saturate(180%)',
                WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                boxShadow:
                  '0 12px 32px -4px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
              }}
            >
              <Award className="w-3.5 h-3.5 text-indigo-400" />
              <span className="text-xs font-semibold text-white/90 tracking-wide">
                12-Rubric ABL Precision
              </span>
            </div>
          </div>

          {/* Orbiting Telemetry Pill 3: Bottom-Right (Lower Edge) */}
          <div className="absolute bottom-10 -right-4 sm:bottom-12 sm:-right-8 lg:bottom-12 lg:-right-6 lg-robot-pill lg-pill-orbit-3 hidden sm:flex rounded-full overflow-hidden">
            <span className="lg-badge-backing" aria-hidden="true" />
            <div
              className="relative z-10 flex items-center gap-2 px-3.5 py-1.5 rounded-full"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                backdropFilter: 'blur(20px) saturate(180%)',
                WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                boxShadow:
                  '0 12px 32px -4px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.35)',
              }}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
              <span className="text-xs font-semibold text-white/90 tracking-wide">
                Human-in-the-Loop Verification
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Synchronized Ambient Ground Shadow */}
      <div
        className="w-[280px] lg:w-[320px] h-6 -mt-3 rounded-[100%] bg-slate-900/20 blur-lg lg-robot-shadow"
        aria-hidden="true"
      />

      {/* 4. Subtle Brand Anchor Caption Below Stage (Localized Solid Dark-Blue Backing) */}
      <div className="text-center mt-6 lg:mt-8 space-y-1.5 max-w-[440px] px-5 py-3.5 rounded-2xl bg-[#0a1329] border border-white/10 shadow-[0_12px_28px_-8px_rgba(15,23,42,0.22)]">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/40 border border-cyan-500/20 text-cyan-300 text-[11px] font-bold tracking-wider uppercase mb-1">
          <Sparkles className="w-3 h-3 text-cyan-400" />
          <span>Intelligent Academic Evaluation</span>
        </div>
        <p className="text-xs text-white/60 font-medium leading-relaxed">
          Real-time rubric grading, continuous assessment analytics & verifiable evaluation telemetry.
        </p>
      </div>
    </div>
  );
}
