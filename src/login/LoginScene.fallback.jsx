import React from 'react';

/**
 * LoginScene.fallback.jsx
 * Pure CSS radial-gradient 3D satin sphere layer.
 * Rendered when:
 * 1. WebGL is unsupported or crashes in ErrorBoundary.
 * 2. Low-end device (hardwareConcurrency <= 2 or deviceMemory <= 2).
 * 3. prefers-reduced-motion is active.
 * 4. While the 3D WebGL bundle is lazily loading in Suspense.
 */
export default function LoginSceneFallback({ isReducedMotion = false }) {
  return (
    <div
      className="lg-sphere-layer absolute inset-0 z-0 pointer-events-none overflow-hidden"
      aria-hidden="true"
    >
      {/* Sphere 1: Sky-Blue Medium (~220–280px) left, overlapping behind card left edge */}
      <div
        className="lg-pw"
        style={{
          top: '24%',
          left: '6%',
          transform: 'translate3d(calc(var(--mx, 0) * 16px), calc(var(--my, 0) * 16px), 0)',
        }}
      >
        <div
          className={`lg-si lg-s-blue ${isReducedMotion ? '' : 'lg-fa'}`}
          style={{
            width: 'clamp(200px, 20vw, 270px)',
            height: 'clamp(200px, 20vw, 270px)',
            filter: 'blur(2px)',
            opacity: 0.92,
          }}
        />
      </div>

      {/* Sphere 2: Sky-Blue Small (~90–120px) bottom-right (hidden on mobile) */}
      <div
        className="lg-pw hidden sm:block"
        style={{
          bottom: '12%',
          right: '12%',
          transform: 'translate3d(calc(var(--mx, 0) * 8px), calc(var(--my, 0) * 8px), 0)',
        }}
      >
        <div
          className={`lg-si lg-s-blue ${isReducedMotion ? '' : 'lg-fb'}`}
          style={{
            width: 'clamp(90px, 9vw, 120px)',
            height: 'clamp(90px, 9vw, 120px)',
            filter: 'blur(5px)',
            opacity: 0.75,
          }}
        />
      </div>

      {/* Sphere 3: Sky-Blue Tiny/Accent (~60px) upper-right (hidden on mobile) */}
      <div
        className="lg-pw hidden sm:block"
        style={{
          top: '14%',
          right: '22%',
          transform: 'translate3d(calc(var(--mx, 0) * 20px), calc(var(--my, 0) * 20px), 0)',
        }}
      >
        <div
          className={`lg-si lg-s-blue ${isReducedMotion ? '' : 'lg-fc'}`}
          style={{
            width: 'clamp(50px, 5vw, 65px)',
            height: 'clamp(50px, 5vw, 65px)',
            filter: 'blur(1px)',
            opacity: 0.95,
          }}
        />
      </div>

      {/* Sphere 4: Pearl-White Large (~280–320px) top-center */}
      <div
        className="lg-pw"
        style={{
          top: '-8%',
          left: '46%',
          transform: 'translate3d(calc(var(--mx, 0) * 12px), calc(var(--my, 0) * 12px), 0)',
        }}
      >
        <div
          className={`lg-si lg-s-pearl ${isReducedMotion ? '' : 'lg-fd'}`}
          style={{
            width: 'clamp(240px, 24vw, 320px)',
            height: 'clamp(240px, 24vw, 320px)',
            filter: 'blur(4px)',
            opacity: 0.85,
          }}
        />
      </div>

      {/* Sphere 5: Pearl-White Medium-Large (~200–240px) bottom-left-center */}
      <div
        className="lg-pw"
        style={{
          bottom: '6%',
          left: '26%',
          transform: 'translate3d(calc(var(--mx, 0) * 28px), calc(var(--my, 0) * 28px), 0)',
        }}
      >
        <div
          className={`lg-si lg-s-pearl ${isReducedMotion ? '' : 'lg-fe'}`}
          style={{
            width: 'clamp(180px, 18vw, 240px)',
            height: 'clamp(180px, 18vw, 240px)',
            filter: 'blur(1px)',
            opacity: 0.95,
          }}
        />
      </div>

      {/* Sphere 6: Pearl-White Medium (~180–220px) mid-right peeking behind card */}
      <div
        className="lg-pw"
        style={{
          top: '46%',
          right: '8%',
          transform: 'translate3d(calc(var(--mx, 0) * 16px), calc(var(--my, 0) * 16px), 0)',
        }}
      >
        <div
          className={`lg-si lg-s-pearl ${isReducedMotion ? '' : 'lg-ff'}`}
          style={{
            width: 'clamp(170px, 16vw, 220px)',
            height: 'clamp(170px, 16vw, 220px)',
            filter: 'blur(2px)',
            opacity: 0.90,
          }}
        />
      </div>
    </div>
  );
}
