import React, { useState, useEffect, Suspense, lazy } from 'react';
import Dashboard from './Dashboard';

const EvaluxSplashIntro = lazy(() => import('./components/EvaluxSplashIntro'));
const LoadingScreen = lazy(() => import('./components/LoadingScreen'));

// Safe in-memory fallback if localStorage is blocked in private/restricted mode
let memoryIntroSeen = false;

export function isIntroAlreadySeen() {
  try {
    if (typeof window === 'undefined') return true;
    const stored = localStorage.getItem('evalux_intro_seen');
    return stored === 'true' || memoryIntroSeen;
  } catch {
    return memoryIntroSeen;
  }
}

export function setIntroAsSeen() {
  memoryIntroSeen = true;
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem('evalux_intro_seen', 'true');
    }
  } catch {
    // Fail-safe in-memory
  }
}

export default function App() {
  // Initial app boot: zero artificial blocking delay for instant FCP/LCP
  const [isHydrating, setIsHydrating] = useState(false);
  const [isExitingLoading, setIsExitingLoading] = useState(false);

  // Synchronous initial check: Render Intro only on first visit (when evalux_intro_seen !== "true")
  const [showSplash, setShowSplash] = useState(() => {
    try {
      if (typeof window === 'undefined') return false;
      const hasAuth = !!(localStorage.getItem('evalux_token') && localStorage.getItem('evalux_user'));
      if (hasAuth) return false; // Directly go to Dashboard if authenticated
    } catch {
      // In private mode or blocked storage, fall through to in-memory check
    }
    return !isIntroAlreadySeen();
  });

  const handleDismissSplash = () => {
    setIntroAsSeen();
    setShowSplash(false);
  };

  return (
    <>
      {/* Liquid Glass SVG Filters — zero dimensions, non-blocking, aria-hidden */}
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        style={{ position: 'absolute', overflow: 'hidden' }}
      >
        {/* Lensing filter: hero surfaces only (Login card, modals, AI drawer)
            scale=14 keeps text legibility behind glass intact.
            Chromium applies it via backdrop-filter:url(#liquid-lens);
            Safari/Firefox silently fall through to the base blur — both look polished. */}
        <filter id="liquid-lens" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="2" seed="7" result="n" />
          <feGaussianBlur in="n" stdDeviation="6" result="nb" />
          <feDisplacementMap in="SourceGraphic" in2="nb" scale="14" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        {/* Decorative rim refraction (very subtle, used on .liquid-rim-overlay) */}
        <filter id="liquid-glass-refract" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>

      {/* Atmospheric Fixed Gradient Canvas Mesh (Non-animated, bright & airy) */}
      <div className="canvas-atmospheric-mesh" aria-hidden="true" />

      {isHydrating && (
        <Suspense fallback={null}>
          <LoadingScreen
            isExiting={isExitingLoading}
            message="Initializing Autonomous Evaluation Engine..."
            subMessage="Calibrating RAG metrics, institutional rubrics and session..."
            onComplete={() => {
              setIsExitingLoading(true);
              setIsHydrating(false);
            }}
          />
        </Suspense>
      )}
      {!isHydrating && showSplash && (
        <Suspense fallback={null}>
          <EvaluxSplashIntro onComplete={handleDismissSplash} />
        </Suspense>
      )}
      <Dashboard onLoginSuccess={setIntroAsSeen} />
    </>
  );
}
