import React, { useState, useEffect, Suspense, lazy } from 'react';
import Dashboard from './Dashboard';

const EvaluxSplashIntro = lazy(() => import('./components/EvaluxSplashIntro'));
const LoadingScreen = lazy(() => import('./components/LoadingScreen'));

// Safe in-memory fallback if localStorage is blocked in private/restricted mode
let memoryIntroSeen = false;

export function isIntroAlreadySeen(): boolean {
  try {
    if (typeof window === 'undefined') return true;
    const stored = localStorage.getItem('evalux_intro_seen');
    return stored === 'true' || memoryIntroSeen;
  } catch {
    return memoryIntroSeen;
  }
}

export function setIntroAsSeen(): void {
  memoryIntroSeen = true;
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem('evalux_intro_seen', 'true');
    }
  } catch {
    // Fail-safe in-memory
  }
}

export default function App(): JSX.Element {
  // Initial app boot: zero artificial blocking delay for instant FCP/LCP
  const [isHydrating, setIsHydrating] = useState<boolean>(false);
  const [isExitingLoading, setIsExitingLoading] = useState<boolean>(false);

  // Synchronous initial check: Render Intro only on first visit (when evalux_intro_seen !== "true")
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined') return false;
      const hasAuth = !!(localStorage.getItem('evalux_token') && localStorage.getItem('evalux_user'));
      if (hasAuth) return false;
    } catch {
      // In private mode or blocked storage, fall through to in-memory check
    }
    return !isIntroAlreadySeen();
  });

  const handleDismissSplash = (): void => {
    setIntroAsSeen();
    setShowSplash(false);
  };

  // Listen for custom logout event to return cleanly to Welcome screen
  useEffect(() => {
    const handleLogoutEvent = (): void => {
      setShowSplash(true);
    };
    window.addEventListener('evalux_logout', handleLogoutEvent);
    return () => window.removeEventListener('evalux_logout', handleLogoutEvent);
  }, []);

  return (
    <>
      {isHydrating && (
        <Suspense fallback={null}>
          <LoadingScreen
            isExiting={isExitingLoading}
            message="Initializing Autonomous Evaluation Engine..."
            subMessage="Calibrating RAG metrics, institutional rubrics & session..."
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
      <Dashboard />
    </>
  );
}
