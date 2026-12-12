import React, { forwardRef, useEffect, useRef } from 'react';

/**
 * GlassCard
 * Apple visionOS / macOS Liquid Glass card container.
 *
 * Visual model:
 * - Translucent body (rgba(255,255,255,0.09))
 * - High-vibrancy backdrop processing (32px blur, 185% saturation, 1.05 brightness)
 * - Gradient border simulation + inner top specular highlight (inset 0 1.5px 0 rgba(255,255,255,0.45))
 * - Dynamic specular sheen tracked to cursor position via RAF
 * - Spring entrance scale (0.96 -> 1)
 * - Refraction via SVG #liquid-glass filter on Chromium with graceful Safari/Firefox blur fallback
 */
const GlassCard = forwardRef(function GlassCard(
  { children, isShaking = false, className = '', ...props },
  forwardedRef
) {
  const localRef = useRef(null);
  const cardRef = forwardedRef || localRef;

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;

    // Pointer move handler to calculate specular highlight and subtle 3D tilt
    const handlePointerMove = (e) => {
      if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const pctX = ((x / rect.width) * 100).toFixed(1);
      const pctY = ((y / rect.height) * 100).toFixed(1);

      card.style.setProperty('--spec-x', `${pctX}%`);
      card.style.setProperty('--spec-y', `${pctY}%`);

      // Gentle 3D tilt (max 3 degrees)
      const tiltX = (((y - rect.height / 2) / (rect.height / 2)) * -3).toFixed(2);
      const tiltY = (((x - rect.width / 2) / (rect.width / 2)) * 3).toFixed(2);
      card.style.setProperty('--tilt-x', `${tiltX}deg`);
      card.style.setProperty('--tilt-y', `${tiltY}deg`);
    };

    const handlePointerLeave = () => {
      card.style.setProperty('--tilt-x', '0deg');
      card.style.setProperty('--tilt-y', '0deg');
      card.style.setProperty('--spec-x', '50%');
      card.style.setProperty('--spec-y', '25%');
    };

    card.addEventListener('pointermove', handlePointerMove, { passive: true });
    card.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      card.removeEventListener('pointermove', handlePointerMove);
      card.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [cardRef]);

  return (
    <div
      ref={cardRef}
      className={`lg-card lg-card-tilt relative z-10 w-full max-w-[450px] p-8 sm:p-10 rounded-[30px] overflow-hidden select-text transition-all duration-300 ${
        isShaking ? 'animate-shake' : ''
      } ${className}`}
      {...props}
    >
      {/* Specular sheen overlay tracking pointer */}
      <div className="lg-card-sheen" aria-hidden="true" />

      {/* Decorative optical edge highlight */}
      <div className="lg-card-rim-highlight" aria-hidden="true" />

      {/* Card Content with isolation */}
      <div className="relative z-10 flex flex-col">{children}</div>
    </div>
  );
});

export default GlassCard;
